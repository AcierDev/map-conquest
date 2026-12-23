'use strict';
/*
 * Mouse, keyboard and touch: what a click or a key does, what you are pointing at, copy and paste, the phone's buttons,
 * moving and zooming the camera, following a planet. What a player orders goes out through act() (game.js).
 */


// ======================================================================
// select + copy/paste (left-drag a box over solar panels, burners, ice drills or weapons: the copy follows the mouse, a click places it,
// as often as you like; C or Ctrl+V places it too, right-click or Esc lets go).
// Phones: Menu → Select, then one finger draws the box (once). The copy then sits on the map beside what you picked:
// drag it with a finger (a drag anywhere else still moves the map), Place builds it where it sits, Cancel puts it away.
// ======================================================================
// (which ones: `copyable` in items.js. Collectors and rigs belong to one deposit; stations and ports would all try to link)
let blueprint = null;                              // { items: [{dx, dy, type}], at? } relative to the selection's centre; at: phones, the tile the copy sits on
let selectMode = false;                            // phones: Select was tapped, so the next one-finger drag draws a box

function finishSelection(ax, ay, bx, by) {
  // (compared on screen: the Moon turns, and a corner of the box may be out in space)
  const x0 = Math.min(ax, bx), y0 = Math.min(ay, by), x1 = Math.max(ax, bx), y1 = Math.max(ay, by);
  const inBox = b => {
    if (!isMine(b.i)) return false;
    const [x, y] = toScreen(...tileCenter(b.i));
    return x >= x0 && x <= x1 && y >= y0 && y <= y1;
  };
  const sel = game.buildings.filter(b => CFG.buildings[b.type].copyable && inBox(b));
  const touch = selectMode; selectMode = false;
  if (!sel.length) { clearSelection(); return toast('Nothing to copy in that box (solar panels, burners, ice drills and weapons can be copied)'); }
  setTool(null);
  game.selection = sel.map(b => b.i);
  let mnx = Infinity, mny = Infinity, mxx = -Infinity, mxy = -Infinity;
  for (const b of sel) {
    const x = b.i % W, y = (b.i / W) | 0;
    mnx = Math.min(mnx, x); mxx = Math.max(mxx, x); mny = Math.min(mny, y); mxy = Math.max(mxy, y);
  }
  const cx = Math.floor((mnx + mxx) / 2), cy = Math.floor((mny + mxy) / 2);
  blueprint = { items: sel.map(b => ({ dx: b.i % W - cx, dy: ((b.i / W) | 0) - cy, type: b.type })) };
  if (touch) blueprint.at = { x: cx + (mxx - mnx) + 2, y: cy };   // phones: the copy starts just beside what was picked
}

function clearSelection() { game.selection = []; blueprint = null; selectMode = false; }
// phones: Menu → Select
function startSelect() {
  setTool(null); setAiming(false); inspect(null); clearSelection();
  $('bottom').dataset.tab = '';                    // (the menu folds away, so the map is free to draw on)
  for (const t of $('mtabs').children) t.classList.remove('on');
  selectMode = true;
  toast('Drag a box over solar panels, burners, ice drills or weapons to copy them');
}
// the tile the copy would go on: where it sits (phones), else under the mouse
const pasteSpot = () => blueprint && blueprint.at ? { ...blueprint.at, i: idx(blueprint.at.x, blueprint.at.y) } : mouse.in ? hoverTile() : null;
// place the copy you hold where the mouse is (phones: where it sits)
function pasteHere() {
  const t = pasteSpot();
  if (t) act({ t: 'paste', x: t.x, y: t.y, items: blueprint ? blueprint.items : null });
}
const isTyping = e => { const el = e.target; return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || !!el.isContentEditable); };

function pastePlan(tx, ty, items = blueprint.items) {
  const tiles = [], taken = new Set();
  let cost = {}, fit = 0;
  for (const it of items) {
    if (!it || !Object.hasOwn(ITEMS, it.type) || !ITEMS[it.type].copyable || !Number.isInteger(it.dx) || !Number.isInteger(it.dy)) continue;
    const x = tx + it.dx, y = ty + it.dy, i = idx(x, y);
    const ok = inb(x, y) && !taken.has(i) && isUnlocked(it.type) && !canBuild(i, it.type);
    if (ok) taken.add(i);
    tiles.push({ x, y, type: it.type, ok });
    if (ok) { fit++; cost = addCost(cost, totalCost(it.type, null, idx(x, y))); }
  }
  return { tiles, cost, fit };
}

function pasteAt(tx, ty, items) {
  if (!Array.isArray(items) || !items.length) return toast('Select some solar panels, burners, ice drills or weapons first: hold left click and drag a box over them');
  if (!Number.isInteger(tx) || !Number.isInteger(ty)) return;
  const plan = pastePlan(tx, ty, items);
  const before = empireCap();
  let placed = 0, short = null;
  for (const o of plan.tiles) {
    if (!o.ok) continue;
    const C = countryAt(idx(o.x, o.y)), c = totalCost(o.type, null, idx(o.x, o.y)), miss = missingFor(c, C);
    if (miss) { short = miss; continue; }          // (a cheaper one further on may still fit)
    for (const [r, n] of Object.entries(c)) C.res[r] -= n;
    noteSpend(C, c);
    placeBuilding(idx(o.x, o.y), o.type);
    placed++;
  }
  if (placed) recomputeBuildings();
  const blocked = plan.tiles.length - plan.fit;
  let msg = placed ? `Pasted ${placed} of ${plan.tiles.length}` : 'Nothing pasted';
  if (blocked) msg += ` · ${blocked} blocked (needs your own clear land${items.some(it => it && it.type === 'drill') ? '; ice drills need ice' : ''})`;
  if (short) msg += ` · ran out of ${short}`;
  if (blocked || short || !placed) toast(msg);
  if (placed) {
    const gained = empireCap() - before;
    if (gained >= 1) floatText(tx + 0.5, ty - 1, `+${Math.round(gained)} capacity`, '#7bd389');
  }
}
// ---------- pointing and picking: a ring glides to whatever you point at; clicking one of yours opens its card ----------
// Anything can be picked: a building, a truck or boat you drove out, a train or cargo ship on its route, a bridge.
const kindOf = o => !o ? null : o.rival ? 'rival' : o.wall ? 'wall' : o.type ? 'building' : o.throttle !== undefined ? 'flight' : o.trail && o.kit ? 'exp' : o.path && o.dir !== undefined ? 'link' : o.tiles && o.s !== undefined ? 'bridge' : null;
const expSize = () => clamp(cam.zoom * 2.6, 26, 60);
// the settlement a screen point is on, by its reach or anywhere on its picture: { b, d: how far from it }, or null
function townUnder(x, y) {
  const z = cam.zoom, R = Math.max(18, z * 1.6);
  let best = null, bd = R;
  for (const b of game.buildings) {
    if (b.type !== 'settlement') continue;
    const [tx0, ty0] = tileCenter(b.i), lift = citySpriteLift(b, settlementLevel(b));
    const [sx, sy] = toScreen(tx0, ty0 - lift * 0.8);
    let d = Math.hypot(sx - x, sy - y) - (lift ? z * 2.4 : 0);   // (a Moonopolis: anywhere on its domes)
    if (d >= R && d < z * 10) { const k = boxReach(b, z, x, y); if (k <= 1) d = R * 0.99 * k; }
    if (d < bd) { bd = d; best = b; }
  }
  return best && { b: best, d: bd };
}
// what's at a screen point: a vehicle first (they move over everything; but a train or ship passing a settlement never
// gets in the way of the settlement), then the building on the tile (zoomed in,
// or a station/port/pad icon from far out), then a bridge under the pointer, else the nearest settlement within reach
function pickAt(x, y) {
  const z = cam.zoom, [wx, wy] = toWorld(x, y), tx = Math.floor(wx), ty = Math.floor(wy);
  const near = (p, r, f = toScreen) => { const [sx, sy] = f(p[0], p[1]); return Math.hypot(sx - x, sy - y) < r; };
  for (const f of game.flights) if (!f.done && near(shownFlight(f), Math.max(rocketSize(z) * 0.6, (f.player ?? 0) === ME ? 24 : 0), toScreenRaw)) return f;
  for (const e of game.expeditions) if (!e.auto && !e.done && near(shownPos(e), Math.max(expSize() * 0.55, TOUCH && (e.player ?? 0) === ME ? 22 : 0))) return e;
  // (a supply shuttle waiting on its home pad isn't picked: the pad under it is, whose card has the shuttle's controls)
  const town = townUnder(x, y), marks = lodA(z, LOD.marks) > 0.3;   // (marks: what isn't towns shows at all; too faint, it isn't what you point at)
  if (marks && !town) for (const L of game.links) if (!shuttleGrounded(L) && near(vehiclePos(L), Math.max(10, z * 1.1))) return L;
  // zoomed out, one of your weapons, silos or power plants: anywhere on its icon (which lies over the towns)
  const icon = farIconAt(x, y);
  if (icon && icon.on) return buildingAt(icon.g.i);
  // a station: its hall as drawn (beside the track), not the track tile it stands on
  const halls = z >= CFG.detailZoom && !!RAS.stationHouse;
  if (halls) for (const b of game.buildings) if (b.type === 'station' && onStationHall(b, z, x, y)) return b;
  if (inb(tx, ty)) {
    const t = idx(tx, ty);
    if (building[t] && building[t] !== BLD_CODE.settlement && !(halls && building[t] === BLD_CODE.station)) {
      const b = buildingAt(t);
      if (b && (z >= CFG.cityZoom || MAP_DOTS.has(b.type) && marks)) return b;
    }
  }
  // the big ones (a star dock, launch pad, nuclear, fusion or charcoal plant, a station's hall): anywhere on them as drawn, the
  // brackets' box and a few pixels more, not only the one tile they stand on (a building on the tile you point at
  // comes first). A warship flying or landed over a dock was picked above, by its hull; the one on its cradle is the dock's.
  if (z >= CFG.cityZoom) {
    const pad = TOUCH ? 10 : 5;
    let hit = null, hd = 1;                        // (two overlapping: the one whose middle you're nearer, for its size)
    for (const b of game.buildings) {
      if (b.type !== 'dock' && b.type !== 'pad' && b.type !== 'nuclear' && b.type !== 'fusion' && b.type !== 'charcoal' && !(halls && b.type === 'station')) continue;
      const d = boxReach(b, z, x, y, pad);
      if (d <= hd) { hd = d; hit = b; }
    }
    if (hit) return hit;
  }
  // a station, port or the like (MAP_DOTS) near the pointer counts: a fingertip covers more than a tile, and zoomed out its mark does too
  if (marks && (TOUCH || z < CFG.detailZoom && !town)) {
    let hit = null, hd = TOUCH ? Math.max(26, z * 0.9) : 9;
    for (const b of game.buildings) {
      if (!MAP_DOTS.has(b.type)) continue;
      const [sx, sy] = toScreen(...tileCenter(b.i)), d = Math.hypot(sx - x, sy - y);
      if (d < hd) { hd = d; hit = b; }
    }
    if (hit) return hit;
  }
  // a nuclear plant: anywhere on it as drawn (its towers and dome stand inland of the tile it's on)
  if (z >= CFG.detailZoom) for (const b of game.buildings) if (b.type === 'nuclear' && onNuke(b, z, x, y) || b.type === 'fusion' && onFusion(b, z, x, y)) return b;
  // a bridge: anywhere on its deck as drawn (a straight span from shore to shore), not only the stair of water
  // tiles it was traced through, which a diagonal deck only half covers
  if (z >= 0.5) for (const br of game.bridges) {
    const [ax, ay] = toScreen(...tileCenter(br.s)), [bx, by] = toScreen(...tileCenter(br.b));
    const vx = bx - ax, vy = by - ay, L2 = vx * vx + vy * vy || 1, u = ((x - ax) * vx + (y - ay) * vy) / L2;
    if (u < 0.04 || u > 0.96) continue;            // the shores themselves are land, not the bridge
    if (Math.hypot(x - (ax + vx * u), y - (ay + vy * u)) < Math.max(8, z * 0.65)) return br;
  }
  if (z >= WALL_CLOSE && inb(tx, ty)) {             // a wall (a fingertip: right beside it will do)
    const at = TOUCH ? wallNear(tx, ty) : wallAt[idx(tx, ty)] ? idx(tx, ty) : -1;
    if (at >= 0 && (at === idx(tx, ty) || owner[at] === owner[idx(tx, ty)])) return wallObj(at);
  }
  let best = null, bd = Math.max(18, z * 1.6);
  if (icon) { best = buildingAt(icon.g.i); bd = Math.min(bd, icon.d); }   // (a fingertip just off an icon: that one, unless a city is nearer)
  return town && town.d < bd ? town.b : best;
}
// how far screen point (x, y) is into what boxGeom frames round b, give or take pad pixels: 0 at its middle, 1 on
// its edge, more outside
function boxReach(b, z, x, y, pad = 0) {
  const [wx, wy, hw, hh] = boxGeom(b, z), [sx, sy] = toScreen(wx, wy);
  return Math.max(Math.abs(x - sx) / (hw + pad), Math.abs(y - sy) / (hh + pad));
}
// Trains, ships and shuttles move, so yours are easy to catch: a wider reach than pickAt gives them, and once the mouse has
// touched one it stays caught for CATCH_MS while the mouse keeps about still, so a click just after it has moved on still gets it.
// On a settlement none is ever caught, and a truck or boat, or a building the pointer is right on, comes first. (Screen only: which card a click opens.)
const CATCH_MS = 1000, caught = { o: null, x: 0, y: 0, t: 0 };
function pickEasy(x, y) {
  const o = pickAt(x, y), k = kindOf(o), now = performance.now();
  const mine = L => [L.a, L.b].some(i => { const C = countryAt(i); return C && C.player === ME; });
  const take = L => { caught.o = L; caught.x = x; caught.y = y; caught.t = now; return L; };
  if (k === 'link') return mine(o) ? take(o) : o;
  if (o && k !== 'bridge' || townUnder(x, y)) return o;
  if (cam.zoom >= 1) {
    const gap = p => { const [sx, sy] = toScreen(p[0], p[1]); return Math.hypot(sx - x, sy - y); };
    let best = null, bd = Math.max(TOUCH ? 24 : 18, cam.zoom * 1.3);
    for (const L of game.links) {
      if (shuttleGrounded(L)) continue;
      const d = gap(vehiclePos(L));
      if (d < bd && mine(L)) { bd = d; best = L; }
    }
    if (best) return take(best);
  }
  const L = caught.o;
  if (L && now - caught.t < CATCH_MS && Math.hypot(x - caught.x, y - caught.y) < 40 && game.links.includes(L) && !shuttleGrounded(L)) return L;
  return o;
}
const buildingNear = (x, y) => { const o = pickAt(x, y); return kindOf(o) === 'building' ? o : null; };
// what the mouse is pointing at right now (nothing while you build, aim, paste, drag or drive)
const pointedAt = () => !mouse.in || mouse.dragged || mouse.down >= 0 || game.tool || game.aiming || blueprint || dest
  || pointingAtBody() ? null : pickEasy(mouse.x, mouse.y);
