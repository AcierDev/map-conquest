'use strict';
/*
 * Flying between worlds that are far apart. A rocket out in space is told where to go and flies there by itself; it waits in
 * orbit there for as long as you like; then you pick a spot on the ground and it goes down to it, and the landing is yours.
 * Nothing here needs fuel, so a rocket can always go on, come down or go home. Which worlds are far: farWorld in worlds.js.
 *
 * A rocket's `trip` is the way it is flying by itself: to another world, up to orbit, or down to a spot. Its `hold` is the
 * orbit it waits in. Where either has it at a time is worked out from game time alone, so every screen has it in one place.
 * It only changes through commands: { t: 'cruise', id, to } and { t: 'descend', id, x, y }.
 */
const theName = w => w === HOME ? 'Earth' : w.the;
const CR = () => CFG.rocket.cruise;
// seconds a rocket takes from one world to another: the longer of their `flight.cruise`, or a short hop between neighbours
const cruiseTime = (a, b) => nearby(a, b) ? CR().near : Math.max(a.flight.cruise || 0, b.flight.cruise || 0);
// the orbit it waits in, round world w: how far out, and how fast round (as fast as gravity makes it)
const holdR = w => w === HOME ? DISK.R + CFG.rocket.flight.atm + CR().above : w.r * CR().out;
const holdRate = w => Math.sqrt(pullOf(w) / holdR(w) ** 3);
// where in space that has it at time t. A hold is [the world's number, its angle at time 0]
function holdAt([num, a0], t) {
  const w = WORLD_N[num], M = placeAt(w, t), a = a0 + holdRate(w) * t, R = holdR(w);
  return [M.x + Math.cos(a) * R, M.y + Math.sin(a) * R];
}
function tripAt(T, t) {
  const p = clamp((t - T.t0) / T.dur, 0, 1), e = p * p * (3 - 2 * p), w = WORLD_N[T.to], u = t - T.t0;
  const [ax, ay] = T.from ? holdAt(T.from, t) : [T.x + T.vx * u, T.y + T.vy * u];
  const [bx, by] = T.spot ? gridToWorldAt(w, T.spot.ex, T.spot.ey, placeAt(w, t)) : holdAt([T.to, T.a1], t);
  return [lerp(ax, bx, e), lerp(ay, by, e)];
}
// set off: to orbit round world w, or (spot) down to one of its tiles
function startTrip(f, w, dur, spot = null) {
  const t0 = game.time, T = f.trip = { to: w.num, t0, dur, a1: 0, spot, from: f.hold || null, x: f.x, y: f.y, vx: f.vx, vy: f.vy };
  if (!spot) {                                     // it arrives on the side it comes from
    const t = t0 + dur, M = placeAt(w, t), [x, y] = T.from ? holdAt(T.from, t) : [T.x + T.vx * dur, T.y + T.vy * dur];
    T.a1 = Math.atan2(y - M.y, x - M.x) - holdRate(w) * t;
  }
  f.hold = null; f.over = 0; f.h = 0; f.vh = 0; f.engine = false; f.orbit = false; f.left = true; f.trail = [];
}
// the world a rocket waits in orbit round, or is on its way to by itself (null: neither)
const holdWorld = f => f && f.hold ? WORLD_N[f.hold[0]] : null;
const tripWorld = f => f && f.trip ? WORLD_N[f.trip.to] : null;
// where rocket f could be sent: every other world once it waits in an orbit, only the far ones before that (the near ones you fly to)
const destinations = f => f.ship ? [] : Object.values(WORLD).filter(w => holdWorld(f) ? w !== holdWorld(f) : farWorld(w));
// why it can't be sent to world w now (null: it can). `short`: in a few words, where the world is named beside it
function cruiseWhy(f, w, short) {
  if (f.ship) return 'Warships can\'t cruise to other planets';
  if (f.trip) return 'It is on its way already';
  if (f.landed || f.over) return 'Fly out to space first';
  if (!destinations(f).includes(w)) return holdWorld(f) === w ? `It is at ${theName(w)} already` : `${Cap(w.the)} is close enough to fly to yourself`;
  return worldLocked(w, f.player ?? 0, short);
}
function cruiseCmd(f, num) {
  const w = WORLD_N[num];
  if (!w) return;
  const why = cruiseWhy(f, w);
  if (why) return toast(why);
  const dur = cruiseTime(holdWorld(f) || HOME, w);
  startTrip(f, w, dur);
  flightView(f);
  toast(`${vName(f)} is on its way to ${theName(w)}: ${Math.round(dur)} s. It flies itself.`);
}
// why a rocket can't be sent down to spot (x, y) of world w (null: it can)
function noLanding(w, x, y) {
  const b = biome[idx(Math.floor(x), Math.floor(y))];
  return w === HOME && b === OCEAN ? 'That is the ocean: pick a spot on land' : b === LAVA ? 'That is lava: pick a spot on solid ground' : null;
}
// from its orbit down to tile (x, y): it glides in from `glide` tiles away and, left alone, comes down about there
function descendCmd(f, x, y) {
  const w = holdWorld(f);
  if (!w || !Number.isFinite(x) || !Number.isFinite(y)) return;
  let dx = x - w.gx, dy = y - w.gy, d = Math.hypot(dx, dy), far = w.r - 6;   // (off its edge: the nearest spot on it)
  if (d > far) { dx *= far / d; dy *= far / d; }
  x = w.gx + dx; y = w.gy + dy;
  const no = noLanding(w, x, y);
  if (no) return toast(no);
  const M = placeAt(w, game.time), rx = f.x - M.x, ry = f.y - M.y;
  let ux = rx * M.c + ry * M.s - dx, uy = -rx * M.s + ry * M.c - dy, L = Math.hypot(ux, uy) || 1;
  ux /= L; uy /= L;
  if (Math.hypot(dx + ux * CR().glide, dy + uy * CR().glide) > w.r - 4) { L = Math.hypot(dx, dy) || 1; ux = -dx / L; uy = -dy / L; }   // (near the edge: from the middle's side)
  startTrip(f, w, CR().down, { x, y, ex: x + ux * CR().glide, ey: y + uy * CR().glide });
}
// the end of the way down: it is over the ground, in your hands, as fast as makes it glide to the spot with its engine off
function startGlide(f, w, S) {
  const M = placeAt(w, game.time), L = Math.hypot(S.x - S.ex, S.y - S.ey) || 1, ux = (S.x - S.ex) / L, uy = (S.y - S.ey) / L, m = rocketMass(f);
  const at = v => {
    const s = { over: w.num, h: CFG.rocket.flight.entryH, vh: 0, landed: false, ship: false, m };
    if (w === HOME) Object.assign(s, { x: S.ex, y: S.ey, vx: ux * v, vy: uy * v });
    else { Object.assign(s, { gx: S.ex, gy: S.ey, gvx: ux * v, gvy: uy * v, vx: M.vx, vy: M.vy }); [s.x, s.y] = gridToWorldAt(w, s.gx, s.gy, M); }
    return s;
  };
  let lo = 0, hi = 90;
  for (let k = 0; k < 12; k++) {
    const v = (lo + hi) / 2, s = at(v);
    for (let j = 0; j < 1500 && s.over && flyStep(s, 0.1, game.time + j * 0.1, 0, 0, 0) !== 'touch'; j++);
    const gone = w === HOME ? Math.hypot(s.x - S.ex, s.y - S.ey) : Math.hypot(s.gx - S.ex, s.gy - S.ey);
    if (s.over && gone < L) lo = v; else hi = v;
  }
  Object.assign(f, at(lo), { ship: undefined });
  f.a = Math.atan2(uy, ux) + M.a; f.trail = [];
}
// one step of a rocket that is flying itself or waiting in orbit
function stepTrip(f, dt) {
  const t = game.time, T = f.trip;
  f.burning = false;
  if (T && t >= T.t0 + T.dur) {
    const w = WORLD_N[T.to];
    f.trip = null;
    if (T.spot) { startGlide(f, w, T.spot); return flightView(f, true); }
    f.hold = [T.to, T.a1]; f.trail = [];
    if (T.dur > CR().up) tell(f.player ?? 0, `${vName(f)} is in orbit round ${theName(w)}. It waits there until you take it down.`,
      { alert: true, cat: 'space', ...(game.flying === f ? {} : { go: () => canPilot(f) && takeRocket(f), goText: 'Drive ›' }) });
    flightView(f);
  }
  const at = f.trip ? q => tripAt(T, q) : q => holdAt(f.hold, q), [x, y] = at(t), [nx, ny] = at(t + dt);
  f.x = x; f.y = y; f.vx = (nx - x) / dt; f.vy = (ny - y) / dt;   // (its speed is to where it is next, so it is drawn gliding there)
  f.t += dt;
  let nose;
  if (f.trip) {                                    // nose first, burning; before it arrives it turns round and burns to slow down
    const p = (t - T.t0) / T.dur, w = WORLD_N[T.to], [bx, by] = T.spot ? gridToWorldAt(w, T.spot.x, T.spot.y, placeAt(w, t)) : holdAt([T.to, T.a1], t);
    const back = T.dur > CR().up && p > 0.85;
    nose = Math.atan2(by - y, bx - x) + (back ? Math.PI : 0);
    f.burning = !T.spot && (back ? p > 0.88 : p < 0.15);
    const last = f.trail[f.trail.length - 1];
    if (T.dur > CR().up && (!last || Math.hypot(x - last[0], y - last[1]) > 150)) f.trail.push([x, y]);
  } else nose = f.hold[1] + holdRate(WORLD_N[f.hold[0]]) * t + Math.PI / 2;
  const turn = Math.atan2(Math.sin(nose - f.a), Math.cos(nose - f.a)), most = CFG.rocket.flight.turn * dt;
  f.a += clamp(turn, -most, most);
}