// far out (your world is one small disk) or over a moon or planet, the pointer is about that body: nothing on the
// ground lights up as well, so only one ring and one label show at a time
const pointingAtBody = () => cam.zoom < WORLD_LOCK_ZOOM || !!bodyUnder(...toWorld(mouse.x, mouse.y));
// is it still there (and still yours)?
function stillThere(o) {
  switch (kindOf(o)) {
    case 'building': return building[o.i] && buildingAt(o.i) === o && owner[o.i];
    case 'exp': return game.expeditions.includes(o) && !o.done;
    case 'flight': return game.flights.includes(o) && !o.done;
    case 'link': return game.links.includes(o);
    case 'bridge': return game.bridges.includes(o);
    case 'wall': return wallAt[o.i] > 0;
    case 'rival': return sideAlive(o.rival);
  }
  return false;
}
const mineOf = o => {                              // routes and bridges are anyone's to look at; buildings and vehicles only yours
  const k = kindOf(o);
  return k === 'building' || k === 'wall' ? asPlayer(ME, () => isMine(o.i)) : k === 'exp' || k === 'flight' ? (o.player ?? 0) === ME : true;
};
let inspected = null;                              // whatever's card is open
const ringFx = { hover: { x: 0, y: 0, w: 0, h: 0, a: 0, b: null, t0: 0 }, sel: { x: 0, y: 0, w: 0, h: 0, a: 0, b: null, t0: 0 }, t: performance.now() };
// where something's ring sits (world) and how big it is (pixels)
function ringGeom(o, z) {
  switch (kindOf(o)) {
    case 'rival': {                                // a rival: a ring on its biggest country's middle
      const s = o.rival, big = myCountries(+s.slice(1)).reduce((a, c) => (!a || c.tiles > a.tiles ? c : a), null);
      return big ? [big.lx, big.ly, clamp(Math.sqrt(big.tiles) * z * 0.5, 24, 120)] : [0, 0, 0];
    }
    case 'exp': { const [x, y] = shownPos(o); return [x, y, expSize() * 0.68]; }
    case 'flight': { const [x, y] = shownFlight(o); return [x, y, clamp(z * 2.4, 18, 64) * 0.8]; }
    case 'link': { const [x, y] = vehiclePos(o); return [x, y, o.kind === 'sea' ? Math.max(14, z * 1.1) : Math.max(12, z * 1.3)]; }
    case 'bridge': {
      const [ax, ay] = tileCenter(o.s), [bx, by] = tileCenter(o.b);
      return [(ax + bx) / 2, (ay + by) / 2, Math.max(14, Math.hypot(bx - ax, by - ay) * z * 0.5 + z * 0.6)];
    }
  }
  const [cx, cy] = tileCenter(o.i), icon = o.wall ? null : farIconOf(o);
  if (o.wall) return [cx, cy, Math.max(0.9 * z, 12)];
  if (icon) return [icon.x, icon.y, farIconSize(z) + 3];   // (zoomed out: round its icon)
  if (o.type === 'nuclear' && z >= CFG.detailZoom) { const G = nukeGeom(o, z), dry = drySide(o.i); return [...toWorld(G.bx, G.by - (dry ? 34 : 24) * G.p), (dry ? 50 : 52) * G.p]; }
  if (o.type === 'fusion' && z >= CFG.detailZoom) { const G = fusionGeom(o, z); return [...toWorld(G.bx, G.by - 40 * G.p), 46 * G.p]; }
  if (o.type === 'station' && z >= CFG.detailZoom && RAS.stationHouse) { const G = stationGeom(o, z, popScale(o)); return [...toWorld(G.hx, G.hy - G.u * 0.2), Math.max(0.8 * z, 12)]; }
  if (o.type !== 'settlement') return [cx, cy, Math.max(0.8 * z, 12)];
  const lvl = settlementLevel(o);
  return [cx, cy - 0.15, z >= CFG.cityZoom ? Math.max((1.3 + cityBulk(o, lvl) * 0.22) * z, 16) : 15 + cityBulk(o, lvl) * 3];
}
// how much of a sprite's square its picture fills: [centre x, centre y, half width, half height] as shares of its
// size, measured once from its pixels (a square that fills it all until it has loaded, or if it can't be read)
const SPRITE_FIT = new Map();
function spriteFit(name) {
  if (SPRITE_FIT.has(name)) return SPRITE_FIT.get(name);
  const im = RAS[name] && RAS[name][0];
  if (!im || !im.width) return [0, 0, 0.45, 0.45];
  let fit = [0, 0, 0.45, 0.45];
  try {
    const w = im.width, h = im.height, c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true });
    c.width = w; c.height = h; g.drawImage(im, 0, 0);
    const d = g.getImageData(0, 0, w, h).data;
    let ax = w, ay = h, bx = -1, by = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 40) { if (x < ax) ax = x; if (x > bx) bx = x; if (y < ay) ay = y; if (y > by) by = y; }
    if (bx > ax) fit = [(ax + bx + 1) / 2 / w - 0.5, (ay + by + 1) / 2 / h - 0.5, (bx - ax + 1) / 2 / w, (by - ay + 1) / 2 / h];
  } catch (e) { /* (a picture it may not read: the plain square) */ }
  SPRITE_FIT.set(name, fit);
  return fit;
}
// the box the corner brackets frame: [world x, world y, half width px, half height px], hugging what's drawn there
function boxGeom(o, z) {
  const k = kindOf(o);
  if (k === 'flight' && o.ship) {                  // a warship: the box round its hull, turned as it flies
    const [x, y] = shownFlight(o), u = shipUnit(z, o), a = o.a + (cam.rot || 0), c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
    return [x, y, c * 50 * u + s * 17 * u, s * 50 * u + c * 17 * u];
  }
  if (k !== 'building') { const [x, y, r] = ringGeom(o, z), h = Math.max(8, r * 0.78); return [x, y, h, h]; }
  const icon = farIconOf(o);
  if (icon) { const s = farIconSize(z); return [icon.x, icon.y, s, s]; }
  const [cx, cy] = tileCenter(o.i), far = z < CFG.cityZoom, u = z / 20;
  const fitted = (name, wx, wy, S) => { const [fx, fy, fw, fh] = spriteFit(name); return [wx + fx * S / z, wy + fy * S / z, Math.max(8, fw * S), Math.max(8, fh * S)]; };
  if (o.type === 'settlement') {                   // its centre building, not the houses round it
    const lvl = settlementLevel(o);
    if (far) { const h = Math.max(9, (15 + cityBulk(o, lvl) * 3) * 0.72); return [cx, cy - 0.15, h, h]; }
    return fitted(settleSprite(o, lvl), cx, cy - 0.2 - citySpriteLift(o, lvl), citySpriteSize(o, lvl, z));
  }
  if (!far) {
    const body = z >= CFG.detailZoom || worldOf(o.i) === HOME;   // (in the middle view a fusion plant is drawn as its body only on Earth: farSprite)
    if (o.type === 'nuclear') { const G = nukeGeom(o, z); if (drySide(o.i)) return [...toWorld(G.bx, G.by - 34.5 * G.p), 36 * G.p, 43.5 * G.p]; return [...toWorld(G.bx - 17 * G.flip * G.p, G.by - 26 * G.p), 68 * G.p, 36 * G.p]; }
    if (o.type === 'fusion' && body) { const G = fusionGeom(o, z); return [...toWorld(G.bx, G.by - 37 * G.p), 56 * G.p, 44 * G.p]; }
    if (o.type === 'station' && z >= CFG.detailZoom && RAS.stationHouse) { const G = stationGeom(o, z, popScale(o)); const [x, y] = toWorld(G.hx - 2 * u, G.hy - G.u * 0.2 + 5 * u); return [x, y, 23 * u, 15 * u]; }
    if (o.type === 'dock' && z >= CFG.detailZoom) { const d = shipUnit(z); return [cx, cy - 4.5 * d / z, 57 * d, 29.5 * d]; }   // its deck, control tower and warship, as drawDock draws them (further out: its picture)
    if (o.type === 'pad') { const r = rocketSize(z); return [cx, cy - 0.25, r * 0.47, r * 0.46]; }
    const name = skinOf(o.type, o.i, pictureLevel(o));
    if (RAS[name]) return fitted(name, cx, cy, Math.max(z * buildingTiles(o), 12));
  }
  const h = Math.max(0.6 * z, 9);
  return [cx, cy, h, h];
}
// ease a ring toward its target: it slides from one thing to the next, follows a moving one, and fades in and out
function stepRing(R, o, dt, z) {
  const k = 1 - Math.exp(-dt * 18);
  if (o) {
    const [x, y, w, h] = boxGeom(o, z), [ax, ay] = toScreen(R.x, R.y), [bx, by] = toScreen(x, y);
    const fresh = !R.b || R.a < 0.05, moving = ['exp', 'link', 'flight'].includes(kindOf(o));
    if (R.b !== o) R.t0 = performance.now();
    if (fresh || Math.hypot(ax - bx, ay - by) > 260) { R.x = x; R.y = y; if (fresh) { R.w = w + 14; R.h = h + 14; } }   // far away: just appear there (a little loose, then close in)
    else if (moving && R.b === o) { R.x = x; R.y = y; }   // stay on a moving vehicle
    else { R.x += (x - R.x) * k; R.y += (y - R.y) * k; }
    R.w += (w - R.w) * k; R.h += (h - R.h) * k; R.a += (1 - R.a) * k; R.b = o;
  } else { R.a -= R.a * k; if (R.a < 0.01) { R.a = 0; R.b = null; } }
}
// corner brackets: the four corners of a box, a coloured line on a soft dark edge so they show on any ground
function cornerBrackets(x0, y0, x1, y1, color, alpha = 1, width = 2) {
  if (alpha < 0.01) return;
  const L = Math.max(6, Math.min(x1 - x0, y1 - y0) * 0.28);
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.beginPath();
  for (const [x, y, sx, sy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]]) { ctx.moveTo(x + sx * L, y); ctx.lineTo(x, y); ctx.lineTo(x, y + sy * L); }
  ctx.lineCap = 'square'; ctx.lineJoin = 'miter';
  ctx.lineWidth = width + 2; ctx.strokeStyle = 'rgba(10,14,22,0.45)'; ctx.stroke();
  ctx.lineWidth = width; ctx.strokeStyle = color; ctx.stroke();
  ctx.restore();
}
// the gliding brackets: pointed at, they breathe in and out; picked, they hold still, a little bolder
function drawRing(R, col, sel) {
  if (R.a < 0.01) return;
  const [sx, sy] = toScreen(R.x, R.y), c = `rgb(${col[0]},${col[1]},${col[2]})`;
  const ph = sel ? 0 : 0.5 + 0.5 * Math.sin((performance.now() - R.t0) / 1000 * Math.PI * 1.6 - Math.PI / 2);
  const p = 4 + (sel ? 0 : 1 + 3 * ph);
  cornerBrackets(sx - R.w - p, sy - R.h - p, sx + R.w + p, sy + R.h + p, c, R.a * (sel ? 1 : 0.7 + 0.3 * ph), sel ? 2.5 : 2);
}
function drawRings(z) {
  const now = performance.now(), dt = Math.min(0.1, (now - ringFx.t) / 1000);
  ringFx.t = now;
  if (inspected && !stillThere(inspected)) inspect(null);
  const hb = pointedAt();
  stepRing(ringFx.sel, inspected, dt, z);
  // (another player's things wear no ring: they can't be picked, and a click there attacks the land under them)
  stepRing(ringFx.hover, hb && hb !== inspected && hb !== game.flying && mineOf(hb) ? hb : null, dt, z);
  drawRing(ringFx.sel, [242, 193, 78], true);
  drawRing(ringFx.hover, [242, 193, 78], false);
}

// ======================================================================
// input
// ======================================================================
// left-drag = select box · right/middle-drag = pan · plain clicks = actions
const mouse = { x: 0, y: 0, down: -1, sx: 0, sy: 0, dragged: false, selecting: false, camX: 0, camY: 0, in: false };

function hoverTile() {
  const [wx, wy] = toWorld(mouse.x, mouse.y);
  const x = Math.floor(wx), y = Math.floor(wy);
  return inb(x, y) ? { x, y, i: idx(x, y) } : null;
}

// Where the building you hold would go when you point at tile t (from hoverTile). One that must stand on the coast (a port, a
// nuclear plant at home) snaps to the nearest spot of your shore it can stand on, within COAST_SNAP pixels: a long way on the map
// zoomed out, a few tiles up close. No such spot: t itself, and the reason it can't go there shows as always. Any other building: t.
// (Screen only: the build order names the tile. Looked up again 5 times a second, as the land may change.)
const COAST_SNAP = 90, snapped = { i: -1, type: '', z: 0, at: 0, to: null };
function placeSpot(type, t) {
  if (!t || !(type === 'port' || CFG.buildings[type].coast) || !worldOf(t.i).sheet.ground.sea) return t;
  const now = performance.now();
  if (snapped.i === t.i && snapped.type === type && snapped.z === cam.zoom && now - snapped.at < 200) return snapped.to;
  const w = worldOf(t.i), R = Math.min(90, COAST_SNAP / cam.zoom), fits = i => isMine(i) && isCoastal(i) && worldOf(i) === w && !canBuild(i, type);
  let to = t, bd = R * R + 0.01;
  if (!fits(t.i)) for (let r = 1; r <= R && r * r < bd; r++)   // ring by ring outwards, until nothing further out can be nearer
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx += Math.abs(dy) === r ? 1 : 2 * r) {
      const x = t.x + dx, y = t.y + dy, d = dx * dx + dy * dy;
      if (d < bd && inb(x, y) && fits(idx(x, y))) { bd = d; to = { x, y, i: idx(x, y) }; }
    }
  snapped.i = t.i; snapped.type = type; snapped.z = cam.zoom; snapped.at = now; snapped.to = to;
  return to;
}

// no browser menu on a right click anywhere in the game (map, cards, menus); text boxes keep theirs, to copy and paste
addEventListener('contextmenu', e => { if (!e.target.closest?.('input, textarea')) e.preventDefault(); });
// Hold right-click (on a touch screen: keep holding the long press) on one of your buildings to demolish it.
// A ring fills around it while you hold; let go or move away first and nothing happens.
const HOLD_MS = 900;
const hold = { i: -1, t0: 0, fired: 0 };
function startHold(x, y) {
  const b = farIconAt(x, y) ? null : pickAt(x, y), [wx, wy] = toWorld(x, y);   // (never from an icon far out: too easy to hit the wrong thing)
  if (!b || kindOf(b) !== 'building' || !isMine(b.i) || game.tool || game.aiming || blueprint || dest) return;
  if (Math.max(Math.abs(Math.floor(wx) - b.i % W), Math.abs(Math.floor(wy) - ((b.i / W) | 0))) > 1) return;   // right on it, not just near
  hold.i = b.i; hold.t0 = performance.now();
}
const cancelHold = () => { hold.i = -1; };
function stepHold() {
  if (hold.i < 0) return;
  if (!building[hold.i] || !isMine(hold.i)) return cancelHold();
  if (performance.now() - hold.t0 < HOLD_MS) return;
  const i = hold.i;
  hold.i = -1; hold.fired = performance.now();
  if (navigator.vibrate) navigator.vibrate(25);
  act({ t: 'demolish', i });
}
function drawHold() {                              // the ring that fills while you hold
  if (hold.i < 0) return;
  const f = clamp((performance.now() - hold.t0) / HOLD_MS, 0, 1), [sx, sy] = toScreen(hold.i % W + 0.5, ((hold.i / W) | 0) + 0.5);
  const r = clamp(cam.zoom * 0.9, 14, 40);
  ctx.save(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = '#ff6b5b'; ctx.beginPath(); ctx.arc(sx, sy, r, -Math.PI / 2, -Math.PI / 2 + f * Math.PI * 2); ctx.stroke();
  ctx.font = "700 12px 'Segoe UI', Arial, sans-serif"; ctx.textAlign = 'center'; ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(4,6,12,0.85)'; ctx.strokeText('Demolish', sx, sy - r - 8); ctx.fillStyle = '#ffb3a8'; ctx.fillText('Demolish', sx, sy - r - 8);
  ctx.restore();
}
// Touch: hold a finger on another country's name (another player's) to open its card, to offer a truce,
// break one or declare war. Its name lights up and a gold ring fills round your finger; when it's full the card opens
// and lifting the finger does nothing more (no push). Lift early and it was a plain tap (which on the name opens the
// card too, and elsewhere pushes as always); move and it's a pan. Screen-only: the card's buttons send the commands.
const NAME_HOLD_MS = 450;
let nameHold = null;                               // { side, x, y, t0 } while a finger is held on a rival's name
function drawNameHold() {
  if (!nameHold) return;
  const f = clamp((performance.now() - nameHold.t0) / NAME_HOLD_MS, 0, 1), h = LABEL_HITS.find(q => q.side === nameHold.side);
  ctx.save(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (h) {                                         // the name lights up
    ctx.fillStyle = `rgba(242,193,78,${0.10 + 0.18 * f})`; ctx.strokeStyle = `rgba(242,193,78,${0.45 + 0.5 * f})`; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(h.x0, h.y0, h.x1 - h.x0, h.y1 - h.y0, 8) : ctx.rect(h.x0, h.y0, h.x1 - h.x0, h.y1 - h.y0); ctx.fill(); ctx.stroke();
  }
  const { x: sx, y: sy } = nameHold, r = 30;      // the ring round the finger
  ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = '#f2c14e'; ctx.beginPath(); ctx.arc(sx, sy, r, -Math.PI / 2, -Math.PI / 2 + f * Math.PI * 2); ctx.stroke();
  ctx.restore();
}
canvas.addEventListener('mousedown', e => {
  if (performance.now() - lastTouch < 800) return;   // the browser's copy of a tap: the touch code has it
  mouse.x = e.clientX; mouse.y = e.clientY; mouse.in = true;
  mouse.down = e.button; mouse.sx = e.clientX; mouse.sy = e.clientY; cam.anim = null;
  mouse.dragged = false; mouse.selecting = false; mouse.camX = cam.x; mouse.camY = cam.y;
  mouse.offX = cam.offX; mouse.offY = cam.offY;
  if (e.button === 1) e.preventDefault();   // no browser autoscroll on middle-drag
  if (e.button === 2) startHold(e.clientX, e.clientY);
  // aiming a silo: the press itself is the shot. Clicking fast, the mouse is often still moving when the button comes up, and
  // that would be a drag (a box to copy buildings), so no shot
  if (e.button === 0 && game.aiming && !centreAim() && !picking && !dest) { mouse.down = -1; clickAt(0, e.clientX, e.clientY); return; }
  if (e.button === 0 && laserMode && game.flying && game.flying.ship) { laserHeld = true; mouse.laser = true; mouse.down = -1; }   // firing, not dragging
});
window.addEventListener('mousemove', e => {
  mouse.x = e.clientX; mouse.y = e.clientY;
  if (mouse.down < 0) return;
  const dx = e.clientX - mouse.sx, dy = e.clientY - mouse.sy;
  if (!mouse.dragged && Math.hypot(dx, dy) > 5) {
    mouse.dragged = true; cancelHold();
    if (mouse.down === 0 && isSpan(game.tool)) {   // the bridge tool: a left drag from your coast draws the bridge (a wall: from anywhere on your land)
      const t = tileAtScreen(mouse.sx, mouse.sy);
      if ((game.bridgeStart == null || game.tool === 'wall') && t && isMine(t.i)) game.bridgeStart = t.i;
      mouse.bridge = game.bridgeStart != null;
      return;
    }
    if (mouse.down === 0 && !centreAim() && !game.flying && !dest) mouse.selecting = true;   // (flying: a left drag looks around)   // (aiming a missile: a left drag moves the map)
    else canvas.classList.add('dragging');
  }
  if (mouse.dragged && !mouse.selecting && !mouse.bridge) {
    if (cam.follow) { cam.offX = mouse.offX - dx / cam.zoom; cam.offY = mouse.offY - dy / cam.zoom; }
    else { if (game.flying) { flyFree = game.flying; camRide = null; } else if (camRide) camRide = null; cam.x = mouse.camX - dx / cam.zoom; cam.y = mouse.camY - dy / cam.zoom; clampCam(); }
  }
});
window.addEventListener('mouseup', e => {
  if (e.button === 0 && mouse.laser) { mouse.laser = false; laserHeld = false; return; }   // (only a mouse-held burst: a tap on the touch Fire button sends a mouseup too)
  const wasDrag = mouse.dragged, wasSel = mouse.selecting, btn = mouse.down, wasBridge = mouse.bridge;
  mouse.bridge = false;
  mouse.down = -1; mouse.dragged = false; mouse.selecting = false; canvas.classList.remove('dragging');
  cancelHold();
  if (btn < 0) return;
  if (btn === 2 && performance.now() - hold.fired < 400) return;   // that hold demolished something: not a right-click too
  mouse.x = e.clientX; mouse.y = e.clientY;
  if (wasSel) { finishSelection(mouse.sx, mouse.sy, e.clientX, e.clientY); return; }
  if (wasBridge && btn === 0) {                    // let go of a dragged bridge: built if it can be, else the first end stays
    const t = hoverTile(), st = game.bridgeStart;
    if (!t || st == null || !isSpan(game.tool) || t.i === st) return;
    const p = spanPlan(st, t.i);
    if (p.why) return toast(p.why);
    spanClick(t.i);
    if (game.tool === 'wall') game.bridgeStart = null;   // (the next wall starts wherever you drag from)
    return;
  }
  if (wasDrag || e.target !== canvas) return;
  if (btn === 0 && closeRivalCard(e.clientX, e.clientY)) return;
  clickAt(btn, e.clientX, e.clientY);
});

// a plain click on anything but the thing whose card is open closes that card, and still does what it does there
const shutCard = () => { if (inspected) inspect(null); };
// a click (or a tap: btn 0; a long press: btn 2) at a screen point
function clickAt(btn, x, y) {
  mouse.x = x; mouse.y = y;
  if (picking) { if (btn === 0) { const [wx, wy] = toWorld(x, y); setPickSpot(Math.floor(wx), Math.floor(wy)); } return; }   // choosing where to start
  if (dest) return destClick(btn, x, y);           // choosing a destination (travel.js)
  // a plain click on any body (or your world from far out) locks onto it
  if (btn === 0 && centreAim()) return;           // aiming a missile: drag the map, press Fire
  if (btn === 0 && game.aiming) { const sh = shipAt(x, y); if (sh) { act({ t: 'fire', ship: sh.n, w: game.aimKind || 'missile' }); return; } }
  if (btn === 0 && game.aiming) { const A = aimAt(x, y); if (A) sendShot(fireCmd(A, game.aimKind || 'missile')); return; }   // (a spot past the rim: out through a launch window)
  if (btn === 2 && game.aiming) { setAiming(false); return; }
  if (blueprint && !game.tool) {                   // holding a copy: a click places it (and keeps it, for another), a right-click lets go
    if (blueprint.at) toast('Drag the copy to move it · Place builds it · Cancel puts it away');   // (phones: a tap never places by mistake)
    else if (btn === 0) pasteHere(); else if (btn === 2) clearSelection();
    return;
  }
  if (btn === 0 && !game.tool && !game.flying) { const ss = spaceShotAt(x, y); if (ss) { if (!camRide || camRide.o !== ss) followShot(ss); return; } }
  if (camRide && !game.flying && pickAt(x, y) !== camRide.o) camRide = null;   // a click anywhere else lets go of a station
  if (btn === 0 && !game.tool) {
    const fl = pickAt(x, y);
    if (kindOf(fl) === 'flight') shutCard();
    if (kindOf(fl) === 'flight' && (!fl.ship || fl.trip)) {   // a rocket, or a warship on autopilot, flies itself: watch it go (and a button changes where the warship goes)
      if ((fl.player ?? 0) !== ME) return toast(`That ${fl.ship ? 'warship' : 'rocket'} belongs to another player`);
      watched = fl.n;
      return toast(`${vName(fl)} lands by itself in ${mmss(fl.trip ? fl.trip.t0 + fl.trip.dur - game.time : 0)}`);
    }
    if (kindOf(fl) === 'flight') { if (!canPilot(fl)) return toast('That warship belongs to another player'); if (game.flying !== fl) takeRocket(fl); return; }
    const [wx, wy] = toWorld(x, y);
    const body = bodyUnder(wx, wy);
    if (body && cam.follow !== body.id) {
      const pb = WORLD[body.id] ? awayBuildingAt(...spaceToWorld(WORLD[body.id], wx, wy)) : null;   // (your building there: its card too, not just the lock)
      followBody(body.id);
      if (pb) inspect(pb); else shutCard();
      return;
    }
    if (!body && !onLockedBody(wx, wy) && worldLockable() && overWorld(wx, wy)) { shutCard(); lockWorld(); return; }
  }
  // a rival's name on the map (or its shield): its card, to offer a truce or break one
  if ((btn === 0 || btn === 2) && !game.tool && !blueprint && !game.over) {
    let s = labelHit(x, y);
    // a right-click (or long press) on a rival's land is about that land: its owner's card, even under the long name
    // of the country next door (a plain click or tap on a name still opens the name's card, never an attack)
    if (s && btn === 2) { const ht = hoverTile(), r = ht && rivalAt(ht.i, ME); if (r && r !== s && sideAlive(r)) s = r; }
    if (s && performance.now() - cardClosedAt < 400) return;   // the tap that just closed its card
    if (s && sideAlive(s)) { inspect(rivalObj(s)); return; }
  }
  const t = hoverTile();
  let pb = null;
  if (!t) return btn === 0 && !game.tool ? shutCard() : undefined;
  if (game.over) { if (ARENA) return; const d = $('died'); if (d) d.classList.remove('min'); else youDied(); return; }
  if (btn === 0) {
    if (isSpan(game.tool)) spanClick(t.i);
    else if (game.tool) act({ t: 'build', i: placeSpot(game.tool, t).i, type: game.tool });
    else if ((pb = pickEasy(x, y)) && mineOf(pb)) {   // anything of yours: open its card
      const ic = farIconAt(x, y), g = ic && ic.g.i === pb.i ? ic.g : null;
      if (g && g.n > 1) { inspect(null); game.active = countryAt(pb.i)?.id ?? game.active; flyToIcons(g); return; }   // an icon for several: closer, to pick one
      inspect(pb);
      if (kindOf(pb) === 'building') {             // a building: its country is the one the HUD shows (the view stays: upgrade from far away)
        const c = countryAt(pb.i);
        if (c) game.active = c.id;
      }
    }
    else if (shutCard(), truceAt(t.i, ME)) toast(`You have a truce with ${sideName(rivalAt(t.i))}: ${say('click', 'tap')} its name to break it first`);   // never an attack
    else if (owner[t.i] && !isMine(t.i)) { tips.pushed = true; tips.pushes++; act({ t: 'push', x: t.x, y: t.y, pct: game.sendPct }); }   // another player's land: attack it
    else if (owner[t.i]) {                         // clicking inside one of your countries selects it
      const c = countryAt(t.i);
      if (c && cam.zoom < CFG.cityZoom) flyToCountry(c);
      else if (c && c.id !== game.active) game.active = c.id;
    } else { tips.pushed = true; tips.pushes++; act({ t: 'push', x: t.x, y: t.y, pct: game.sendPct }); }
  } else if (btn === 2) {
    if (isSpan(game.tool) && game.bridgeStart != null) game.bridgeStart = null;   // pick another start
    else if (game.tool) setTool(null);
    else if (!isMine(t.i)) openPlace(t);           // free or a rival's land: how to get there, truck, boat or rocket (travel.js; under a truce, the rival's card)
  }
}
canvas.addEventListener('mouseenter', () => { mouse.in = true; });
canvas.addEventListener('mouseleave', () => { mouse.in = false; });
canvas.addEventListener('wheel', e => {
  e.preventDefault();
  cam.anim = null;
  // the wheel sets where the zoom is going; stepZoom glides there over a few frames (a click while it's still
  // gliding carries on from where it was going, at the speed it already has)
  const on = zoomGoal && zoomGoal.last === cam.zoom, from = on ? zoomGoal.z : cam.zoom;
  // (a mouse wheel's click is about 100: the zoom moves a fifth; one line or page at a time on some mice)
  const dy = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 300 : 1);
  zoomGoal = { z: clamp(from * Math.exp(-dy * 0.0022), CFG.zoomMin, CFG.zoomMax), sx: e.clientX, sy: e.clientY, last: cam.zoom, v: on ? zoomGoal.v || 0 : 0 };
  look.at = [e.clientX, e.clientY];
}, { passive: false });
let zoomGoal = null;
function stepZoom(dt) {
  const g = zoomGoal;
  if (!g) return;
  if (g.last !== cam.zoom || cam.anim) { zoomGoal = null; return; }   // something else moved the zoom: it wins
  const [bx, by] = toWorldRaw(g.sx, g.sy);
  // A spring with just enough damping not to overshoot, on the zoom's logarithm (each step the same ratio): it
  // speeds up gently instead of jumping off, and slows to a stop; wheel clicks in a row keep its speed, so a long
  // scroll is one smooth glide. About 90% of the way in 0.16 s.
  const W = 24, e0 = Math.log(cam.zoom / g.z), v0 = g.v || 0, c = v0 + W * e0, f = Math.exp(-W * dt);
  const e1 = (e0 + c * dt) * f;
  g.v = (v0 - W * c * dt) * f;
  const near = Math.abs(e1) < 0.0015 && Math.abs(g.v) < 0.05;
  cam.zoom = near ? g.z : clamp(g.z * Math.exp(e1), CFG.zoomMin, CFG.zoomMax);
  const [ax, ay] = toWorldRaw(g.sx, g.sy);
  nudgeCam(bx - ax, by - ay);
  if (near) zoomGoal = null; else g.last = cam.zoom;
}

// double-click a body to lock onto it; double-click empty space to let go. A double-click on the body you're locked
// onto (quick clicks pushing your border on the Moon) is just two clicks: it keeps the lock
canvas.addEventListener('dblclick', e => {
  if (performance.now() - lastTouch < 800 || dest || game.aiming) return;   // (aiming a silo: two quick shots)
  const [wx, wy] = toWorld(e.clientX, e.clientY);
  if (onLockedBody(wx, wy)) return;
  const body = bodyUnder(wx, wy);
  if (body) followBody(body.id);
  else if (worldLockable() && overWorld(wx, wy)) lockWorld();
  else if (cam.follow) stopFollow();
});

const keys = new Set();
window.addEventListener('keydown', e => {
  // Ctrl / Alt / Cmd combinations belong to the browser (Ctrl+R reloads, Ctrl+C copies): never let them aim a missile
  // or lock onto a planet on the way. Ctrl+C / Ctrl+V are the copy's own, though, while you hold one (and aren't typing)
  if ((e.ctrlKey || e.metaKey) && !e.altKey && blueprint && !isTyping(e)) {
    const k = e.key.toLowerCase();
    if (k === 'c') { e.preventDefault(); return; }
    if (k === 'v') { e.preventDefault(); if (!e.repeat) pasteHere(); return; }
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  keys.add(e.key.toLowerCase());
  const k = e.key.toLowerCase();
  const slot = SLOT_KEYS.indexOf(k);
  if (slot >= 0 && !e.repeat) {
    const t = shownBar().slots[slot];               // the bar on show: the Moon's while it shows Moon prices
    if (t && isUnlocked(t, ME)) setTool(game.tool === t ? null : t);
    else if (!t) toggleBuildMenu(true);
  }
  if (k === 'escape') cancelAll(true);           // (Esc keeps the camera on the Moon or planet you're locked onto)
  if (k === ' ' && inspected && kindOf(inspected) === 'building' && inspected.type === 'pad' && isMine(inspected.i) && canFly(inspected) && !game.aiming && !game.flying) {
    e.preventDefault(); if (!e.repeat) openDest('rocket', inspected); return;   // a ready pad's card open: Space picks where its rocket goes
  }
  else if ((k === ' ' || k === 'enter') && centreAim() && !game.flying) { e.preventDefault(); if (!e.repeat) launchAim(); }
  else if ((k === ' ' || k === 'enter') && !TOUCH && game.aiming && (game.aimKind || 'missile') === 'missile' && !game.flying) {
    e.preventDefault();                            // computers: Space fires a missile at the spot under the mouse
    const A = mouse.in ? aimAt(mouse.x, mouse.y) : null;
    if (!e.repeat && A) sendShot(fireCmd(A, 'missile'));
  }
  if (k === 'x' && !e.repeat) nextVehicle();
  if (k === 'l' && !e.repeat && game.flying && game.flying.ship) toggleLaser();
  if (k === 'v' && !e.repeat && game.flying && game.flying.ship && laserMode) toggleLaserView();
  if (k.startsWith('arrow') && game.flying) e.preventDefault();
  if (k === ' ' && game.flying) { e.preventDefault(); if (!e.repeat) act(landCmd(game.flying) || { t: 'engine', id: game.flying.n }); }
  if (k === 'f' && !e.repeat) toggleAim('missile');
  if (k === 'k' && !e.repeat) toggleAim('nuke');
  if (k === 'e' && !e.repeat && !game.flying) toggleBuildMenu();   // flying, E is throttle up
  if (k === 't' && !e.repeat) toggleTechTree();
  if (k === 'c' && !e.repeat && game.flying) backToShip();
  else if (k === 'c' && !e.repeat) pasteHere();
  if (k === 'm') toggleMapView();
  // lock-on key: L for the Moon (press again to let go). The others have none (R, V, Z, P, G, U sent players flying off
  // to far planets by accident): click one in space to follow it.
  if (!e.repeat) for (const w of AWAY) {
    if (w.sheet.key !== k || (k === 'l' && game.flying && game.flying.ship)) continue;   // (flying a warship, L is its laser)
    if (cam.follow === w.key) stopFollow(); else followBody(w.key);
  }
  if (k === 'h') goHome();
  if (k === 'tab') { e.preventDefault(); nextCountry(e.shiftKey ? -1 : 1); }
  if ('wasd'.includes(k) || k.startsWith('arrow')) cam.anim = null;
  if (k === 'backspace' && !e.repeat) { e.preventDefault(); goToLastAlert(); }
  if (k === 'n' && !e.repeat) {
    keys.clear();                                  // the dialog swallows the key-up
    if (confirm('Start a new map? This deletes your saved game.')) newGame();
  }
});
window.addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
// a key held while the window loses focus never sends its key-up: forget held keys, or the camera
// (or the warship you fly) keeps going on its own when you come back
// (switching apps can swallow key-ups and pointer-ups too: never finish a hold, a drag-to-build or a laser burst
// after the window has lost focus)
function releaseInputs() {
  keys.clear(); laserHeld = false;
  cancelHold(); nameHold = null; clearTimeout(tch.timer); fingers.clear(); tch.pending = null;
  mouse.down = -1; mouse.dragged = false; mouse.selecting = false;
  canvas.classList.remove('dragging');
  if (barDrag && barDrag.moved) { setTool(null); mouse.in = false; }
  barDrag = null;
  for (const b of document.querySelectorAll('#dpad .on')) b.classList.remove('on');
}
window.addEventListener('blur', releaseInputs);
window.addEventListener('pagehide', releaseInputs);
document.addEventListener('visibilitychange', () => { if (document.hidden) releaseInputs(); });
// typing in the chat box swallows key releases: let go of held keys when it takes focus
document.addEventListener('focusin', e => { if (e.target.matches('input, textarea')) keys.clear(); });

// Esc: let go of whatever you're doing. keepLock (Esc on a computer): stay locked onto the Moon or planet you follow,
// so a stray Esc never throws you off it (L, or a double-click on empty space, lets go). The phone's Cancel still lets go
function cancelAll(keepLock) {
  if (rideOpen) return toggleRides(false);
  if (dest) return closeDest(true);
  if ((game.tool || game.aiming) && !menuOpen) { setTool(null); setAiming(false); return; }
  if ((blueprint || selectMode) && !menuOpen) { clearSelection(); return; }   // holding a copy (or about to pick one): Esc only lets go of it
  if (game.flying && !game.tool && !menuOpen && !game.aiming) {
    parkRocket();
  }
  setTool(null); clearSelection(); if (!keepLock) stopFollow(); setAiming(false); if (menuOpen) toggleBuildMenu(false); if (techOpen) toggleTechTree(false); if (bookOpen) toggleTipBook(false);
  inspect(null); camRide = null;
  if (logOpen) toggleLog(false);
}
// home: fly back to where you started; from a map or orbit view, come back down to the land too
function goHome() {
  stopFollow(); camRide = null;
  if (mapStage) { savedView = null; mapStage = 0; }
  // your biggest country (in a shared world your own, not the host's); where you started if you have none
  const big = myCountries().filter(c => c.tiles).sort((a, b) => b.people - a.people)[0];
  if (big) game.active = big.id;
  const [x, y] = big ? [big.lx, big.ly] : [spawn.x + 0.5, spawn.y + 0.5];
  flyCam(x, y, cam.zoom < CFG.cityZoom ? CFG.startZoom * 0.7 : cam.zoom);
}
function nextCountry(dir) {
  const alive = myCountries().filter(c => c.tiles);
  if (!alive.length) return;
  const j = alive.indexOf(activeCountry());
  flyToCountry(alive[(j + (dir < 0 ? alive.length - 1 : 1)) % alive.length]);
}

// ---------- touch: one finger pans, two pinch-zoom, a tap is a click, a long press a right-click ----------
// Building and firing take two taps: the first shows the preview (reach, cost, range), a second tap on
// the same spot builds or fires. Copy and paste: Menu → Select, see the top of this file.
let lastTouch = -1e9;
const fingers = new Map();                         // finger id -> its last position
const tch = { drag: false, long: false, sx: 0, sy: 0, timer: 0, pending: null, hints: 0 };
function fingerMid() { const [a, b] = [...fingers.values()]; return [(a.x + b.x) / 2, (a.y + b.y) / 2, Math.hypot(a.x - b.x, a.y - b.y)]; }
// A finger whose lift the page never heard about (lifted over a card, a system swipe, a notification...) stayed in
// `fingers` for good, so every later one-finger drag was taken for a pinch and zoomed. The browser's touch events
// say how many fingers are really on the glass: anything beyond that is a ghost, and the one that's gone longest goes.
let liveTouches = -1;                              // (-1: no touch events seen, e.g. a pen: nothing to check against)
for (const t of ['touchstart', 'touchmove', 'touchend', 'touchcancel'])
  window.addEventListener(t, e => { liveTouches = e.touches.length; }, { capture: true, passive: true });
function dropGhosts(keep) {
  while (liveTouches >= 0 && fingers.size > liveTouches) {
    let old = null, t = Infinity;
    for (const [id, f] of fingers) if (id !== keep && f.t < t) { old = id; t = f.t; }
    if (old === null) break;
    fingers.delete(old);
  }
}
canvas.addEventListener('pointerdown', e => {
  if (e.pointerType === 'mouse') return;
  e.preventDefault(); lastTouch = performance.now();
  try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* (a pointer already gone) */ }
  dropGhosts();                                    // (this finger's own touchstart comes after: the count is of the others)
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, t: lastTouch });
  cam.anim = null;
  clearTimeout(tch.timer);
  if (fingers.size === 1 && laserMode && game.flying && game.flying.ship) {   // the laser: this finger drags the target
    tch.drag = true; tch.long = true; return;
  }
  if (!laserMode) laserHeld = false;
  if (fingers.size === 1 && bridgeDown(e)) return;  // the bridge tool: this finger drags the far end
  bdrag = null;                                    // (a second finger: a pinch, not a bridge)
  if (fingers.size === 1 && copyDown(e)) return;   // drawing the box, or dragging the copy
  if (fingers.size > 1 && cdrag) { cdrag = null; mouse.selecting = false; }   // (a second finger: a pinch after all)
  if (fingers.size === 1) {
    tch.drag = false; tch.long = false; tch.sx = e.clientX; tch.sy = e.clientY;
    if (dest) return;                              // choosing a destination: a slow, careful press is a tap too
    // on another country's name: hold to open its card (see drawNameHold), not a right-click
    const side = !game.tool && !game.aiming && !blueprint && !game.over && !picking && !dest ? labelHit(e.clientX, e.clientY, 16) : null;
    nameHold = side && sideAlive(side) ? { side, x: e.clientX, y: e.clientY, t0: lastTouch } : null;
    if (nameHold) {
      tch.timer = setTimeout(() => {
        const s = nameHold && nameHold.side;
        nameHold = null;
        if (!s || fingers.size !== 1 || tch.drag || !sideAlive(s)) return;
        tch.long = true; tch.pending = null;       // (so lifting the finger is no tap: no push)
        if (navigator.vibrate) navigator.vibrate(20);
        inspect(rivalObj(s)); tips.nameHeld = true;
      }, NAME_HOLD_MS);
      return;
    }
    tch.timer = setTimeout(() => {               // held still: a right-click (put the tool down)
      if (fingers.size !== 1 || tch.drag) return;
      tch.long = true; tch.pending = null;
      if (navigator.vibrate) navigator.vibrate(12);
      // keep holding on one of your buildings: demolish it (not when this press just put a tool down on it)
      if (!game.tool && !game.aiming && !blueprint) startHold(tch.sx, tch.sy);
      clickAt(2, tch.sx, tch.sy);
    }, 500);
  } else { tch.drag = true; cancelHold(); nameHold = null; }   // a second finger: a pinch, never a tap or a demolition
});
canvas.addEventListener('pointermove', e => {
  const f = e.pointerType !== 'mouse' && fingers.get(e.pointerId);
  if (!f) return;
  lastTouch = f.t = performance.now();
  dropGhosts(e.pointerId);                         // (a finger lifted unheard mid-pinch: carry on as a one-finger pan)
  if (fingers.size >= 2) {
    const [mx0, my0, d0] = fingerMid();
    f.x = e.clientX; f.y = e.clientY;
    const [mx1, my1, d1] = fingerMid();
    const [bx, by] = toWorldRaw(mx1, my1);
    if (d0 > 0) cam.zoom = clamp(cam.zoom * d1 / d0, CFG.zoomMin, CFG.zoomMax);
    const [ax, ay] = toWorldRaw(mx1, my1);
    nudgeCam(bx - ax, by - ay);
    nudgeScreen(-(mx1 - mx0) / cam.zoom, -(my1 - my0) / cam.zoom);
    look.at = [mx1, my1];
    return;
  }
  if (bdrag && bdrag.id === e.pointerId && fingers.size === 1) { bridgeMove(e); f.x = e.clientX; f.y = e.clientY; return; }
  if (cdrag && cdrag.id === e.pointerId && fingers.size === 1) { copyMove(e); f.x = e.clientX; f.y = e.clientY; return; }
  if (laserMode && fingers.size === 1 && game.flying && game.flying.ship) { nudgeLaser(e.clientX - f.x, e.clientY - f.y); f.x = e.clientX; f.y = e.clientY; return; }
  if (!tch.drag && Math.hypot(e.clientX - tch.sx, e.clientY - tch.sy) > 10) { tch.drag = true; clearTimeout(tch.timer); cancelHold(); nameHold = null; }
  if (tch.drag && !tch.long) { if (game.flying && fingers.size < 2) { flyFree = game.flying; camRide = null; } else if (camRide && !game.flying && fingers.size < 2) camRide = null; nudgeScreen(-(e.clientX - f.x) / cam.zoom, -(e.clientY - f.y) / cam.zoom); }
  f.x = e.clientX; f.y = e.clientY;
});
function liftFinger(e, cancelled) {
  if (e.pointerType === 'mouse' || !fingers.delete(e.pointerId)) return;
  lastTouch = performance.now();
  if (bdrag && bdrag.id === e.pointerId) { const d = bdrag; bdrag = null; clearTimeout(tch.timer); if (!fingers.size) bridgeUp(d, cancelled); return; }
  if (cdrag && cdrag.id === e.pointerId) { const d = cdrag; cdrag = null; clearTimeout(tch.timer); copyUp(d, e, cancelled); return; }
  cancelHold(); nameHold = null;
  clearTimeout(tch.timer);
  if (fingers.size || cancelled || tch.drag || tch.long) return;
  touchTap(e.clientX, e.clientY);
}
canvas.addEventListener('pointerup', e => liftFinger(e, false));
canvas.addEventListener('pointercancel', e => liftFinger(e, true));
canvas.addEventListener('lostpointercapture', e => liftFinger(e, true));   // (a finger the page lost track of)
// (and wherever else a finger is lifted: a capture that didn't take sends its lift to whatever is under it)
window.addEventListener('pointerup', e => { if (e.target !== canvas) liftFinger(e, true); }, true);
window.addEventListener('pointercancel', e => { if (e.target !== canvas) liftFinger(e, true); }, true);
// a rival's card is open: a tap or click anywhere on the map but a name just closes it (it never sends troops), so
// the card is easy to get rid of. Another rival's name opens that one's card instead.
function closeRivalCard(x, y) {
  if (!inspected || !inspected.rival || game.tool || game.aiming || labelHit(x, y)) return false;
  inspect(null); cardClosedAt = performance.now();
  return true;
}
function touchTap(x, y) {
  if (dest) return clickAt(0, x, y);
  if (game.aiming && !centreAim()) { const sh = shipAt(x, y); if (sh) { tch.pending = null; act({ t: 'fire', ship: sh.n, w: game.aimKind || 'missile' }); return; } }
  const [wx, wy] = toWorld(x, y), tx = Math.floor(wx), ty = Math.floor(wy);
  if (isSpan(game.tool)) { tch.pending = null; clickAt(0, x, y); mouse.in = false; return; }   // (a bridge is dragged: see bridgeDown)
  if ((game.tool || (game.aiming && !centreAim())) && inb(tx, ty)) {
    const p = tch.pending;
    if (!p || p.tool !== (game.tool || 'aim') || Math.hypot(tx - p.x, ty - p.y) > Math.max(1, 28 / cam.zoom)) {
      tch.pending = { x: tx, y: ty, tool: game.tool || 'aim' };
      mouse.x = x; mouse.y = y; mouse.in = true;    // the preview sits where you tapped
      if (tch.hints++ < 3) toast(game.aiming ? 'Tap again to fire here' : 'Tap again to build here · long-press to put it down');
      return;
    }
    [x, y] = toScreen(p.x + 0.5, p.y + 0.5);       // the second tap acts on the spot you previewed
    tch.pending = null;
    clickAt(0, x, y);
    mouse.in = !!(game.tool || game.aiming);
    return;
  }
  tch.pending = null;
  if (closeRivalCard(x, y)) return;
  clickAt(0, x, y);
  mouse.in = !!(game.tool || game.aiming);
}