// ---------- this screen only: the view, the spot to go down to, the panel ----------
// The view for the rocket you fly, whenever what it is doing changes. Waiting in orbit, the view is locked onto that world, so
// you can look round it and pick a spot; over a far world's ground it is locked onto it too, and moves along with the rocket.
function flightView(f, down) {
  if (game.flying !== f || (f.player ?? 0) !== ME) return;
  const w = holdWorld(f) || (f.trip && f.trip.spot ? tripWorld(f) : awayOver(f)), fit = w && Math.min(cw, ch - 200) / (w.r * 2.7);
  camRide = null; cam.anim = null;
  if (down) cam.zoom = Math.max(cam.zoom, TOUCH ? 2 : 3);
  if (holdWorld(f) === HOME) { stopFollow(); return flyCam(DISK.cx, DISK.cy, fitZoom() * 0.78); }
  if (w && w !== HOME && (f.hold || farWorld(w))) {
    if (cam.follow !== w.key || f.hold) { followBody(w.key, { quiet: true, zoom: f.hold ? fit : Math.max(cam.zoom, 1.5) }); cam.offX = 0; cam.offY = TOUCH ? -45 / cam.zoom : 0; }   // (a phone: clear of the panel above)
    return applyFollow();
  }
  if (cam.follow) stopFollow();
  if (f.trip && !f.trip.spot) cam.zoom = Math.min(cam.zoom, 1);
}
// over a far world the view moves along with the rocket, in that world's own frame (its ground turns and rushes through space).
// true: done. (Let go of the lock, it rides along as anywhere else.)
function rideOver(f, dt) {
  const w = f && awayOver(f);
  if (!w || !farWorld(w) || cam.follow !== w.key) return false;
  const k = Math.min(1, dt * 6), [x, y] = spaceToWorld(w, ...shownFlight(f));
  cam.offX += (x - w.gx - cam.offX) * k; cam.offY += (y - w.gy - cam.offY) * k;
  fitLanding(dt);
  return true;
}
// The spot the rocket you fly will go down to: the one you picked, or to begin with your own land there, else free ground by
// an ice deposit (or helium-3, where there is no ice) with iron and stone near it
let downAt = null;
function downSpot(f) {
  const w = holdWorld(f);
  if (!downAt || downAt.n !== f.n || downAt.w !== w) { const [x, y] = firstSpot(f, w); downAt = { n: f.n, w, x, y }; }
  return downAt;
}
function firstSpot(f, w) {
  const mine = myCountries().filter(c => c.tiles && countryWorld(c) === w).sort((a, b) => b.tiles - a.tiles)[0];
  if (mine) {
    const from = w === HOME && f.pad != null && isMine(f.pad) ? f.pad : (game.buildings.find(b => b.type === 'pad' && countryOf[b.i] === mine.id) || game.buildings.find(b => countryOf[b.i] === mine.id && owner[b.i] === ME + 1) || { i: idx(Math.floor(mine.lx), Math.floor(mine.ly)) }).i;
    return tileCenter(from);
  }
  if (w === HOME) return [spawn.x + 0.5, spawn.y + 0.5];
  const there = { [makesFuel(w) ? 'ice' : 'helium']: [], iron: [], stone: [] };
  for (let k = w.dep0; k < w.dep1; k++) { const d = deposits[k]; if (there[d.type] && d.tiles.length > 5 && !rivalAt(d.tiles[0], ME)) there[d.type].push(d); }
  const nearest = (d, list) => list.reduce((b, o) => { const e = Math.hypot(o.cx - d.cx, o.cy - d.cy); return e < b[0] ? [e, o] : b; }, [Infinity, null]);
  let best = null, bd = Infinity;
  for (const d of there.ice || there.helium) {
    const [a, o] = nearest(d, there.iron), [b] = nearest(d, there.stone), score = Math.max(a, b) + Math.abs(d.cy - w.gy) * 0.1;
    if (score < bd) { bd = score; best = [d, o]; }
  }
  if (!best) { const i = w.tiles[w.tiles.length >> 1]; return tileCenter(i); }
  const [d, o] = best, L = Math.hypot(o.cx - d.cx, o.cy - d.cy) || 1;
  for (let k = 3; k < L; k++) {                    // from it toward the iron, the first free ground
    const x = Math.floor(d.cx + (o.cx - d.cx) * k / L), y = Math.floor(d.cy + (o.cy - d.cy) * k / L), i = idx(x, y);
    if (isLand(i) && depositOf[i] < 0 && !rivalAt(i, ME)) return [x + 0.5, y + 0.5];
  }
  return tileCenter(d.tiles[0]);
}
// a click or tap while the rocket you fly waits in orbit: on that world's ground, it picks the spot to go down to
function pickDown(x, y) {
  const f = game.flying, w = holdWorld(f);
  if (!w) return false;
  const A = aimAt(x, y);
  if (!A || A.sp || (A.w || HOME) !== w) return false;
  const no = noLanding(w, A.x, A.y);
  if (no) { toast(no); return true; }
  downAt = { n: f.n, w, x: A.x + 0.5, y: A.y + 0.5 };
  return true;
}
const downCmd = f => { const S = downSpot(f); return { t: 'descend', id: f.n, x: S.x, y: S.y }; };
// the way ahead of one that flies itself, its orbit, and the mark where it will go down
function drawTrip(f, z) {
  const mine = game.flying === f, dots = (pts, size) => { ctx.fillStyle = mine ? 'rgba(200,230,255,0.85)' : 'rgba(200,230,255,0.35)'; for (const [x, y] of pts) { const [sx, sy] = toScreenRaw(x, y); ctx.fillRect(sx - size / 2, sy - size / 2, size, size); } };
  const T = f.trip, w = holdWorld(f) || tripWorld(f);
  const label = (txt, sub, x, y) => {
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(4,6,12,0.85)';
    ctx.font = "600 12px 'Segoe UI', Arial, sans-serif"; ctx.strokeText(txt, x, y); ctx.fillStyle = '#7be08a'; ctx.fillText(txt, x, y);
    if (sub) { ctx.font = "600 10px 'Segoe UI', Arial, sans-serif"; ctx.strokeText(sub, x, y + 13); ctx.fillStyle = '#cfd6e0'; ctx.fillText(sub, x, y + 13); }
  };
  const cross = (x, y) => {
    const [sx, sy] = toScreenRaw(...worldToSpace(w, x, y)), q = 8;
    ctx.lineCap = 'round';
    for (const [col, lw] of [['rgba(4,6,12,0.8)', 5], ['#7be08a', 2.5]]) { ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(sx - q, sy - q); ctx.lineTo(sx + q, sy + q); ctx.moveTo(sx + q, sy - q); ctx.lineTo(sx - q, sy + q); ctx.stroke(); }
    ctx.lineCap = 'butt';
    return [sx, sy];
  };
  if (T) {
    const t1 = T.t0 + T.dur;
    if (T.dur > CR().up) dots(Array.from({ length: 60 }, (_, k) => tripAt(T, game.time + (t1 - game.time) * (k + 1) / 60)), 2);
    if (T.spot && mine) cross(T.spot.x, T.spot.y);
    return;
  }
  if (!mine) return;
  const M = frameOf(w), [cx, cy] = toScreenRaw(M.x, M.y);
  ctx.setLineDash([3, 7]); ctx.strokeStyle = 'rgba(200,230,255,0.4)'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.arc(cx, cy, holdR(w) * z, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
  const S = downSpot(f), [sx, sy] = cross(S.x, S.y), i = idx(Math.floor(S.x), Math.floor(S.y)), r = rivalAt(i, ME);
  label('Lands here', r ? 'somebody else\'s land' : w === HOME ? '' : groundName(i), sx, sy + 20);
}
// its part of the flight panel: what it is doing, where you can send it, and how to go down
function tripNote(f, btn) {
  const box = (txt, col = '#7be08a', bg = 'rgba(123,224,138,0.14)') => `<div style="margin-top:5px;padding:5px 7px;border-radius:6px;background:${bg};color:${col}">${txt}</div>`;
  const T = f.trip, w = holdWorld(f);
  if (f.ship || f.landed) return '';
  if (T) {
    const p = clamp((game.time - T.t0) / T.dur, 0, 1), left = Math.max(0, Math.ceil(T.t0 + T.dur - game.time));
    return box(`${T.spot ? 'Going down: the landing is yours' : `Flying itself: there in <b>${left} s</b>`}<div style="height:5px;background:rgba(255,255,255,0.14);border-radius:3px;margin-top:4px"><div style="height:100%;width:${Math.round(p * 100)}%;background:#7be08a;border-radius:3px"></div></div>`, '#cfe6ff', 'rgba(120,170,255,0.14)');
  }
  const list = f.over ? [] : destinations(f);
  if (f.over) return f.over === FLY_HOME && !f.left && landedOn('moon', ME) ? '<div style="margin-top:4px;opacity:0.7">Once it is out in space you can send it to another planet</div>' : '';
  // the worlds it can go to, as buttons; the rest on a line for each reason, so seven worlds fit on a phone
  const open = [], shut = new Map(), plain = d => d === HOME ? 'Earth' : d.name;
  for (const d of list) { const why = cruiseWhy(f, d, true); if (why) shut.set(why, [...(shut.get(why) || []), d]); else open.push(d); }
  const names = l => l.map(plain).join(', ').replace(/, ([^,]*)$/, ' and $1'), small = txt => `<div style="flex:1 1 100%;font-size:11px;opacity:0.85">${txt}</div>`;
  const dry = open.filter(d => !makesFuel(d)), dim = open.filter(d => d !== HOME && d.power.sun < 0.2);
  const go = open.map(d => `<div style="display:flex;flex:1 1 ${TOUCH ? '40%' : '100%'}">${btn('go:' + d.num, `${d.icon} ${plain(d)} <span style="opacity:0.7;font-weight:600">· ${Math.round(cruiseTime(w || HOME, d))} s</span>`)}</div>`).join('')
    + (dry.length ? small(`❄️ No ice on ${names(dry)}, so no rocket fuel. ${f.fuel < CR().leave ? '<b style="color:#ffb0a0">This rocket has too little left to take off from there again</b>' : 'Keep some to take off again'}`) : '')
    + (dim.length ? small(`🌑 Hardly any sun on ${names(dim)}: a colony there needs a nuclear plant, and uranium sent to it`) : '')
    + [...shut].map(([why, l]) => `<div style="flex:1 1 100%;padding:5px 8px;border-radius:7px;border:1px dashed rgba(255,255,255,0.18);font-size:12px;opacity:0.7">🔒 <b>${names(l)}</b>: ${why}</div>`).join('');
  const goTo = go && `<div style="margin-top:7px;opacity:0.75;font-size:11px;letter-spacing:0.05em">SEND IT TO</div><div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:4px">${go}</div>`;
  if (!w) return goTo;
  return box(`${say('Click', 'Tap')} the ground to pick where to land${TOUCH ? ', then Go down' : ''}`) + (TOUCH ? '' : `<div style="display:flex;margin-top:5px">${btn('down', 'Go down (Space)', true)}</div>`)
    + (w === HOME && f.fuel < CR().brake ? box('Too little fuel to brake: it would crash on landing here', '#ffb0a0', 'rgba(255,110,90,0.16)') : '')
    + (!makesFuel(w) && f.fuel < CR().leave ? box(`Too little fuel to take off again, and none is made on ${w.the}: once down, it stays`, '#ffb0a0', 'rgba(255,110,90,0.16)') : '') + goTo;
}