// ---------- touch: copy and paste ----------
// Select mode: a finger draws the box (as a mouse does). With a copy out, a finger that comes down on it drags it.
let cdrag = null;                                  // { id, box: true } drawing the box; { id, ox, oy } dragging the copy (finger tile minus its spot)
function copyDown(e) {
  if (game.over || game.tool || game.aiming) return false;
  if (selectMode) {
    cdrag = { id: e.pointerId, box: true };
    mouse.sx = mouse.x = e.clientX; mouse.sy = mouse.y = e.clientY; mouse.selecting = true;
    return true;
  }
  if (!blueprint || !blueprint.at) return false;
  const t = tileAtScreen(e.clientX, e.clientY), at = blueprint.at;
  if (!t || !blueprint.items.some(it => Math.abs(at.x + it.dx - t.x) <= 1 && Math.abs(at.y + it.dy - t.y) <= 1)) return false;   // (a tile's slack round it: easier to grab small)
  cdrag = { id: e.pointerId, ox: t.x - at.x, oy: t.y - at.y };
  return true;
}
function copyMove(e) {
  const d = cdrag;
  if (d.box) { mouse.x = e.clientX; mouse.y = e.clientY; return; }
  const t = tileAtScreen(e.clientX, e.clientY);
  if (t && blueprint && blueprint.at) blueprint.at = { x: t.x - d.ox, y: t.y - d.oy };
}
function copyUp(d, e, cancelled) {
  if (!d.box) return;
  mouse.selecting = false;
  if (cancelled || Math.hypot(e.clientX - mouse.sx, e.clientY - mouse.sy) < 12) return;   // (a tap, not a box: Select stays on)
  finishSelection(mouse.sx, mouse.sy, e.clientX, e.clientY);
}

// ---------- touch: building a bridge ----------
// With the bridge tool out, press on your own coast to put the first end down there, then drag: the far end follows a
// little above your finger (so the finger doesn't hide it), the span drawn green when it can be built and red when
// not, and the card beside it says how long it is and what it costs. Lift your finger on a good far shore and it's
// built. Lift anywhere else and the first end stays where it is: press anywhere and drag again, or tap your own land
// to move the first end. A tap on the far shore builds too. A second finger (a pinch) puts the drag off; Cancel lets go.
let bdrag = null;                                  // { id, sx, sy, fx, fy, moved, fresh }
const tileAtScreen = (x, y) => { const [wx, wy] = toWorld(x, y), tx = Math.floor(wx), ty = Math.floor(wy); return inb(tx, ty) ? { x: tx, y: ty, i: idx(tx, ty) } : null; };
function bridgeDown(e) {
  if (!isSpan(game.tool) || game.over || blueprint) return false;
  let fresh = false;
  if (game.tool === 'wall') game.bridgeStart = null;   // (a wall starts wherever you press on your land)
  if (game.bridgeStart == null) {                  // no first end yet: only a press on your own land starts one
    const t = tileAtScreen(e.clientX, e.clientY);
    if (!t || !isMine(t.i)) return false;          // (anywhere else a finger pans the map as usual)
    game.bridgeStart = t.i; fresh = true;
  }
  clearTimeout(tch.timer); cancelHold(); nameHold = null;
  tch.drag = false; tch.long = false; tch.pending = null;
  bdrag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, fx: e.clientX, fy: e.clientY, moved: false, fresh };
  return true;
}
function bridgeMove(e) {
  const d = bdrag;
  d.fx = e.clientX; d.fy = e.clientY;
  if (!d.moved && Math.hypot(d.fx - d.sx, d.fy - d.sy) > 10) d.moved = true;
  if (d.moved) bridgeAim();
}
// the far end: above the finger, and only over the map
function bridgeAim() {
  const d = bdrag, [top, bot] = mapBand();
  mouse.x = d.fx; mouse.y = Math.max(top + 2, d.fy - DRAG_LIFT);
  mouse.in = d.fy < bot;
}
// every frame while dragging the far end: near an edge the view scrolls that way, as when dragging out of the bar
function stepBridgeDrag(dt) {
  const d = bdrag;
  if (!d || !d.moved) return;
  const [top, bot] = mapBand(), E = 44, gy = d.fy - DRAG_LIFT;
  const push = gap => gap < E ? (1 - Math.max(0, gap) / E) ** 2 : 0;
  const vx = push(cw - d.fx) - push(d.fx), vy = -push(gy - top) + push(bot - d.fy);
  d.edgeT = vx || vy ? (d.edgeT || 0) + dt : 0;
  if (d.edgeT > 0.35) { const sp = 260 * Math.min(1, (d.edgeT - 0.35) / 0.5) * dt / cam.zoom; nudgeScreen(vx * sp, vy * sp); camRide = null; }
  bridgeAim();
}
function bridgeUp(d, cancelled) {
  const st = game.bridgeStart;
  if (cancelled || !isSpan(game.tool) || st == null) { mouse.in = false; return; }
  if (game.tool === 'wall') {
    const t = d.moved && mouse.in ? hoverTile() : null, p = t && t.i !== st ? wallPlan(st, t.i) : null, C = countryAt(st), miss = p && !p.why && missingFor(p.cost, C);
    if (!p) { game.bridgeStart = null; mouse.in = false; return d.moved ? undefined : toast(wallDrag); }   // (a tap, or back where it started: nothing)
    if (p.why || miss) return toast(`${p.why || `${C.short} doesn't have enough ${miss}: this wall costs ${fmtNum(p.cost.stone)} stone`}. Drag again, or tap Cancel.`);   // (the red one stays where you left it)
    mouse.in = false;
    return wallClick(t.i);
  }
  if (!d.moved) {                                  // a tap
    mouse.in = false;
    const t = tileAtScreen(d.sx, d.sy);
    if (d.fresh) return toast('First end down. Now drag the other end across the water, and let go on the far shore');
    if (t && !isMine(t.i) && t.i !== st && !bridgePlan(st, t.i).why) return bridgeClick(t.i);   // the far shore itself: build
    if (t && isMine(t.i)) { game.bridgeStart = t.i; return toast('First end moved here. Now drag the other end across the water'); }
    return toast(t ? bridgePlan(st, t.i).why || 'Drag the other end across the water' : 'Drag the other end across the water');
  }
  const t = mouse.in ? hoverTile() : null;
  if (!t) { mouse.in = false; return toast('Drag the other end across the water, and let go on the far shore'); }
  const p = bridgePlan(st, t.i), C = p.s != null && owner[p.s] ? countryAt(p.s) : null, miss = !p.why && C ? missingFor(p.cost, C) : null;
  if (p.why || miss) return toast(`${p.why || `${C.short} doesn't have enough ${miss}: this bridge costs ${fmtNum(p.cost.stone)} stone`}. Drag again, or tap Cancel.`);   // (the red span stays where you left it)
  mouse.in = false;
  bridgeClick(t.i);
}

// ---------- touch screens: drag a building out of the bar onto the map to build it ----------
// Press a building in the bar and drag: a ghost of it follows a little above your finger, with its zone, and the help
// under the top bar says what's wrong with a spot that won't do. Let go on the map to build there; let go on a bad
// spot or back on the bar and nothing is built or spent. Holding the ghost near an edge scrolls the map.
// A bridge: drag from your coast across the water and let go on the far side. A plain tap on a slot says what it is.
// (a mouse on a touch screen still clicks the old way). A click is judged by the press that started it: iPhones can
// report a finger tap's click as a mouse click, which sent menu picks down the mouse path, so a building only reached
// the bar's recent slots once you had built it, and the expensive ones like the nuclear plant or silo never did.
let pressType = TOUCH ? 'touch' : 'mouse';
addEventListener('pointerdown', e => { pressType = e.pointerType || pressType; if (e.pointerType && e.pointerType !== 'mouse') lastTouch = performance.now(); }, true);
addEventListener('pointerup', e => { if (e.pointerType && e.pointerType !== 'mouse') lastTouch = performance.now(); }, true);   // (the copy comes after the finger lifts)
const touchPick = e => TOUCH && (e.type === 'click' ? pressType : e.pointerType) !== 'mouse';
const DRAG_LIFT = 56;                              // the ghost sits this far above the finger, so the finger doesn't hide it
let barDrag = null, barHints = 0;
// a pick from the build menu: onto the first of the bar's two recent slots (unless it's on the bar already)
function toBar(type) {
  const { slots, used, world } = shownBar();
  let k = slots.indexOf(type);
  if (k < 0 && !fitsBar(type, world)) { renderBuildBar(); return; }   // (a dimmed card: no use on this world, so not on its bar)
  if (k < 0) {
    slots[4] = slots[3]; used[4] = used[3];
    slots[3] = type; used[3] = ++game.useTick; k = 3;
  }
  renderBuildBar();
  flashSlot(k);
  if (barHints++ < 3) toast(`${CFG.buildings[type].name}: drag it from the bar onto the map to build`);
}
// the map between the bars, where a drop builds
const mapBand = () => [$('topbar').offsetHeight, $('bottom').getBoundingClientRect().top];
function bindBarDrag() {
  const bar = $('build');
  bar.addEventListener('pointerdown', e => {
    const el = e.target.closest('.bbtn[data-type]');
    if (!el || !touchPick(e) || !isUnlocked(el.dataset.type, ME) || barDrag) return;
    e.preventDefault();
    try { bar.setPointerCapture(e.pointerId); } catch (_) {}   // (the bar can be redrawn mid-drag: hold on to the finger here, not on the slot)
    barDrag = { id: e.pointerId, type: el.dataset.type, sx: e.clientX, sy: e.clientY, fx: e.clientX, fy: e.clientY, moved: false, out: false };
  });
  bar.addEventListener('pointermove', e => {
    const d = barDrag;
    if (!d || e.pointerId !== d.id) return;
    d.fx = e.clientX; d.fy = e.clientY;
    if (!d.moved && Math.hypot(d.fx - d.sx, d.fy - d.sy) > 8) {
      d.moved = true; tips.dragged = true;
      if (menuOpen) toggleBuildMenu(false);
      if (techOpen) toggleTechTree(false);
      inspect(null); setAiming(false);
      setTool(d.type);
    }
    if (d.moved) barDragAim();
  });
  const end = cancelled => e => {
    const d = barDrag;
    if (!d || e.pointerId !== d.id) return;
    // drop where the finger really let go, against where the bars are now (they can move, e.g. on rotation)
    if (!cancelled && d.moved) { d.fx = e.clientX; d.fy = e.clientY; barDragAim(); }
    barDrag = null;
    if (!d.moved) { if (!cancelled) sayBarSlot(d.type); return; }
    const t = !cancelled && mouse.in ? hoverTile() : null;
    const keep = t && !game.over && dropBuilding(d.type, placeSpot(d.type, t).i) === 'keep';
    if (!keep) setTool(null);                      // (a bridge's first end put down: the tool stays out for the other)
    mouse.in = false;
  };
  bar.addEventListener('pointerup', end(false));
  bar.addEventListener('pointercancel', end(true));
  bar.addEventListener('lostpointercapture', end(true));
}
// where the ghost is: above the finger, and only over the map (dragging back onto the bar puts it away)
function barDragAim() {
  const d = barDrag, [top, bot] = mapBand();
  mouse.x = d.fx; mouse.y = d.fy - DRAG_LIFT;
  mouse.in = d.fy < bot && mouse.y > top;
  if (d.fy < bot - 60) d.out = true;               // it has been out on the map: from now on the bottom edge scrolls too
  if (d.type === 'bridge' && mouse.in) {           // a bridge starts at the last tile of your land the ghost crossed
    const t = hoverTile();
    if (t && isMine(t.i)) game.bridgeStart = t.i;
  }
}
// every frame while dragging: near an edge of the map the view scrolls that way, faster the closer you are
function stepBarDrag(dt) {
  stepBridgeDrag(dt);
  const d = barDrag;
  if (!d || !d.moved) return;
  const [top, bot] = mapBand(), E = 44, gy = d.fy - DRAG_LIFT;
  // gentle: a short pause at the edge before it moves, then slowly, faster only right at the edge (it used to run off
  // at 520 px a second the moment a finger came near the edge, too fast to place anything there)
  const push = (gap) => gap < E ? (1 - Math.max(0, gap) / E) ** 2 : 0;
  const vx = push(cw - d.fx) - push(d.fx), vy = push(gy - top) * -1 + (d.out ? push(bot - d.fy) : 0);
  d.edgeT = (vx || vy) && mouse.in ? (d.edgeT || 0) + dt : 0;
  if (d.edgeT > 0.35) { const sp = 260 * Math.min(1, (d.edgeT - 0.35) / 0.5) * dt / cam.zoom; nudgeScreen(vx * sp, vy * sp); camRide = null; }   // (a Moon lock stays: the scroll moves the view across the Moon, which keeps following it)
  barDragAim();
}
// let go on the map: build it there, or say why not
function dropBuilding(type, i) {
  if (type === 'wall') {                           // the tool stays out: a wall is drawn with the finger on the map itself
    game.bridgeStart = null;
    toast(isMine(i) ? wallDrag : 'Walls go on your own land. ' + wallDrag);
    return 'keep';
  }
  if (type === 'bridge') {                         // dropped on your land: the first end goes there, then drag the other
    const st = game.bridgeStart;
    if (st != null && st !== i && !isMine(i) && !bridgePlan(st, i).why) return bridgeClick(i);   // (dragged right across: built)
    if (isMine(i)) { game.bridgeStart = i; toast('First end down. Now drag the other end across the water, and let go on the far shore'); return 'keep'; }
    game.bridgeStart = null;
    return toast(st != null && st !== i ? bridgePlan(st, i).why || 'Drop the bridge on your own coast' : 'Drop the bridge on your own coast, then drag its other end across the water');
  }
  const why = canBuild(i, type);
  if (why) return toast(why.replace(/^Click one of your (\w+)s: a/, 'Drop it on one of your $1s: a'));
  act({ t: 'build', i, type });
}
// a plain tap on a slot: what it is and what it costs
function sayBarSlot(type) {
  const b = CFG.buildings[type], cost = Object.entries(shownCost(type)).filter(([, n]) => n > 0).map(([r, n]) => `${n} ${r}`).join(' · ');
  toast(type === 'wall' ? `Wall: ${CFG.wall.stone} stone a tile. Drag it onto your land, then press and drag to draw the wall.`
    : type === 'bridge' ? 'Bridge: stone for every tile of water. Drag it onto your coast, then drag its other end across the water.'
    : `${b.name}${cost ? ': ' + cost : ''}. Drag it onto the map to build.`);
}

// on-screen buttons for touch screens: the keys, and a steering pad while you drive
function bindTouchButtons() {
  const onAct = e => {
    const b = e.target.closest('button[data-act]');
    if (!b) return;
    const what = b.dataset.act;
    if (what === 'build') toggleBuildMenu();
    else if (what === 'fire') toggleAim('missile');
    else if (what === 'nuke') toggleAim('nuke');
    else if (what === 'next') nextCountry(1);
    else if (what === 'map') toggleMapView();
    else if (what === 'home') goHome();
    else if (what === 'transport') toggleFlag();
    else if (what === 'drive') nextVehicle();
    else if (what === 'cancel') cancelAll(!TOUCH);   // (on PC the same as Esc: the camera stays on the Moon or planet you're locked onto)
    else if (what === 'log') toggleLog();
    else if (what === 'tech') toggleTechTree();
    else if (what === 'tips') toggleTipBook();
    else if (what === 'select') startSelect();
    else if (what === 'place') pasteHere();
  };
  bindBarDrag();
  $('tbar').addEventListener('click', onAct);
  $('mt-menu').addEventListener('click', onAct);
  // phones: the menu button at the top right opens more options; picking one closes them again
  const more = on => { $('mt-morepanel').classList.toggle('show', on); $('mt-more').classList.toggle('on', on); };
  $('mt-more').addEventListener('click', () => more(!$('mt-morepanel').classList.contains('show')));
  $('mt-expand').addEventListener('click', () => $('topbar').click());
  document.querySelector('#inspect .imore').addEventListener('click', () => $('inspect').classList.toggle('more'));
  document.querySelector('#inspect .iinfo').addEventListener('click', () => { $('inspect').classList.toggle('more'); updateInspect(); });
  $('mt-morepanel').addEventListener('click', e => { if (e.target.closest('button[data-act]')) { onAct(e); more(false); } });
  // phones: the bottom sheet's tabs; tapping the open one folds the sheet down to the people meter and the tabs
  $('mtabs').addEventListener('click', e => {
    const b = e.target.closest('button[data-tab]');
    if (!b) return;
    const tab = $('bottom').dataset.tab === b.dataset.tab ? '' : b.dataset.tab;
    $('bottom').dataset.tab = tab;
    for (const t of $('mtabs').children) t.classList.toggle('on', t.dataset.tab === tab);
  });
  $('bottom').dataset.tab = '';                    // (the sheet starts folded: Build opens the build bar)
  $('mt-all').addEventListener('click', () => toggleBuildMenu());
  // phones: the top bar is one row of numbers; a tap opens the full details, another closes them
  $('topbar').addEventListener('click', e => {
    if (!phoneUI() || e.target.closest('.res.country')) return;   // (phones: the country's name flies there instead)
    const open = $('topbar').classList.toggle('open');
    $('mt-expand').classList.toggle('on', open);
  });
  $('msgbtn').addEventListener('click', () => toggleLog());
  // a click or tap anywhere else closes the history
  document.addEventListener('pointerdown', e => { if (logOpen && !e.target.closest('#loglist, #msgbtn, #toast')) toggleLog(false); }, true);
  $('loglist').addEventListener('click', onLogClick);
  $('buildbtn').addEventListener('click', () => toggleBuildMenu());
  $('haltbtn').addEventListener('click', () => { act({ t: 'halt' }); $('haltbtn').hidden = true; });
  $('techbtn')?.addEventListener('click', () => toggleTechTree());
  document.querySelector('#techtree .tt-x').addEventListener('click', () => toggleTechTree(false));
  for (const b of document.querySelectorAll('#dpad [data-key]')) {
    const k = b.dataset.key, up = () => { keys.delete(k); b.classList.remove('on'); };
    b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); keys.add(k); b.classList.add('on'); });
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
  }
  $('dp-settle').addEventListener('click', () => { if (game.flying) act(landCmd(game.flying) || { t: 'engine', id: game.flying.n }); });
  $('dp-park').addEventListener('click', () => cancelAll());
  bindFlightPad();
  $('orders').addEventListener('click', e => {   // the x on the orders line: cancel them
    if (!e.target.closest('.o-x')) return;
    const C = activeCountry();
    if (C) act({ t: 'clearOrders', c: C.id });
  });
  $('tip').addEventListener('click', e => {
    if (e.target.closest('.tip-next')) closeTip(false);
    else if (e.target.closest('.tip-x')) closeTip(!tipXSkips());   // (on the first opening tips × only skips that tip: people close the first ones by reflex)
  });
  $('bm-tips').addEventListener('click', () => toggleTipBook(true));
  $('tb-onoff').addEventListener('click', () => toggleTips());
  $('tb-again').addEventListener('click', () => restartTips());
  document.querySelector('#tipbook .tt-x').addEventListener('click', () => toggleTipBook(false));
  $('bm-x').addEventListener('click', () => toggleBuildMenu(false));
  renderTipsButton();
  $('bm-new').addEventListener('click', () => { if (confirm('Start a new map? This deletes your saved game.')) newGame(); });
}
// the Stop advance button (on the people panel) shows only while one of your advances is under way
function updateHaltButtons() {
  const on = myPushes();
  const el = $('haltbtn'); if (el.hidden !== !on) el.hidden = !on;
}
// Fire and Nuke show only when a silo of that kind could hit what you're looking at: on phones the crosshair's spot
// (40% down the screen), on computers anywhere on the visible map (aiming follows the mouse there). A silo that's
// reloading still counts: the button stays, dimmed, so it doesn't blink away after every shot. While you're aiming
// that weapon the button always stays (it stops aiming). To stop it flickering at the edge of the range, it comes
// back as soon as you're in reach but goes only once you're 3 tiles past it for half a second.
const reachUI = { missile: { on: false, out: 0 }, nuke: { on: false, out: 0 } };
function weaponReach(kind) {
  const silos = silosOf(kind);
  if (!silos.length) { reachUI[kind].on = false; return { show: false, wait: false }; }
  const st = reachUI[kind], margin = st.on ? 3 : 0, now = performance.now();
  // Everything in drawn-space (where things are on screen, before any tile lookup): each silo, the ground of the
  // world it stands on and points of the screen. A silo counts when some point on
  // screen is on its body's ground and within its range: so looking at the Moon, space or another planet shows
  // nothing unless a silo up there reaches it. Locked onto a body (the Moon, a planet, the Sun), only silos on that
  // body count, even when your world is a dot in the corner.
  const sites = silos.filter(b => !cam.follow || cam.follow === worldAt(b.i)).map(b => {
    const w = worldOf(b.i), [wx, wy] = worldToSpace(w, b.i % W + 0.5, ((b.i / W) | 0) + 0.5), [gx, gy] = w === HOME ? [DISK.cx, DISK.cy] : worldToSpace(w, w.gx, w.gy);
    return { b, wx, wy, R: weaponOf(b).range + margin, gx, gy, gr: w.r };
  });
  const pts = [];
  if (TOUCH) pts.push(toWorldRaw(...aimScreen()));
  else for (let j = 0; j <= 18; j++) for (let k = 0; k <= 14; k++) pts.push(toWorldRaw(cw * j / 18, ch * k / 14));
  let reach = false, ready = false;
  for (const o of sites) {
    let hit = false;
    for (const [px, py] of pts) {
      if ((px - o.wx) ** 2 + (py - o.wy) ** 2 <= o.R * o.R && (px - o.gx) ** 2 + (py - o.gy) ** 2 <= o.gr * o.gr) { hit = true; break; }
    }
    if (hit) { reach = true; if ((o.b.ready || 0) <= game.time) { ready = true; break; } }
  }
  if (reach) { st.on = true; st.out = 0; }
  else if (st.on) { if (!st.out) st.out = now; else if (now - st.out > 500) st.on = false; }
  return { show: st.on, wait: st.on && reach && !ready };
}
function setAimButton(id, show, wait) {
  show = show && !game.flying && !dest;            // (flying: F and K are the ship's, and the card sits there)
  for (const el of document.querySelectorAll(`#tbar [data-act="${id}"]`)) {
    if (el.hidden !== !show) el.hidden = !show;
    if (el.classList.contains('wait') !== wait) el.classList.toggle('wait', wait);
  }
}
// computers: Fire, Nuke and Drive in a column at the right, under Build / Chat / Leave game, each only while it makes
// sense (the keys F, K and X still work)
function updatePcButtons() {
  const bottomH = $('bottom').offsetHeight, topH = $('topbar').offsetHeight;   // (read first: the menu fits between the bars)
  if (bottomH !== barH.bottom) { barH.bottom = bottomH; document.body.style.setProperty('--bottom-h', bottomH + 'px'); }
  if (topH !== barH.top) { barH.top = topH; document.body.style.setProperty('--top-h', topH + 'px'); }
  const show = (id, on) => { const el = document.querySelector(`#tbar [data-act="${id}"]`); if (el && el.hidden !== !on) el.hidden = !on; };
  const nuking = !!game.aiming && game.aimKind === 'nuke', firing = !!game.aiming && !nuking;
  const rm = weaponReach('missile'), rn = weaponReach('nuke');
  setAimButton('fire', firing || rm.show, !firing && rm.wait);
  setAimButton('nuke', nuking || rn.show, !nuking && rn.wait);
  show('drive', !game.flying && !dest && hasVehicle());
  show('transport', !game.flying && !game.over && !game.lobby && !picking);
  document.querySelector('#tbar [data-act="transport"]').classList.toggle('on', rideOpen || !!dest);
  if (rideOpen) renderRides();
  destUI();
  show('cancel', !!(game.tool || blueprint || game.aiming));   // holding a building, a copied blueprint, or aiming: Cancel (Esc) lets go
  const f = document.querySelector('#tbar [data-act="fire"]'), n = document.querySelector('#tbar [data-act="nuke"]');
  if (f.classList.contains('on') !== firing) f.classList.toggle('on', firing);
  if (n.classList.contains('on') !== nuking) n.classList.toggle('on', nuking);
  const all = $('mt-all'); if (all.classList.contains('on') !== menuOpen) all.classList.toggle('on', menuOpen);   // the All tile beside the build bar
}
// which buttons make sense right now
let barH = { bottom: -1, top: -1 };
// flying on a touch screen: the round engine button, the throttle lever (drag it) and its marks (tap one)
let leverV = null;                                 // where your finger holds the lever (shown before the command lands)
function bindFlightPad() {
  // a warship's laser: LASER starts aiming, then the same button is Fire / Stop; Done stops aiming
  $('dp-laser').addEventListener('click', () => { if (!laserMode) toggleLaser(); else toggleFire(); });
  $('dp-ldone').addEventListener('click', () => { if (laserMode) toggleLaser(); });
  $('dp-vearth').addEventListener('click', () => { if (laserMode && laserView !== 'ground') toggleLaserView(); });
  $('dp-vship').addEventListener('click', () => { if (laserMode && laserView !== 'ship') toggleLaserView(); });
  $('dp-engine').addEventListener('click', () => {
    const f = game.flying;
    if (f) act(landCmd(f) || { t: 'engine', id: f.n, keep: true });   // (the lever stays where you put it)
  });
  const setTo = v => {
    const f = game.flying;
    if (!f) return;
    v = Math.round(clamp(v, 0, 1) * 100) / 100;
    if (v !== leverV) { leverV = v; act({ t: 'throttle', id: f.n, v }); }
    showFlightPad(f);
  };
  const lever = $('dp-lever'), fromY = e => { const r = lever.getBoundingClientRect(); return 1 - (e.clientY - r.top - 11) / (r.height - 22); };
  lever.addEventListener('pointerdown', e => { e.preventDefault(); lever.setPointerCapture(e.pointerId); setTo(fromY(e)); });
  lever.addEventListener('pointermove', e => { if (lever.hasPointerCapture(e.pointerId)) setTo(fromY(e)); });
  const letGo = () => { leverV = null; };
  lever.addEventListener('pointerup', letGo); lever.addEventListener('pointercancel', letGo);
  for (const b of document.querySelectorAll('#dpad [data-thr]')) b.addEventListener('click', () => { setTo(+b.dataset.thr); leverV = null; });
}
// draw the engine button, fuel ring and lever from the craft you fly (only what changed)
const flightPadShown = {};
function showFlightPad(f) {
  const set = (k, v, fn) => { if (flightPadShown[k] !== v) { flightPadShown[k] = v; fn(v); } };
  const tank = tankOf(f), fuel = clamp(f.fuel / tank, 0, 1), empty = f.fuel <= 0, dock = canShipDock(f), land = canLandHere(f);
  const thr = leverV ?? f.throttle, eng = $('dp-engine');
  set('eng', dock ? 'Dock here' : land ? 'Land here' : empty ? 'NO FUEL' : f.engine ? 'ON' : 'OFF', v => { eng.lastElementChild.textContent = v; });
  set('engc', land ? 'land' : empty ? 'empty' : f.engine ? 'on' : '', v => { eng.className = v; });
  set('ring', (fuel * 364.4).toFixed(1), v => $('dp-fuelring').setAttribute('stroke-dasharray', `${v} 365`));
  set('fcol', fuel < 0.15 ? '#ff7a6b' : f.ship ? '#c9d0e0' : '#5fc4f0', v => $('dpad').style.setProperty('--fuel', v));
  set('ftxt', `${f.ship ? 'HELIUM-3' : 'FUEL'} ${Math.round(fuel * 100)}%`, v => { $('dp-fuel').textContent = v; });
  set('flow', fuel < 0.15, v => $('dp-fuel').classList.toggle('low', v));
  set('thr', Math.round(thr * 100), v => {
    $('dp-thrpct').textContent = v + '%';
    const lever = $('dp-lever'), px = v / 100 * 196;
    lever.style.setProperty('--kb', px.toFixed(0) + 'px'); lever.style.setProperty('--fh', (px + 6).toFixed(0) + 'px');
    for (const b of document.querySelectorAll('#dpad [data-thr]')) b.classList.toggle('cur', Math.round(+b.dataset.thr * 100) === v);
  });
  set('lon', !!f.engine && !empty, v => $('dp-lever').classList.toggle('on', v));
  set('ship', !!f.ship, v => $('dpad').classList.toggle('ship', v));
  if (!f.ship) return;
  const on = laserMode, dead = f.hot || f.fuel <= lasKeep(f), burning = !!(f.las && f.las.on), heat = Math.round((f.heat || 0) * 100);
  set('lason', on, v => $('dpad').classList.toggle('lason', v));
  set('lcls', (!on ? '' : dead ? 'dead' : laserHeld ? 'fire' : 'armed') + (f.hot ? ' hot' : ''), v => { $('dp-laser').className = v; });
  set('llab', !on ? 'LASER' : dead ? (f.hot ? 'OVERHEATED' : 'RESERVE') : laserHeld ? 'STOP' : 'FIRE', v => { $('dp-laser').children[1].textContent = v; });
  set('lsub', !on ? (heat ? `heat ${heat}%` : 'tap to aim') : laserHeld && burning ? `firing · heat ${heat}%` : `heat ${heat}%`, v => { $('dp-laser').children[2].textContent = v; });
  set('lheat', heat, v => $('dp-laser').style.setProperty('--heat', v + '%'));
  set('lworld', bodyName(on ? laserWorld : HOME), v => { $('dp-vearth').textContent = v; });
  set('lview', laserView, v => { $('dp-vearth').classList.toggle('cur', v === 'ground'); $('dp-vship').classList.toggle('cur', v === 'ship'); });
}
function updateTouchButtons() {
  // Runs 10 times a second. Read the bar heights first, while the layout is still clean, and only write
  // what changed: a write followed by a read (or any change to a style on <body>) makes the browser redo
  // the layout and styles of the whole page.
  const bottomH = $('bottom').offsetHeight, topH = $('topbar').offsetHeight;
  let msgB = -1;
  if (phoneUI()) {                                 // phones: messages sit just above whatever is at the bottom: the bar, the tip, a card
    let y = bottomH ? $('bottom').getBoundingClientRect().top : innerHeight;   // (flying: the bottom bar steps aside)
    if ($('tip').offsetHeight) y = Math.min(y, $('tip').getBoundingClientRect().top);   // (none while aiming or copying)
    if (!$('haltbtn').hidden) y = Math.min(y, $('haltbtn').getBoundingClientRect().top);
    if ($('inspect').classList.contains('open') && !sideUI()) y = Math.min(y, $('inspect').getBoundingClientRect().top);
    const padB = Math.round(innerHeight - y + 10);  // aiming a missile: the Fire button sits above all that, and messages above it
    if (padB !== barH.pad) { barH.pad = padB; document.body.style.setProperty('--pad-b', padB + 'px'); }
    if (!$('launchpad').hidden) y = Math.min(y, $('launchpad').getBoundingClientRect().top);
    const dp = $('dpad');                          // flying: above the steering buttons
    if (dp && !dp.hidden && dp.offsetHeight) y = Math.min(y, dp.getBoundingClientRect().top);
    msgB = Math.round(innerHeight - y + 6);
  }
  if (bottomH !== barH.bottom) { barH.bottom = bottomH; document.body.style.setProperty('--bottom-h', bottomH + 'px'); }
  if (topH !== barH.top) { barH.top = topH; document.body.style.setProperty('--top-h', topH + 'px'); }
  if (msgB >= 0 && msgB !== barH.msg) { barH.msg = msgB; document.body.style.setProperty('--msg-b', msgB + 'px'); }
  const tbarB = Math.round($('tbar').getBoundingClientRect().bottom);   // the card sits below the buttons, however many rows they take
  if (tbarB !== barH.tbar) { barH.tbar = tbarB; document.body.style.setProperty('--tbar-b', tbarB + 'px'); }
  const show = (id, on) => { for (const el of document.querySelectorAll(`[data-act="${id}"]`)) if (el.hidden !== !on) el.hidden = !on; };
  const rm = weaponReach('missile'), rn = weaponReach('nuke'), firing = !!game.aiming && game.aimKind !== 'nuke', nuking = !!game.aiming && game.aimKind === 'nuke';
  // (a copy in hand, held sideways: only Place and Cancel, as a low screen has no room for them all)
  const copying = selectMode || !!(blueprint && blueprint.at), room = !(copying && sideUI());
  if (document.body.classList.contains('copying') !== copying) document.body.classList.toggle('copying', copying);
  setAimButton('fire', room && (firing || rm.show), !firing && rm.wait);
  setAimButton('nuke', room && (nuking || rn.show), !nuking && rn.wait);
  show('drive', room && !game.flying && !dest && hasVehicle());
  show('transport', room && !game.flying && !game.over && !game.lobby && !picking);
  document.querySelector('#tbar [data-act="transport"]').classList.toggle('on', rideOpen || !!dest);
  if (rideOpen) renderRides();
  destUI();
  show('cancel', !!(game.tool || game.aiming || blueprint || selectMode || cam.follow || menuOpen));
  show('place', !!(blueprint && blueprint.at) && !game.tool && !game.aiming);
  show('next', myCountries().filter(c => c.tiles).length > 1);
  document.querySelector('#tbar [data-act="fire"]').classList.toggle('on', !!game.aiming && game.aimKind !== 'nuke');
  document.querySelector('#tbar [data-act="nuke"]').classList.toggle('on', !!game.aiming && game.aimKind === 'nuke');
  document.querySelector('#tbar [data-act="build"]').classList.toggle('on', menuOpen);
  $('mt-all').classList.toggle('on', menuOpen);
  $('dpad').classList.toggle('show', !!game.flying && !menuOpen);
  // touch, flying: the pad shows the engine, fuel ring, throttle lever (and a warship's laser), and the build bar steps aside
  const flying = !!game.flying && TOUCH;
  if ($('dpad').classList.contains('fly') !== flying) { $('dpad').classList.toggle('fly', flying); document.body.classList.toggle('flying', flying); }
  if (flying) showFlightPad(game.flying);
  const fly = !!game.flying, mid = fly ? [canShipDock(game.flying) ? 'Dock here' : canLandHere(game.flying) ? (!game.flying.ship && game.flying.crew >= 2 && awayOver(game.flying) ? 'Settle here' : 'Land here') : game.flying.engine ? 'Engine off' : 'Engine on', 'Stop flying'] : ['Settle', 'Park'];   // same pad, rocket words
  if ($('dp-settle').textContent !== mid[0]) { $('dp-settle').textContent = mid[0]; $('dp-park').textContent = mid[1]; }
  if (!game.flying) for (const k of ['arrowup', 'arrowdown', 'arrowleft', 'arrowright']) keys.delete(k);
}

function clampCam() {
  // you can pan out as far as the edge of the solar system
  const reach = SUN.dist + BODY.seedworld.orbit + BODY.seedworld.r * 6;
  cam.x = clamp(cam.x, DISK.cx - reach, DISK.cx + reach);
  cam.y = clamp(cam.y, DISK.cy - reach, DISK.cy + reach);
}
// M cycles: your view -> whole disk -> moon's orbit -> whole solar system -> back to your view
let mapStage = 0;
const orbitZoom = () => clamp(Math.min(cw, ch - 200) / (2 * Math.max(...AWAY.filter(w => w.round === HOME).map(w => w.orbitR + w.r))) * 0.96, CFG.zoomMin, CFG.zoomMax);
const systemZoom = () => clamp(Math.min(cw, ch - 200) / (2 * (BODY.seedworld.orbit + BODY.seedworld.r * 2.5)) * 0.96, CFG.zoomMin, CFG.zoomMax);
function toggleMapView() {
  if (!game.flying) camRide = null;                // zooming out to the map lets go of a station
  stopFollow();
  if (mapStage === 0) {
    savedView = { ...cam, anim: null }; mapStage = 1;
    const z = fitZoom(); flyCam(DISK.cx, DISK.cy + 36 / z, z);
  } else if (mapStage === 1) {
    mapStage = 2;
    const z = orbitZoom(); flyCam(DISK.cx, DISK.cy + 36 / z, z);
  } else if (mapStage === 2) {
    cam.anim = null;
    followBody('sun', { zoom: systemZoom(), quiet: true, keepView: true });   // the whole system, centred on the sun
    mapStage = 3;
  } else {
    if (savedView) {                               // glide back down to where you were
      const { x, y, zoom } = savedView;
      Object.assign(cam, savedView, { x: cam.x, y: cam.y, zoom: cam.zoom });
      flyCam(x, y, zoom);
    }
    savedView = null; mapStage = 0;
  }
}
// The camera can ride along with something moving (the rocket you fly, a shot you follow): locked onto
// where it's drawn, so it holds still in the middle of the view the way a planet does when you lock onto it.
// `ox, oy` is the gap when the ride starts; it closes smoothly instead of jumping.
let camRide = null;
// (screen only) flying, you dragged the view away: the ship you fly, and the camera no longer rides along with it
// until you press Back to ship (or C)
let flyFree = null;
function backToShip() {
  flyFree = null; dropBack();
  if (lookAway) { lookAway = null; if (cam.follow) { stopFollow(); flightView(game.flying); } }   // (from a message's place on another world)
  if (game.flying && !cam.follow) rideWith(game.flying);   // (the gap closes smoothly: the camera glides back)
}
const rideOn = o => o === game.flying || (o.d1 != null && !o.done && (game.spaceShots || []).includes(o));
function rideWith(o) {
  const [x, y] = ridePos(o);
  camRide = { o, ox: cam.x - x, oy: cam.y - y };
}
const ridePos = o => o.d1 != null ? shotXY(o, o.age + lead) : shownFlight(o);
// Coming down over the ground, the camera backs out (never in) until the touchdown X is on screen with the rocket.
function fitLanding(dt) {
  const fp = flyPred, f = game.flying;
  if (!fp || fp.f !== f || !f.over || f.landed || fp.P.end !== 'land' || !fp.P.pts.length || zoomGoal) return;
  if (f.vh > 0) return;                            // (still climbing: the X runs off ahead of a rocket going up, so leave the view be)
  const [px, py] = fp.P.pts[fp.P.pts.length - 1], [wx, wy] = fp.P.grid ? worldToSpace(fp.P.grid, px, py) : [px, py];
  const [sx, sy] = toScreenRaw(wx, wy), m = Math.min(80, cw * 0.12), hud = document.getElementById('flight-hud');
  const c = hud && hud.style.display !== 'none' ? hud.getBoundingClientRect() : null;   // (and not under the rocket card)
  // (the card's own width plus a margin for the X's label: on a phone the card fills most of the screen's width, so a
  // fixed 200px margin covered the whole screen and the camera backed out forever)
  const underCard = c && sx > c.left - Math.min(200, c.left * 0.25) && sy > c.top - 30 && sy < c.bottom + 30;
  // (an X right by the rocket stays by it however far you back out: zooming out can't help, so don't)
  const [rx, ry] = toScreenRaw(...ridePos(f));
  if (Math.hypot(sx - rx, sy - ry) < 60) return;
  if (sx < m || sy < m + 60 || sx > cw - m || sy > ch - m - 60 || underCard) cam.zoom = Math.max(CFG.zoomMin, cam.zoom * Math.exp(-dt * 2));
}
function panKeys(dt) {
  if (groundView()) { camRide = null; return; }     // laser on, view held on the closest world: the camera stays put on it (wheel and pinch still zoom)
  if (rideOver(game.flying, dt)) return;
  if (game.flying && !cam.follow && flyFree !== game.flying && (!camRide || camRide.o !== game.flying)) rideWith(game.flying);
  if (camRide && !cam.follow) {
    if (!rideOn(camRide.o)) camRide = null;
    else {
      const k = Math.exp(-dt * 5), [x, y] = ridePos(camRide.o);
      camRide.ox *= k; camRide.oy *= k;
      cam.x = x + camRide.ox; cam.y = y + camRide.oy;
      if (game.flying && (TOUCH || innerWidth < 700)) cam.y += innerHeight * 0.075 / cam.zoom;   // a phone: the ship sits a little high, below its panel and above the messages and buttons
      if (game.flying) { fitLanding(dt); return; }   // flying: the keys fly
      if (['w', 'a', 's', 'd', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown'].some(q => keys.has(q))) camRide = null;   // panning lets go
      else return;
    }
  }
  if (game.flying) return;                         // flying: WASD and the arrows steer the ship, never the view (drag to look around)
  const s = 600 / cam.zoom * dt;
  let dx = 0, dy = 0;
  if (keys.has('arrowleft') || keys.has('a')) dx -= s;
  if (keys.has('arrowright') || keys.has('d')) dx += s;
  if (keys.has('arrowup') || keys.has('w')) dy -= s;
  if (keys.has('arrowdown') || keys.has('s')) dy += s;
  if (dx || dy) nudgeScreen(dx, dy);
}

// ---------- camera follow (lock onto a body) ----------
// Locking onto a body puts the camera in that body's reference frame. For moons and rocky
// planets the camera moves AND turns with it, so the body holds perfectly still on screen (a
// tidally locked moon's planet then hangs in one spot in its sky). For the sun and the gas
// giants the camera just rides along, so you can watch things orbit around them.
function followBody(id, { zoom, quiet, keepView } = {}) {
  const e = LOCK[id], key = WORLD[id] && WORLD[id].sheet.key;
  cam.follow = id; cam.anim = null;                // (a glide still under way would go on changing the zoom)
  setCamRot(0);
  cam.a0 = e.frame === 'rotating' && !WORLD[id] ? e.pos()[2] : 0;   // the body's spin angle at the moment you lock on (a world with tiles: square to them)
  cam.zoom = clamp(zoom || (e.zoom ? e.zoom() : Math.min(cw, ch - 200) / (e.r() * 2.4)), CFG.zoomMin, CFG.zoomMax);
  cam.offX = 0; cam.offY = 30 / cam.zoom;              // nudge it up a little, clear of the bottom panels
  if (!keepView) { savedView = null; mapStage = 0; }
  applyFollow();
}
const followSun = () => followBody('sun');

// lock onto your world: back to the normal frame (the game is centred on your world), showing the whole disk
function lockWorld() {
  stopFollow();
  setCamRot(0);
  const z = fitZoom(); flyCam(DISK.cx, DISK.cy + 36 / z, z);
  savedView = null; mapStage = 1;
}
// select a country and fly the camera to fit it
function flyToCountry(c) {
  if (!c) return;
  game.active = c.id;
  const [x0, y0, x1, y1] = c.box;
  if (awayAt(x0, y0)) {                            // a colony on another world: lock the view onto that world, over the colony
    viewWorldAt((x0 + x1) / 2 + 0.5, (y0 + y1) / 2 + 0.5);
    return;
  }
  stopFollow(); camRide = null;                   // (and let go of a station or the map view, so the camera stays on the land)
  if (mapStage) { savedView = null; mapStage = 0; }
  const z = clamp(Math.min(cw / (x1 - x0 + 16), (ch - 230) / (y1 - y0 + 16)), 1.2, 24);
  flyCam((x0 + x1) / 2 + 0.5, (y0 + y1) / 2 + 0.5, z);
}
// (screen only) The HUD follows where you look: zoom in on another of your countries (the wheel: at the pointer; a pinch:
// between your fingers) and it becomes the one the HUD shows, with no click. Move the view somewhere the current one can't
// be seen at all, and the one of yours nearest the middle takes over. Looked at once, when the view has come to rest, so
// one you picked by a click or from the list stays picked until you move the view again.
const LOOK_ZOOM = LOD.near, LOOK_REST = 150;            // from this zoom in; ms the view must have been still
const look = { x: 0, y: 0, z: 0, on: null, t: 0, moved: false, z0: 0, at: null };   // z0: the zoom last time; at: where on the screen you zoomed
function stepLook() {
  const now = performance.now(), x = cam.follow ? cam.offX : cam.x, y = cam.follow ? cam.offY : cam.y;
  if (x !== look.x || y !== look.y || cam.zoom !== look.z || cam.follow !== look.on) {
    look.x = x; look.y = y; look.z = cam.zoom; look.on = cam.follow; look.t = now; look.moved = true;
    return;
  }
  if (!look.moved || now - look.t < LOOK_REST || cam.anim || zoomGoal || touchesDown.size || mouse.down >= 0) return;
  const at = cam.zoom > look.z0 * 1.03 ? look.at : null;   // (zoomed in by hand since last time: where)
  look.moved = false; look.z0 = cam.zoom; look.at = null;
  if (cam.zoom < LOOK_ZOOM || game.over || game.lobby || game.flying || game.aiming || dest || picking || camRide) return;
  const cur = activeCountry();
  if (!cur || myCountries().length < 2) return;
  const [top, bottom] = mapBand(), [fx, fy] = at || [cw / 2, (top + bottom) / 2], step = clamp(cam.zoom * 0.8, 8, 20), near = Math.min(cw, ch) * 0.3;
  let best = null, bd = Infinity, seen = false;
  for (let sy = top + step / 2; sy < bottom; sy += step) for (let sx = step / 2; sx < cw; sx += step) {
    const d = Math.hypot(sx - fx, sy - fy);
    if (d >= bd && seen) continue;
    let [wx, wy] = toWorld(sx, sy);
    if (!inb(Math.floor(wx), Math.floor(wy))) { const a = awaySpot(...toWorldRaw(sx, sy)); if (!a) continue; [wx, wy] = a; }   // (another world, the view not locked onto it)
    const i = idx(Math.floor(wx), Math.floor(wy)), C = owner[i] === ME + 1 ? countryAt(i) : null;
    if (!C) continue;
    if (C === cur) seen = true;
    if (d < bd) { bd = d; best = C; }
  }
  if (best && best !== cur && (at && bd < near || !seen)) game.active = best.id;
}
// (screen only) the little arrow beside your country's name: a list of all your countries, on Earth and on other worlds.
// Pick one to make it the one the HUD shows and fly there (onto its world, or back down to Earth)
let countryListOpen = false;
function toggleCountryList(force) {
  countryListOpen = force === undefined ? !countryListOpen : force;
  const box = $('country-list');
  $('country-pick').classList.toggle('on', countryListOpen);
  box.hidden = !countryListOpen;
  if (!countryListOpen) return;
  const C = activeCountry(), mine = myCountries();
  box.innerHTML = '<div class="cl-head">Your countries</div>' + mine.map(c => {
    const w = awayAt(c.box[0], c.box[1]);
    return `<button class="cl-item${c === C ? ' on' : ''}" data-id="${c.id}"><span class="cl-where" title="${w ? 'On ' + w.the : 'On Earth'}">${(w || HOME).icon}</span>`
      + `<span class="cl-name">${esc(c.full)}</span><span class="cl-ppl">${fmtNum(c.people)} people</span></button>`;
  }).join('');
  const r = document.querySelector('#topbar .res.country').getBoundingClientRect();
  box.style.top = Math.round(r.bottom + 6) + 'px';
  box.style.left = Math.round(Math.max(6, Math.min(r.left, innerWidth - box.offsetWidth - 6))) + 'px';
}
// glide the camera to a spot and zoom: eased in and out, longer for a bigger change of scale
function flyCam(x, y, z, dur) {
  zoomGoal = null;
  const zz = clamp(z, CFG.zoomMin, CFG.zoomMax);
  const d = Math.hypot(x - cam.x, y - cam.y), screens = d * Math.min(cam.zoom, zz) / Math.max(cw, ch);
  // far away: rise up mid-flight (zoom out until both ends fit), then come back down, instead of smearing the map past
  const hop = screens > 1.5 ? Math.log(Math.min(cam.zoom, zz) / clamp(Math.max(cw, ch) * 0.9 / d, CFG.zoomMin, CFG.zoomMax)) : 0;
  const span = Math.abs(Math.log(zz / cam.zoom)) + Math.min(screens, 3) + Math.max(0, hop);
  cam.anim = { x0: cam.x, y0: cam.y, z0: cam.zoom, x1: x, y1: y, z1: zz, t: 0, hop: Math.max(0, hop), dur: dur || clamp(0.45 + span * 0.12, 0.45, 1.3) };
}
function stepCamAnim(dt) {
  if (dest && dest.glide) destGlide(dt);
  destDrift();
  const a = cam.anim;
  if (!a) return;
  a.t = Math.min(1, a.t + dt / (a.dur || 0.7));
  const e = a.t * a.t * a.t * (a.t * (a.t * 6 - 15) + 10);   // ease in and out, with no jolt at either end
  cam.x = a.x0 + (a.x1 - a.x0) * e; cam.y = a.y0 + (a.y1 - a.y0) * e;
  cam.zoom = a.z0 * Math.pow(a.z1 / a.z0, e) * (a.hop ? Math.exp(-a.hop * Math.sin(Math.PI * e)) : 1);
  if (a.up) cam.y += a.up * e / cam.zoom;          // (this many pixels to the side of its spot: see destLook)
  if (a.t >= 1) cam.anim = null;
}
function stopFollow() {
  if (!cam.follow) return;
  cam.follow = null;
  setCamRot(0);
}
// move the view by a WORLD-space delta (e.g. zoom-toward-cursor).
// While locked on, offsets live in the moon's frame, so turn the delta into that frame first.
function nudgeCam(dx, dy) {
  if (cam.follow) {
    cam.offX += dx * cam.cos - dy * cam.sin;
    cam.offY += dx * cam.sin + dy * cam.cos;
  } else { cam.x += dx; cam.y += dy; clampCam(); }
}
// move the view by a SCREEN-direction delta (keys), in tiles
function nudgeScreen(dx, dy) {
  if (cam.follow) { cam.offX += dx; cam.offY += dy; }
  else { cam.x += dx; cam.y += dy; clampCam(); }
}
function applyFollow() {
  const e = cam.follow && LOCK[cam.follow];
  if (!e) return;
  const [mx, my, a] = e.pos();
  if (e.frame !== 'rotating') { setCamRot(0); cam.x = mx + cam.offX; cam.y = my + cam.offY; return; }
  const spin = a - cam.a0;
  setCamRot(-spin);
  // the offset is fixed to the moon's surface, so it turns with the moon
  const c = Math.cos(spin), s = Math.sin(spin);
  cam.x = mx + cam.offX * c - cam.offY * s;
  cam.y = my + cam.offX * s + cam.offY * c;
}
