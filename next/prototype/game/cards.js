'use strict';
// ---------- pointing and picking: a ring glides to whatever you point at; clicking one of yours opens its card ----------
// Anything can be picked: a building, a truck or boat you drove out, a train or cargo ship on its route, a bridge.
const kindOf = o => !o ? null : o.rival ? 'rival' : o.orbital ? 'orbital' : o.type ? 'building' : o.throttle !== undefined ? 'flight' : o.trail && o.kit ? 'exp' : o.path && o.dir !== undefined ? 'link' : o.tiles && o.s !== undefined ? 'bridge' : null;
const expSize = () => clamp(cam.zoom * 2.6, 26, 60);
// what's at a screen point: a vehicle first (they move over everything), then the building on the tile (zoomed in,
// or a station/port/pad icon from far out), then a bridge under the pointer, else the nearest settlement within reach
function pickAt(x, y) {
  const z = cam.zoom, [wx, wy] = toWorld(x, y), tx = Math.floor(wx), ty = Math.floor(wy);
  const near = (p, r, f = toScreen) => { const [sx, sy] = f(p[0], p[1]); return Math.hypot(sx - x, sy - y) < r; };
  for (const st of game.orbitals) if (near(shownOrbit(st), stationSize(st, z) * 0.6, toScreenRaw)) return st;
  for (const f of game.flights) if (!f.done && near(shownFlight(f), Math.max(rocketSize(z) * 0.6, (f.player ?? 0) === ME ? 24 : 0), toScreenRaw)) return f;
  for (const e of game.expeditions) if (!e.auto && !e.done && near(shownPos(e), expSize() * 0.55)) return e;
  if (z >= 1) for (const L of game.links) if (near(vehiclePos(L), Math.max(10, z * 1.1))) return L;
  // a station: its hall as drawn (beside the track), not the track tile it stands on
  const halls = z >= CFG.detailZoom && !!RAS.stationHouse;
  if (halls) for (const b of game.buildings) if (b.type === 'station' && onStationHall(b, z, x, y)) return b;
  if (inb(tx, ty)) {
    const t = idx(tx, ty);
    if (building[t] && building[t] !== BLD_CODE.settlement && !(halls && building[t] === BLD_CODE.station)) {
      const b = buildingAt(t);
      if (b && (z >= CFG.cityZoom || b.type === 'station' || b.type === 'port' || b.type === 'pad')) return b;
    }
  }
  // on a touch screen a fingertip covers more than a tile: a station, port or pad near the tap counts
  if (TOUCH) {
    let hit = null, hd = Math.max(26, z * 0.9);
    for (const b of game.buildings) {
      if (b.type !== 'station' && b.type !== 'port' && b.type !== 'pad') continue;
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
  let best = null, bd = Math.max(18, z * 1.6);
  for (const b of game.buildings) {
    if (b.type !== 'settlement') continue;
    const [sx, sy] = toScreen(...tileCenter(b.i)), d = Math.hypot(sx - x, sy - y);
    if (d < bd) { bd = d; best = b; }
  }
  return best;
}
const buildingNear = (x, y) => { const o = pickAt(x, y); return kindOf(o) === 'building' ? o : null; };
// what the mouse is pointing at right now (nothing while you build, aim, paste, drag or drive)
const pointedAt = () => !mouse.in || mouse.dragged || mouse.down >= 0 || game.tool || game.aiming || blueprint || game.driving
  || pointingAtBody() ? null : pickAt(mouse.x, mouse.y);
// far out (your world is one small disk) or over a moon or planet, the pointer is about that body: nothing on the
// ground lights up as well, so only one ring and one label show at a time
const pointingAtBody = () => cam.zoom < WORLD_LOCK_ZOOM || !!bodyUnder(...toWorld(mouse.x, mouse.y));
// is it still there (and still yours)?
function stillThere(o) {
  switch (kindOf(o)) {
    case 'building': return building[o.i] && buildingAt(o.i) === o && owner[o.i];
    case 'exp': return game.expeditions.includes(o) && !o.done;
    case 'flight': return game.flights.includes(o) && !o.done;
    case 'orbital': return game.orbitals.includes(o);
    case 'link': return game.links.includes(o);
    case 'bridge': return game.bridges.includes(o);
    case 'rival': return sideAlive(o.rival);
  }
  return false;
}
const mineOf = o => {                              // routes and bridges are anyone's to look at; buildings and vehicles only yours
  const k = kindOf(o);
  return k === 'building' ? asPlayer(ME, () => isMine(o.i)) : k === 'exp' || k === 'flight' ? (o.player ?? 0) === ME : true;
};
let inspected = null;                              // whatever's card is open
const ringFx = { hover: { x: 0, y: 0, r: 0, a: 0, b: null }, sel: { x: 0, y: 0, r: 0, a: 0, b: null }, t: performance.now() };
// where something's ring sits (world) and how big it is (pixels)
function ringGeom(o, z) {
  switch (kindOf(o)) {
    case 'rival': {                                // a rival: a ring on its biggest country's middle
      const s = o.rival, big = s[0] === 'n' ? game.nations[+s.slice(1)] : myCountries(+s.slice(1)).reduce((a, c) => (!a || c.tiles > a.tiles ? c : a), null);
      return big ? [big.lx, big.ly, clamp(Math.sqrt(big.tiles) * z * 0.5, 24, 120)] : [0, 0, 0];
    }
    case 'exp': { const [x, y] = shownPos(o); return [x, y, expSize() * 0.68]; }
    case 'flight': { const [x, y] = shownFlight(o); return [x, y, clamp(z * 2.4, 18, 64) * 0.8]; }
    case 'orbital': { const [x, y] = shownOrbit(o); return [x, y, stationSize(o, z) * 0.72]; }
    case 'link': { const [x, y] = vehiclePos(o); return [x, y, o.kind === 'sea' ? Math.max(14, z * 1.1) : Math.max(12, z * 1.3)]; }
    case 'bridge': {
      const [ax, ay] = tileCenter(o.s), [bx, by] = tileCenter(o.b);
      return [(ax + bx) / 2, (ay + by) / 2, Math.max(14, Math.hypot(bx - ax, by - ay) * z * 0.5 + z * 0.6)];
    }
  }
  const [cx, cy] = tileCenter(o.i);
  if (o.type === 'nuclear' && z >= CFG.detailZoom) { const G = nukeGeom(o, z); return [...toWorld(G.bx, G.by - 24 * G.p), 52 * G.p]; }
  if (o.type === 'fusion' && z >= CFG.detailZoom) { const G = fusionGeom(o, z); return [...toWorld(G.bx, G.by - 40 * G.p), 46 * G.p]; }
  if (o.type === 'station' && z >= CFG.detailZoom && RAS.stationHouse) { const G = stationGeom(o, z, popScale(o)); return [...toWorld(G.hx, G.hy - G.u * 0.2), Math.max(0.8 * z, 12)]; }
  if (o.type !== 'settlement') return [cx, cy, Math.max(0.8 * z, 12)];
  const lvl = settlementLevel(o);
  return [cx, cy - 0.15, z >= CFG.cityZoom ? Math.max((1.3 + lvl * 0.22) * z, 16) : 15 + lvl * 3];
}
// ease a ring toward its target: it slides from one thing to the next, follows a moving one, and fades in and out
function stepRing(R, o, dt, z) {
  const k = 1 - Math.exp(-dt * 18);
  if (o) {
    const [x, y, r] = ringGeom(o, z), [ax, ay] = toScreen(R.x, R.y), [bx, by] = toScreen(x, y);
    const fresh = !R.b || R.a < 0.05, moving = ['exp', 'link', 'flight', 'orbital'].includes(kindOf(o));
    if (fresh || Math.hypot(ax - bx, ay - by) > 260) { R.x = x; R.y = y; if (fresh) R.r = r * 0.7; }   // far away: just appear there
    else if (moving && R.b === o) { R.x = x; R.y = y; }   // stay on a moving vehicle
    else { R.x += (x - R.x) * k; R.y += (y - R.y) * k; }
    R.r += (r - R.r) * k; R.a += (1 - R.a) * k; R.b = o;
  } else { R.a -= R.a * k; R.r *= 1 + 0.4 * dt; if (R.a < 0.01) { R.a = 0; R.b = null; } }
}
// the gliding ring, drawn in the one dashed-circle look (dashRing): picked things a little bolder, with marching dashes
function drawRing(R, col, spin, sel) {
  if (R.a < 0.01) return;
  const [sx, sy] = toScreen(R.x, R.y);
  dashRing(sx, sy, R.r, `rgb(${col[0]},${col[1]},${col[2]})`, { alpha: R.a * (sel ? 1 : 0.9), width: sel ? 2.4 : 2, march: spin * 8 });
}
function drawRings(z) {
  const now = performance.now(), dt = Math.min(0.1, (now - ringFx.t) / 1000);
  ringFx.t = now;
  if (inspected && !stillThere(inspected)) inspect(null);
  const hb = pointedAt();
  stepRing(ringFx.sel, inspected && inspected !== game.driving ? inspected : null, dt, z);   // (what you drive wears no ring)
  stepRing(ringFx.hover, hb && hb !== inspected && hb !== game.flying && hb !== game.driving ? hb : null, dt, z);
  drawRing(ringFx.sel, [242, 193, 78], 0.7, true);
  const foe = ringFx.hover.b && !mineOf(ringFx.hover.b);
  drawRing(ringFx.hover, foe ? [255, 122, 107] : [242, 193, 78], 0, false);
}
// open (or close, with null) a card
function inspect(o) {
  inspected = kindOf(o) === 'flight' ? null : o;   // a rocket has its own readout while you fly it
  updateInspect();
  if (inspected && innerWidth <= 760) keepAboveCard(inspected);
}
// phones: the card covers the bottom of the screen; if what you tapped is under it, slide the map up so it shows above the card
function keepAboveCard(o) {
  const p = Number.isInteger(o.i) ? [o.i % W + 0.5, ((o.i / W) | 0) + 0.5] : Number.isFinite(o.x) && Number.isFinite(o.y) ? [o.x, o.y] : null;
  if (!p) return;
  const top = $('inspect').getBoundingClientRect().top, sy = toScreen(p[0], p[1])[1];
  if (sy < top - 30) return;
  const want = ($('topbar').offsetHeight + top) / 2;   // halfway between the top bar and the card
  flyCam(cam.x, cam.y + (sy - want) / cam.zoom, cam.zoom, 0.35);
}
const resWord = r => (r === 'helium' ? 'helium-3' : r);   // a resource as players read it
const secs = s => s >= 60 ? `${Math.floor(s / 60)}m ${Math.round(s % 60)}s` : `${Math.ceil(s)}s`;
const listRes = (o, keys = ['wood', 'stone', 'iron', 'people']) => keys.filter(r => (o[r] || 0) >= 1).map(r => `${Math.floor(o[r])} ${r}`).join(' · ');
// The card: everything there is to know about the thing you clicked, refreshed ten times a second.
// Each builder fills `rows` and returns [title, icon, subtitle].
function updateInspect() {
  const el = $('inspect');
  if (!el) return;
  const o = inspected;
  // (a building whose land was just lost, say to a nuke, has no country to show: close its card)
  if (!o || !stillThere(o) || (kindOf(o) === 'building' && !o.rival && !countryAt(o.i))) { inspected = null; el.classList.remove('open'); return; }
  const rows = [];
  const row = (k, v, cls = '') => rows.push(`<div class="ir"><span>${k}</span><b class="${cls}">${v}</b></div>`);
  const bar = (f, cls = '') => rows.push(`<div class="ibar ${cls}"><i style="width:${(clamp(f, 0, 1) * 100).toFixed(1)}%"></i></div>`);
  const note = (s, cls = 'd') => rows.push(`<div class="in ${cls}">${s}</div>`);
  const sep = () => rows.push('<div class="isep"></div>');
  const button = (label, act, ok = true, n = '') => rows.push(`<button class="ibtn" data-act="${act}" data-n="${n}"${ok ? '' : ' disabled'}>${label}</button>`);
  const hero = (k, v, cls = '', side = '') => rows.push(`<div class="ihero"><span>${k}</span><b class="${cls}">${v}</b>${side ? `<em>${side}</em>` : ''}</div>`);
  const warn = s => rows.push(`<div class="iwarn">${s}</div>`);
  const raw = h => rows.push(h);
  const ui = { row, bar, note, sep, button, hero, warn, raw };
  const kind = kindOf(o);
  const [title, icon, sub] = kind === 'rival' ? cardRival(o, ui) : kind === 'orbital' ? cardStation(o, ui) : kind === 'exp' ? cardExpedition(o, ui) : kind === 'link' ? cardLink(o, ui) : kind === 'bridge' ? cardBridge(o, ui) : cardBuilding(o, ui);
  const key = `${kind}:${o.i ?? ''}:${icon}`;
  if (el.dataset.key !== key) {                    // something new (or a settlement that levelled up): redo the icon
    el.dataset.key = key;
    el.querySelector('.iicon').innerHTML = SVG[icon] || '';
    el.classList.remove('more');                   // (phones: a new card starts short)
  }
  el.querySelector('.it').textContent = title;
  el.querySelector('.isub').textContent = sub;
  // phones: the short card (numbers in a line, one main button); the full card below opens with (i)
  const cc = innerWidth <= 760 ? compactCard(o) : null;
  if (el.classList.contains('compact') !== !!cc) el.classList.toggle('compact', !!cc);
  if (cc) {
    const ist = el.querySelector('.istats'), iac = el.querySelector('.iact');
    if (ist.dataset.html !== cc.stats) { ist.innerHTML = cc.stats; ist.dataset.html = cc.stats; }
    if (iac.dataset.html !== cc.btn) { iac.innerHTML = cc.btn; iac.dataset.html = cc.btn; }
    const inf = el.querySelector('.iinfo'), on = el.classList.contains('more');
    if (inf.classList.contains('on') !== on) inf.classList.toggle('on', on);
  }
  const body = rows.join(''), ib = el.querySelector('.ibody');
  if (ib.dataset.html !== body) {                 // only touch the page when something changed
    ib.innerHTML = body; ib.dataset.html = body;
    const mb = el.querySelector('.imore'), extra = !!ib.querySelector('.ichips, .upg-h, .upg-gain, .in');
    if (mb.hidden !== !extra) mb.hidden = !extra;
  }
  const ml = el.classList.contains('more') ? 'Less' : 'Details';
  if (el.querySelector('.imore').textContent !== ml) el.querySelector('.imore').textContent = ml;
  el.classList.add('open');
}
// a rival's card: a nation or another player, with Offer truce or Break truce
const RIVALS = {};
const rivalObj = s => RIVALS[s] || (RIVALS[s] = { rival: s });
SVG.truce = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-15 -15 30 30" width="64" height="64"><path d="M0 -11 L9 -7.5 V0 Q8.5 7.5 0 12 Q-8.5 7.5 -9 0 V-7.5 Z" fill="#3fae5a" stroke="#1d5a2c" stroke-width="1.8" stroke-linejoin="round"/><path d="M-4 0.5 L-1 3.8 L4.5 -3" fill="none" stroke="#eafbe9" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
SVG.trucebroken = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-15 -15 30 30" width="64" height="64"><defs><clipPath id="tbL"><path d="M-14 -14 H0.5 L-1.5 -6 L1.5 -1 L-1 4 L1 14 H-14 Z"/></clipPath><clipPath id="tbR"><path d="M14 -14 H0.5 L-1.5 -6 L1.5 -1 L-1 4 L1 14 H14 Z"/></clipPath></defs><g transform="translate(-2 0.5) rotate(-8)"><path clip-path="url(#tbL)" d="M0 -11 L9 -7.5 V0 Q8.5 7.5 0 12 Q-8.5 7.5 -9 0 V-7.5 Z" fill="#d9453a" stroke="#6e1a14" stroke-width="1.8" stroke-linejoin="round"/></g><g transform="translate(2 -0.5) rotate(8)"><path clip-path="url(#tbR)" d="M0 -11 L9 -7.5 V0 Q8.5 7.5 0 12 Q-8.5 7.5 -9 0 V-7.5 Z" fill="#d9453a" stroke="#6e1a14" stroke-width="1.8" stroke-linejoin="round"/></g></svg>`;
function cardRival(o, { row, note, button, warn, hero }) {
  const s = o.rival, me = 'p' + ME, nat = s[0] === 'n', n = nat ? game.nations[+s.slice(1)] : null;
  const name = nat ? n.full : playerName(+s.slice(1)), at = inTruce(me, s);
  const ys = strengthOf(me), ts = strengthOf(s);
  const broke = !at && game.truceBroken[tkey(me, s)];
  const war = !nat && !at && !!game.pwar[tkey(me, s)];
  hero('Status', at ? 'Truce' : broke ? 'Truce broken' : nat ? (n.hostile ? 'At war' : 'At peace') : war ? 'At war' : 'Rival', at ? 'g' : broke || war || (nat && n.hostile) ? 'r' : '');
  if (broke) row('Broken by', broke === me ? 'you' : Cap(sideName(broke)), 'r');
  if (nat) row('People', fmtNum(n.people)); else row('People', fmtNum(myCountries(+s.slice(1)).reduce((a, c) => a + c.people, 0)));
  row('Strength', `you ${fmtNum(ys)} · them ${fmtNum(ts)}`, ys >= ts ? 'g' : 'r');
  if (at) {
    note('Neither of you can attack the other while the truce holds.');
    button('Break truce', 'untruce');
  } else {
    const ask = game.offers.find(q => q.from === ME && 'p' + q.to === s), wait = (game.truceCool[me + '>' + s] || 0) - game.time;
    if (ask) warn(`Waiting for ${name} to answer: ${Math.ceil(ask.until - game.time)} s`);
    button(ask ? 'Truce offered' : wait > 0 ? `Offer truce (wait ${Math.ceil(wait)} s)` : 'Offer truce', 'truce', !ask && wait <= 0);
    if (!nat && !war) button('Declare war', 'war');
    else if (war) note('At war: your mortars fire at their weapons and cities in range, and theirs at yours.');
    note(nat ? 'A nation almost always accepts. It refuses only if it is far stronger than you (3 times), or for 1 minute after you attack it.' : `${name} gets ${CFG.truce.answerSec} seconds to say yes or no.`);
  }
  return [Cap(name), at ? 'truce' : broke ? 'trucebroken' : 'truce', nat ? 'Nation' : 'Player'];
}
// a truce offer from another player: Yes / No, on the screen it was made to
function truceAskUI() {
  const o = game.offers.find(q => q.to === ME);
  let el = $('truce-ask');
  if (!o) { if (el) el.remove(); return; }
  if (!el) {
    el = document.createElement('div'); el.id = 'truce-ask'; el.className = 'panel';
    el.innerHTML = '<div class="ta-t"></div><div class="ta-bar"><i></i></div><div class="ta-b"><button class="ibtn ta-yes">Yes, truce</button><button class="ibtn ta-no">No</button></div>';
    document.body.appendChild(el);
    const answer = yes => e => { e.preventDefault(); const q = game.offers.find(x => x.to === ME); if (q) act({ t: 'truceAns', from: q.from, yes }); el.remove(); };
    el.querySelector('.ta-yes').addEventListener('pointerdown', answer(true));
    el.querySelector('.ta-no').addEventListener('pointerdown', answer(false));
  }
  const left = Math.max(0, o.until - game.time), t = `${playerName(o.from)} offers you a truce. Accept? (${Math.ceil(left)} s)`;
  const tt = el.querySelector('.ta-t');
  if (tt.textContent !== t) tt.textContent = t;
  el.querySelector('.ta-bar i').style.width = (left / CFG.truce.answerSec * 100).toFixed(1) + '%';
}
// reloading weapons: ready, or how long until they are, with a bar
function reloadRows(b, { row, bar }) {
  const left = (b.ready || 0) - game.time;
  if (left > 0.05 && b.rd) { row('Status', `Reloading · ${left.toFixed(1)}s`, 'r'); bar(1 - left / b.rd, 'gold'); }
  else row('Status', 'Loaded', 'g');
}
// A city's Upgrade panel: this level → the next, what it adds, the cost as chips (green: you have it, red: short)
// and the button. Short of something, the button still works: it asks your other countries to ship it.
function upgradePanel(b, c) {
  const lvl = cityLevel(b), step = upgradeStep(lvl, b.i), S = CFG.settlement;
  const ic = l => SVG[settleSprite(b, l - 1)] || '';
  if (!step) return `<div class="upg max"><div class="upg-lv">${ic(lvl)}<span>${levelName(lvl, b.i)}</span></div><div class="upg-maxt">As big as a city gets</div></div>`;
  const A = levelDef(lvl), B = levelDef(lvl + 1), miss = missingFor(step.cost, c);
  const chips = Object.entries(step.cost).filter(([, n]) => n > 0).map(([r, n]) => {
    const have = Math.floor(c.res[r] || 0);
    return `<span class="uc ${have >= n ? 'ok' : 'no'}">${SVG[RES_ICON[r]] || ''}<b>${fmtNum(Math.min(have, n))}</b><i>/ ${fmtNum(n)}</i></span>`;
  }).join('');
  const gains = [`+${fmtNum(step.add)} homes`, `Zone ${A.zone} → ${B.zone} tiles`, `${+(B.store / A.store).toFixed(1)}× storage`];
  if (step.pow) gains.push(`Needs ${fmtNum(step.pow / S.perMW)} MW`);
  const label = miss ? `Need ${fmtNum(Math.ceil(step.cost[miss] - (c.res[miss] || 0)))} more ${miss} · ask your empire` : `Upgrade to ${levelName(lvl + 1, b.i)}`;
  return `<div class="upg${miss ? '' : ' ready'}">
    <div class="upg-h"><div class="upg-lv">${ic(lvl)}<span>${levelName(lvl, b.i)}</span></div><div class="upg-ar">➜</div><div class="upg-lv to">${ic(lvl + 1)}<span>${levelName(lvl + 1, b.i)}</span></div></div>
    <div class="upg-gain">${gains.map(g => `<span>${g}</span>`).join('')}</div>
    <div class="upg-cost">${chips}</div>
    <button class="upg-go" data-act="upgrade">${label}</button>
  </div>`;
}
// a vehicle's picture for the HUD: one frame of its angle skin (turned a little toward you), else its old sprite
const angIcons = {};
function angIcon(name) {
  const A = ANG[name];
  if (!A) return SVG[name] || '';
  if (!angIcons[name]) {
    const c = document.createElement('canvas'), k = Math.round(A.frames / 12) % A.frames;   // facing 30 degrees down-right
    c.width = c.height = A.n;
    c.getContext('2d').drawImage(A.img, k * A.n, 0, A.n, A.n, 0, 0, A.n, A.n);
    angIcons[name] = `<img src="${c.toDataURL()}" alt="">`;
  }
  return angIcons[name];
}
// Launch, on a station's or port's card, dressed like a city's Upgrade: from this depot to its vehicle, who goes and
// what they take, the cost, and the big button
function launchPanel(b, c) {
  const veh = b.type === 'station' ? 'truck' : 'boat', V = { ...CFG.buildings[veh], cost: costAt(veh, b.i) }, miss = missingFor(V.cost, c), crew = crewFor(c);
  const chips = Object.entries(V.cost).filter(([, n]) => n > 0).map(([r, n]) => {
    const have = Math.floor(c.res[r] || 0);
    return `<span class="uc ${have >= n ? 'ok' : 'no'}">${SVG[RES_ICON[r]] || ''}<b>${fmtNum(Math.min(have, n))}</b><i>/ ${fmtNum(n)}</i></span>`;
  }).join('');
  const load = listRes(kitFor(c, V.cost), ['wood', 'stone', 'iron']), gains = crew >= 2 ? [`${crew} settlers`, ...(load ? [load] : [])] : [];
  const ready = !miss && crew >= 2;
  const label = miss ? `Need ${fmtNum(Math.ceil(V.cost[miss] - (c.res[miss] || 0)))} more ${miss} · ask your empire`
    : crew < 2 ? `No free people to crew a ${veh}` : `Launch ${veh}`;
  return `<div class="upg launch${ready ? ' ready' : ''}">
    <div class="upg-h"><div class="upg-lv">${SVG[b.type] || ''}<span>${CFG.buildings[b.type].name}</span></div><div class="upg-ar">➜</div><div class="upg-lv to">${angIcon(veh)}<span>${V.name}</span></div></div>
    ${gains.length ? `<div class="upg-gain">${gains.map(g => `<span>${g}</span>`).join('')}</div>` : ''}
    <div class="upg-cost">${chips}</div>
    <button class="upg-go" data-act="launch">${label}</button>
  </div>`;
}
// The card of one of your buildings: what it is, the one number that matters, and a warning only when it's stuck.
function cardBuilding(b, ui) {
  const { row, bar, note, button, hero, warn, raw } = ui;
  const c = countryAt(b.i), def = CFG.buildings[b.type], S = CFG.settlement;
  const powerWarn = () => { if (c.sat < 0.999) warn(`Short of power: running at ${Math.round(c.sat * 100)}%`); };
  if (b.type === 'settlement') {
    const lvl = cityLevel(b), D = levelDef(lvl), cap = settlementCap(b), pop = b.pop || 0, ST = CFG.storage;
    const unp = unpoweredHousing(lvl) * hpShare(b), maxPow = poweredHousing(lvl) * hpShare(b), powered = Math.max(0, cap - unp - (b.garrison || 0));   // (a damaged city: its hit points' share)
    const full = pop >= cap - 0.5, growing = !full && c.growth > 0.005;
    hero('People', `${fmtNum(pop)} / ${fmtNum(Math.round(cap))}`, '',
      underFire(b) ? `<span class="r">Under attack · ${fireLeft(b)}s</span>` : full ? 'Full' : growing ? '<span class="g">Growing</span>' : 'Waiting for people');
    bar(cap > 0 ? pop / cap : 0);
    if (b.harm > 0.005) {                            // shelled: it houses, stores and draws power for its hit points' share
      const hp = cityHp(b), lost = Math.round(settlementCap(b, true) - cap), R = CFG.cityHp.regrow;
      row('Hit points', hpPct(b), hp > 0.5 ? '' : 'r');
      bar(hp, hp > 0.5 ? 'gold' : 'bad');
      note(`${fmtNum(lost)} homes wrecked by shelling.${hp <= CFG.settlement.shellFloor ? ' It can\'t fall lower: only troops can take it.' : ''} ` +
        (R > 0 ? `Mends ${+(R * 100).toFixed(1)}% a minute${underFire(b) ? ' once the shelling stops' : ''}.` : 'It doesn\'t mend.'));
    }
    if (maxPow > 0) {                                // from City up, the housing past `unpowered` runs on power
      const need = maxPow / S.perMW, have = powered / S.perMW;
      row('Power', `${fmtNum(have)} / ${fmtNum(need)} MW`, powered >= maxPow - 0.5 ? 'p' : 'r');
      bar(powered / maxPow, 'power');
      if (maxPow - powered > 0.5) warn(`Short of power: ${fmtNum(Math.round(maxPow - powered))} homes stay empty. Build burners or solar in ${c.short}.`);
    }
    raw(`<div class="ichips"><span>Protects ${D.zone} tiles</span><span>Stores ${fmtNum(ST.wood.city * D.store * hpShare(b))} wood and stone</span></div>`);
    raw(upgradePanel(b, c));
    return [levelName(lvl, b.i), settleSprite(b, lvl - 1), c.full];
  }
  const M = c.mw || { gen: 0, max: 0, need: 0 };
  switch (b.type) {
    case 'cabin': case 'camp': case 'rig': case 'extractor': {
      const out = outputOf(b), res = Object.keys(out).filter(r => out[r] > 0);
      if (!DEP_TYPES.some(k => b.work && b.work[k])) { hero('Makes', 'Nothing', 'r'); warn('Nothing in reach to work: it needs a deposit within 4 tiles'); break; }
      hero('Makes', res.length ? res.map(r => `+${out[r].toFixed(2)} ${r} / sec`).join(' · ') : 'Nothing right now', res.length ? 'g' : 'r');
      for (const r of Object.keys(out)) if (isFull(c, r)) warn(`${c.short}'s ${r} storage is full: nothing comes in until it's used`);
      if (POWERED(b.type)) powerWarn();
      else if (c.staff < 0.999) warn(`${c.short} is short of workers: working at ${Math.round(c.staff * 100)}%`);
      break;
    }
    case 'burner': case 'nuclear': case 'fusion': {
      const nuke = b.type !== 'burner', fus = b.type === 'fusion', fuel = fus ? 'helium' : nuke ? 'uranium' : 'wood';
      const per = fus ? (c.pw.fusions ? (M.burnHe || 0) / c.pw.fusions : 0) : nuke ? (c.pw.nukes ? (M.burnU || 0) / c.pw.nukes : 0) : (c.pw.burners ? M.burn / c.pw.burners : 0);
      const load = per / (fus ? CFG.power.fusionHelium : nuke ? CFG.power.nukeUranium : CFG.power.burnerWood);
      hero('Makes', `${fmtNum(load * def.gen)} / ${fmtNum(def.gen)} MW`, 'p');
      bar(load, 'power');
      if (per <= (nuke ? 0.0001 : 0.001)) {
        if ((c.res[fuel] || 0) < (fus ? 0.01 : nuke ? 0.05 : 1)) warn(fus ? 'Out of helium-3: shuttles bring it from the Moon' : `Out of ${fuel}: ${nuke ? 'mine some, or ship it in' : 'the fire is out'}`);
        else note('Idle: nothing needs its power right now');
      }
      break;
    }
    case 'solar': hero('Makes', `${def.gen} MW`, 'p'); break;
    case 'station': case 'port': {
      const veh = b.type === 'station' ? 'truck' : 'boat', links = game.links.filter(L => L.a === b.i || L.b === b.i);
      if (isMine(b.i)) raw(launchPanel(b, c));
      for (const L of links) {
        const other = countryAt(L.a === b.i ? L.b : L.a), here = L.a === b.i ? 0 : L.path.length - 1;
        const toHere = (L.dir > 0 ? L.path.length - 1 : 0) === here, eta = Math.abs((toHere ? here : (here ? 0 : L.path.length - 1)) - L.t) / linkSpeed(L);
        row(`To ${other ? other.short : '?'}`, `${L.kind === 'rail' ? 'Train' : L.kind === 'rocket' ? 'Shuttle' : 'Ship'} ${toHere ? 'here in' : 'there in'} ${secs(eta)}`);
      }
      const asks = CARGO_RES.filter(r => pressing(c, r));
      if (asks.length) warn(`${c.short} is asking for ${asks.join(', ')}`);
      break;
    }
    case 'mortar': {
      const Wp = CFG.weapons.shell;
      reloadRows(b, ui);
      row('Range', `${Wp.range} tiles`);
      if (c.res.iron < Wp.cost.iron + CFG.mortarReserve) warn(`Holding fire: ${c.short} keeps ${CFG.mortarReserve} iron back`);
      break;
    }
    case 'silo': case 'nuke': {
      const Wp = CFG.weapons[b.type === 'nuke' ? 'nuke' : 'missile'];
      reloadRows(b, ui);
      row('Range', `${Wp.range} tiles`);
      powerWarn();
      if (TOUCH) note(b.type === 'nuke' ? 'Tap Nuke, then tap a target' : 'Tap Fire, then tap a target');
      else if (isMine(b.i)) {                      // computers: a real button, like the phone card's (the key still works)
        const k = b.type === 'nuke' ? 'nuke' : 'missile', aiming = game.aiming && (game.aimKind || 'missile') === k;
        button(aiming ? 'Stop aiming' : (k === 'nuke' ? 'Nuke' : 'Fire'), 'aim', true, k);
      }
      break;
    }
    case 'turret': {
      const firing = b.fire != null && game.time - b.fire < 0.6, L = turLv(b), nx = CFG.turret.levels[(b.lvl || 0) + 1];
      hero('Status', firing ? 'Firing' : 'Watching', firing ? 'r' : 'g');
      row('Guns down', `${L.kills} soldiers a second`);
      row('Reach', `${L.range} tiles`);
      row('Soldiers stopped', `${Math.floor(b.killed || 0)}`);
      note(`Enemy soldiers take twice as long to cross ground in its reach. ${CFG.turret.iron} iron per soldier.`);
      if (isMine(b.i) && nx) {
        if (peakOf(PID) < nx.unlock) note(`${nx.name} (${nx.kills} a second, ${nx.range} tiles) unlocks at ${fmtNum(nx.unlock)} people`);
        else {
          const miss = missingFor(nx.cost, c);
          button(miss ? `Need ${fmtNum(Math.ceil(nx.cost[miss] - (c.res[miss] || 0)))} more ${miss} for a ${nx.name}` : `Upgrade to ${nx.name}: ${nx.kills} a second, ${nx.range} tiles (${listRes(nx.cost, Object.keys(nx.cost))})`, 'upgrade');
        }
      }
      break;
    }
    case 'airdef': {
      reloadRows(b, ui);
      row('Shots stopped', `${b.stops || 0}`);
      powerWarn();
      break;
    }
    case 'drill': {
      const net = pipeNetOf(b.i), rate = drillRate(b.i);
      hero('Pumps', `+${rate.toFixed(2)} fuel / sec`, rate > 0 ? 'g' : 'r');
      if (!net) warn(`Waiting: no launch pad or pipe within ${def.reach} tiles to join`);
      else {
        row('Pipe network', `${net.drills.length} drill${net.drills.length === 1 ? '' : 's'} · ${net.pads.length} pad${net.pads.length === 1 ? '' : 's'}`);
        if (!(net.flow > 0)) note('Waiting: no rocket on its network is being fuelled');
      }
      powerWarn();
      break;
    }
    case 'dock': {
      const S = CFG.warship, k = b.ship, st = shipState(b), on = !b.paused;
      if (st === 'none') {
        hero('Warship', 'None yet', 'd');
        note(`A fusion warship takes ${fmtNum(S.cost.iron)} iron, ${fmtNum(S.cost.stone)} stone and ${fmtNum(S.cost.uranium)} uranium in all, paid a little at a time over about ${secs(S.build)} on full power. Shuttles and trains bring what ${c.short} is short of.`);
        button('Build a warship', 'dockbuild');
      } else if (st === 'building') {
        const left = (1 - k.built) * S.build / Math.max(0.05, c.sat ?? 1);
        hero(`Warship ${k.n}`, !on ? 'Paused' : b.stall ? 'Waiting' : `Building · ${Math.floor(k.built * 100)}%`, !on || b.stall ? 'r' : 'p');
        bar(k.built, 'power');
        if (on && !b.stall) row('Done in', `about ${secs(left)}`);
        const still = {};
        for (const r in S.cost) still[r] = S.cost[r] * (1 - k.built);
        row('Still to pay', listRes(still, ['iron', 'stone', 'uranium']) || 'nothing');
        if (on && b.stall) warn(b.stall === 'power' ? `No power: the dock needs ${fmtNum(def.use)} MW` : `Waiting for ${b.stall}: ${c.short} has ${fmtNum(c.res[b.stall] || 0)}. It needs about ${fmtNum(S.cost[b.stall] / S.build)} a second to keep building.`);
      } else {
        hero(`Warship ${k.n}`, st === 'ready' ? 'Ready' : !on ? 'Paused' : 'Refuelling', st === 'ready' ? 'g' : on ? 'p' : 'r');
        bar(k.fuel / S.tank, st === 'ready' ? '' : 'power');
        row('Helium-3', `${fmtNum(Math.floor(k.fuel))} / ${S.tank}${b.useHe > 0 ? ` · +${b.useHe.toFixed(2)}/s` : ''}`, b.useHe > 0 ? 'g' : '');
        if (on && st === 'fuelling' && b.stall === 'helium') warn(`No helium-3 in ${c.short}: mine it with a helium-3 extractor`);
        if (on && st === 'fuelling' && b.stall === 'reserve') warn(`Keeping ${fmtNum(heKeep(c))} helium-3 for ${c.short}'s fusion power: it refuels from what's mined above that`);
        button(st === 'ready' ? 'Launch the warship' : `Launch with ${Math.round(k.fuel / S.tank * 100)}% fuel`, 'docklaunch', k.fuel >= 1);
        note('It flies like a rocket, on helium-3. Fly it to Earth and park it in low orbit. To refuel, land it back on an empty star dock of yours.');
      }
      if (st !== 'none') button(on ? 'Pause the dock' : 'Resume the dock', 'dockpause');
      powerWarn();
      break;
    }
    case 'pad': {
      const R = CFG.rocket, st = rocketState(b), k = b.rocket, net = pipeNetOf(b.i), drills = net ? net.drills.length : 0, fuel = k ? k.fuel : 0, on = !b.paused;
      hero('Rocket', !on ? 'Paused' : { none: 'Waiting for iron', building: 'Fuelling', fuelling: `Fuelling · ${Math.floor(fuel / R.tank * 100)}%`, ready: 'Ready to launch' }[st],
        st === 'ready' ? 'g' : !on || st === 'none' ? 'r' : 'p');
      bar(fuel / R.tank, st === 'ready' ? '' : 'power');
      row('Fuel', `${fmtNum(Math.floor(fuel))} / ${R.tank}${b.useFuel > 0 ? ` · +${b.useFuel.toFixed(2)}/s` : ''}`, b.useFuel > 0 ? 'g' : '');
      row('Pipe network', `${drills} ice drill${drills === 1 ? '' : 's'}${net && net.pads.length > 1 ? ` · shared by ${net.pads.length} pads` : ''}`);
      if (on && st === 'fuelling' && !(b.useFuel > 0)) warn(drills ? 'Its ice drills have no power' : `No ice drills on its pipes: build some on polar ice within ${CFG.buildings.drill.reach} tiles`);
      else if (on && st === 'none') warn(`Needs ${R.iron + R.ironReserve} iron to build a rocket: ${c.short} has ${fmtNum(c.res.iron)}`);
      else if (st === 'ready') note(b.supply || ferrying(b) ? 'Loading the supply rocket' : say('Ready: press Fly the rocket (or Space)', 'Ready: press Fly the rocket'));
      if (canFly(b)) button('Fly the rocket', 'pad');
      button(on ? 'Pause the pad' : 'Resume the pad', 'padpause');
      const sh = shuttleOf(b);
      if (sh && !b.supply) {                       // the colony this pad founded: supply it, or launch rockets instead
        if (ferrying(b)) { row('Supplying', shuttleNames(b), 'g'); note('Each full tank of fuel sends a shuttle up with goods and people'); button('Launch rockets instead', 'ferryoff'); }
        else { warn(`Not supplying ${shuttleNames(b)}: the shuttle waits here while this pad launches rockets`); button(`Supply ${shuttleNames(b)} instead`, 'ferryon', true); }
      }
      if (b.supply && stationByN(b.supply)) { row('Supplying', `Space Station ${b.supply}`, 'g'); button('Stop supplying: fly the rockets myself', 'unsupply'); }
      else for (const q of game.orbitals.filter(q => q.home === c.id)) button(`Supply Space Station ${q.n} with it`, 'supply', true, q.n);
      for (const L of game.links.filter(L => L.kind === 'rocket' && (L.a === b.i || L.b === b.i))) {   // its shuttle to a colony
        const other = countryAt(L.a === b.i ? L.b : L.a), here = L.a === b.i ? 0 : 1, toHere = (L.dir > 0 ? 1 : 0) === here;
        row(`Shuttle to ${other ? other.short : '?'}`, L.wait && L.t <= 0 ? (here === 0 ? 'waiting here for fuel' : 'waiting for fuel at home') : `${toHere ? 'here in' : 'there in'} ${secs(Math.abs((toHere ? here : 1 - here) - L.t) / linkSpeed(L))}`);
      }
      break;
    }
    default: break;
  }
  if (b.dmg > 0.01) {
    const hp = hpOf(b);
    warn(`Damaged: ${(hp - b.dmg).toFixed(1)} of ${hp} hits left, mending one every ${CFG.hp.repairSec}s`);
    bar(1 - b.dmg / hp, 'bad');
  }
  return [b.type === 'turret' ? turLv(b).name : def.name, b.type, c.full];
}
// a truck or boat out on an expedition: who's aboard, what they carry, and the controls in one line.
// It opens by itself when you take the wheel.
function cardExpedition(e, { row, note, hero }) {
  const home = liveCountry(e.from), mine = game.driving === e;
  hero('Settlers', `${Math.floor(e.n)}`, '', mine ? '<span class="g">Driving</span>' : 'Parked');
  const cargo = listRes(e.kit, ['wood', 'stone', 'iron']);
  if (cargo) row('Cargo', cargo);
  note(mine ? say('Arrows or WASD to steer · Space to settle · Esc to park', 'Steer with the pad · Settle to found a colony')
    : say('X to take the wheel', 'Tap Drive to take the wheel'));
  return [e.kind === 'boat' ? 'Boat' : 'Truck', e.kind === 'boat' ? 'boat' : 'truck', home ? `From ${home.short}` : 'Expedition'];
}
function cardLink(L, ui) {
  const { row, hero } = ui;
  const A = countryAt(L.a), B = countryAt(L.b), to = L.dir > 0 ? B : A, end = L.dir > 0 ? L.path.length - 1 : 0;
  const speed = linkSpeed(L);
  hero('Heading to', to ? to.short : '?', '', `in ${secs(Math.abs(end - L.t) / speed)}`);
  row('Carrying', L.cargo ? listRes(L.cargo) || 'nothing' : 'nothing', L.cargo && listRes(L.cargo) ? 'g' : 'd');
  return [L.kind === 'rail' ? 'Train' : L.kind === 'rocket' ? 'Supply shuttle' : 'Cargo ship', L.kind === 'rail' ? 'engine' : L.kind === 'rocket' ? 'rocket' : 'ship', `${A ? A.short : '?'} ⇄ ${B ? B.short : '?'}`];
}
function cardBridge(br, { row, hero }) {
  const A = countryAt(br.s), Z = countryAt(br.b);
  hero('Joins', A && Z && A !== Z ? `${A.short} and ${Z.short}` : A ? `${A.short}, both shores` : '-');
  row('Length', `${br.len} tiles of water`);
  return ['Bridge', 'bridge', A ? A.full : 'Bridge'];
}

// ---------- phones: the short card ----------
// One line of numbers with small icons under the name, and the main action as one button with its cost inside.
// The full card (sentences, upgrade details) opens with the (i) button. Only cities and buildings get it.
const CARD_ICO = {
  person: 'M8 7.5a2.8 2.8 0 1 0 0-5.6 2.8 2.8 0 0 0 0 5.6zM2.6 14c.6-3 2.8-4.6 5.4-4.6s4.8 1.6 5.4 4.6',
  bolt: 'M9.2 1.5 3.5 9h4.3l-1 5.5L12.5 7H8.2z',
  clock: 'M8 14.2A6.2 6.2 0 1 0 8 1.8a6.2 6.2 0 0 0 0 12.4zM8 4.8v3.6l2.4 1.6',
  range: 'M8 14.2A6.2 6.2 0 1 0 8 1.8a6.2 6.2 0 0 0 0 12.4zM8 10.2a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4z',
  warn: 'M8 1.8 1.2 13.8h13.6zM8 6.4v3.4M8 11.6v.4',
  heart: 'M8 13.6S2 9.9 2 5.8a3 3 0 0 1 6-.9 3 3 0 0 1 6 .9c0 4.1-6 7.8-6 7.8z',
  check: 'M2.8 8.6 6.4 12 13.2 4.4',
  rocket: 'M8 1.5c2.6 2 3.6 5 3.1 9H4.9C4.4 6.5 5.4 3.5 8 1.5zM4.9 10.5 3 13.5M11.1 10.5l1.9 3',
  route: 'M2 12.5h3.5a2.5 2.5 0 0 0 0-5h-1a2.5 2.5 0 0 1 0-5H14'
};
const cardIco = k => CARD_ICO[k] ? `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${CARD_ICO[k]}"/></svg>`
  : SVG[RES_ICON[k]] ? `<i class="ri">${SVG[RES_ICON[k]]}</i>` : '';
const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);   // (player names are typed by people)
const kNum = n => n >= 10000 ? `${Math.floor(n / 1000)}k` : n >= 1000 ? `${+(Math.floor(n / 100) / 10).toFixed(1)}k` : fmtNum(n);
// a cost inside the button: the amount, or what you have of it out of what it takes when you're short
const costChips = (cost, c) => Object.entries(cost).filter(([, n]) => n > 0).map(([r, n]) => {
  const have = Math.floor(c.res[r] || 0), ok = have >= n;
  return `<span class="${ok ? 'ok' : 'no'}">${cardIco(r)}${ok ? kNum(n) : `${kNum(have)}/${kNum(n)}`}</span>`;
}).join('');
// phones: a truck or boat's short card: who and what it carries, how far out it is, whether it can settle right
// here (and why not), and Settle / Park (or Drive, when it's parked) under your thumb
function compactVehicle(e) {
  const S = [], stat = (icon, text, cls = '') => S.push(`<span class="${cls}">${cardIco(icon)}${text}</span>`);
  stat('person', `${Math.floor(e.n)}`);
  for (const r of KIT_RES) if ((e.kit[r] || 0) >= 1) stat(r, kNum(Math.floor(e.kit[r])));
  if (e.home != null) stat('route', `${Math.round(Math.hypot(e.x - (e.home % W + 0.5), e.y - ((e.home / W) | 0) - 0.5))} tiles out`, 'd');
  if ((e.player ?? 0) !== ME) return { stats: S.join(''), btn: '' };
  const site = settleSite(e), here = idx(Math.floor(e.x), Math.floor(e.y)), into = site && site.how === 'join' ? countryAt(site.i) : null;
  if (!site) stat('warn', truceAt(here, ME) ? `Truce with ${esc(sideName(rivalAt(here, ME)))}` : rivalAt(here, ME) ? 'Their building' : e.kind === 'boat' ? 'No land beside' : 'Drive to land', 'r');
  else if (site.how === 'take') stat('warn', `Takes ${esc(aiOf[site.i] ? nationAt(site.i).short : sideName(rivalAt(site.i, ME)))}'s land`, 'r');
  else if (into) stat('check', `Joins ${esc(into.short)}`, 'p');
  else stat('check', 'Free land', 'g');
  const btn = game.driving === e
    ? `<div class="duo"><button class="gold" data-act="settle"${site ? '' : ' disabled'}><b>${into ? 'Join' : 'Settle'}</b></button><button data-act="park"><b>Park</b></button></div>`
    : `<button class="gold" data-act="wheel"><b>Drive</b></button>`;
  return { stats: S.join(''), btn };
}
function compactCard(o) {
  if (kindOf(o) === 'exp') return compactVehicle(o);
  if (kindOf(o) !== 'building') return null;
  const b = o, c = countryAt(b.i);
  if (!c) return null;
  const S = [], stat = (icon, text, cls = '') => S.push(`<span class="${cls}">${cardIco(icon)}${text}</span>`);
  const mine = owner[b.i] === ME + 1, pct = f => `${Math.round(f * 100)}%`;
  let btn = '';
  const button = (label, act, cls, chips = '', fill = -1, n = '') =>
    btn = `<button class="${cls}" data-act="${act}" data-n="${n}">${fill >= 0 ? `<i class="fill" style="width:${(clamp(fill, 0, 1) * 100).toFixed(1)}%"></i>` : ''}<b>${label}</b>${chips ? `<span class="cost">${chips}</span>` : ''}</button>`;
  if (!mine) {                                       // someone else's: whose it is, in their colour
    const pc = c.player != null ? playerCol(c.player) : null;
    S.push(`<span class="own"${pc ? ` style="color:rgb(${pc.map(v => Math.round(v * 0.4 + 150)).join(',')})"` : ''}>${c.player != null ? `${esc(playerName(c.player))} · ` : ''}${esc(c.short)}</span>`);
  }
  const reload = (quiet = false) => {             // quiet: the button already shows the reload
    const left = (b.ready || 0) - game.time;
    if (left > 0.05 && b.rd) { if (!quiet) stat('clock', `Reloading ${left.toFixed(1)}s`, 'a'); return { left, f: 1 - left / b.rd }; }
    stat('check', 'Loaded', 'g'); return null;
  };
  const lowPower = () => { if (c.sat < 0.999) stat('bolt', `${pct(c.sat)} power`, 'r'); };
  if (b.type === 'settlement') {
    const lvl = cityLevel(b), cap = settlementCap(b), pop = b.pop || 0, S2 = CFG.settlement;
    const unp = unpoweredHousing(lvl) * hpShare(b), maxPow = poweredHousing(lvl) * hpShare(b), powered = Math.max(0, cap - unp - (b.garrison || 0));   // (a damaged city: its hit points' share)
    const full = pop >= cap - 0.5, growing = !full && c.growth > 0.005;
    if (underFire(b)) stat('warn', `Under attack ${fireLeft(b)}s`, 'r');
    if (b.harm > 0.005) stat('heart', `${hpPct(b)} HP`, cityHp(b) > 0.5 ? '' : 'r');
    stat('person', `${fmtNum(pop)} / ${fmtNum(Math.round(cap))}${full ? ' · full' : growing ? ' ↑' : ''}`, growing ? 'g' : '');
    if (maxPow > 0) {
      stat('bolt', `${fmtNum(powered / S2.perMW)} / ${fmtNum(maxPow / S2.perMW)} MW`, powered >= maxPow - 0.5 ? 'p' : 'r');
      if (maxPow - powered > 0.5) stat('warn', `${fmtNum(Math.round(maxPow - powered))} homes dark`, 'r');
    }
    const step = mine && upgradeStep(lvl, b.i);
    if (step) {
      const miss = missingFor(step.cost, c);
      button(miss ? `Ask for ${fmtNum(Math.ceil(step.cost[miss] - (c.res[miss] || 0)))} ${miss}` : `Upgrade to ${levelName(lvl + 1, b.i)}`, 'upgrade', miss ? 'ask' : 'gold', costChips(step.cost, c));
    }
  } else {
    const def = CFG.buildings[b.type], M = c.mw || { gen: 0, max: 0, need: 0 };
    switch (b.type) {
      case 'cabin': case 'camp': case 'rig': case 'extractor': {
        if (!DEP_TYPES.some(k => b.work && b.work[k])) { stat('warn', 'No deposit in reach', 'r'); break; }
        const out = outputOf(b), res = Object.keys(out).filter(r => out[r] > 0);
        if (!res.length) stat('warn', 'Idle', 'r');
        for (const r of res) stat(r, `+${out[r].toFixed(2)} / sec`, 'g');
        for (const r of Object.keys(out)) if (isFull(c, r)) stat('warn', `${r} storage full`, 'r');
        if (POWERED(b.type)) lowPower();
        else if (c.staff < 0.999) stat('person', `${pct(c.staff)} workers`, 'r');
        break;
      }
      case 'burner': case 'nuclear': case 'fusion': {
        const nuke = b.type !== 'burner', fus = b.type === 'fusion', fuel = fus ? 'helium' : nuke ? 'uranium' : 'wood';
        const per = fus ? (c.pw.fusions ? (M.burnHe || 0) / c.pw.fusions : 0) : nuke ? (c.pw.nukes ? (M.burnU || 0) / c.pw.nukes : 0) : (c.pw.burners ? M.burn / c.pw.burners : 0);
        const load = per / (fus ? CFG.power.fusionHelium : nuke ? CFG.power.nukeUranium : CFG.power.burnerWood);
        stat('bolt', `${fmtNum(load * def.gen)} / ${fmtNum(def.gen)} MW`, 'p');
        if (per <= (nuke ? 0.0001 : 0.001)) {
          if ((c.res[fuel] || 0) < (fus ? 0.01 : nuke ? 0.05 : 1)) stat('warn', `Out of ${fus ? 'helium-3' : fuel}`, 'r');
          else stat('clock', 'Idle', 'd');
        }
        break;
      }
      case 'solar': stat('bolt', `${def.gen} MW`, 'p'); break;
      case 'station': case 'port': {
        const veh = b.type === 'station' ? 'truck' : 'boat', L = game.links.find(L => L.a === b.i || L.b === b.i);
        if (L) {
          const other = countryAt(L.a === b.i ? L.b : L.a), here = L.a === b.i ? 0 : L.path.length - 1;
          const toHere = (L.dir > 0 ? L.path.length - 1 : 0) === here, eta = Math.abs((toHere ? here : (here ? 0 : L.path.length - 1)) - L.t) / linkSpeed(L);
          stat('route', `${other ? other.short : '?'}: ${toHere ? 'here' : 'there'} in ${secs(eta)}`, 'd');
        }
        const asks = CARGO_RES.filter(r => pressing(c, r));
        if (asks.length) stat('warn', `Needs ${asks.join(', ')}`, 'r');
        if (mine) {
          const V = { ...CFG.buildings[veh], cost: costAt(veh, b.i) }, miss = missingFor(V.cost, c), crew = crewFor(c);
          if (miss) button(`Ask for ${fmtNum(Math.ceil(V.cost[miss] - (c.res[miss] || 0)))} ${miss}`, 'launch', 'ask', costChips(V.cost, c));
          else if (crew < 2) button(`No free people for a ${veh}`, 'launch', 'wait');
          else button(`Launch ${veh}`, 'launch', 'gold', costChips(V.cost, c));
        }
        break;
      }
      case 'mortar': {
        const Wp = CFG.weapons.shell;
        reload();
        stat('range', `${Wp.range} tiles`);
        if (c.res.iron < Wp.cost.iron + CFG.mortarReserve) stat('warn', 'Low iron', 'r');
        break;
      }
      case 'silo': case 'nuke': {
        const kind = b.type === 'nuke' ? 'nuke' : 'missile', Wp = CFG.weapons[kind], rl = reload(mine);
        stat('range', `${Wp.range} tiles`);
        lowPower();
        if (mine) {
          const aiming = game.aiming && (game.aimKind || 'missile') === kind;
          if (aiming) button('Stop aiming', 'aim', 'wait', '', -1, kind);
          else if (rl) button(`Ready in ${rl.left.toFixed(1)}s`, 'aim', 'wait', '', rl.f, kind);
          else button(kind === 'nuke' ? 'Nuke' : 'Fire', 'aim', kind === 'nuke' ? 'nuke' : 'fire', '', -1, kind);
        }
        break;
      }
      case 'turret': {
        const firing = b.fire != null && game.time - b.fire < 0.6, L = turLv(b), nx = CFG.turret.levels[(b.lvl || 0) + 1];
        stat(firing ? 'warn' : 'check', firing ? 'Firing' : 'Watching', firing ? 'r' : 'g');
        stat('range', `${L.kills}/s · ${L.range} tiles`);
        stat('person', `${Math.floor(b.killed || 0)} stopped`);
        if (mine && nx) {
          if (peakOf(PID) < nx.unlock) stat('clock', `${nx.name} at ${fmtNum(nx.unlock)} people`, 'd');
          else {
            const miss = missingFor(nx.cost, c);
            button(miss ? `Ask for ${fmtNum(Math.ceil(nx.cost[miss] - (c.res[miss] || 0)))} ${miss}` : `Upgrade to ${nx.name.replace(' turret', '')}`, 'upgrade', miss ? 'ask' : 'gold', costChips(nx.cost, c));
          }
        }
        break;
      }
      case 'airdef': reload(); stat('rocket', `${b.stops || 0} stopped`); lowPower(); break;
      case 'drill': {
        const net = pipeNetOf(b.i), rate = drillRate(b.i);
        stat('fuel', `+${rate.toFixed(2)} / sec`, rate > 0 ? 'g' : 'r');
        if (!net) stat('warn', 'No pad in reach', 'r');
        else if (!(net.flow > 0)) stat('clock', 'Idle', 'd');
        lowPower();
        break;
      }
      case 'dock': {
        const S = CFG.warship, k = b.ship, st = shipState(b);
        if (b.paused) stat('warn', 'Paused', 'r');
        if (st === 'none') {
          stat('rocket', 'No warship', 'd');
          if (mine) button('Build a warship', 'dockbuild', 'gold', costChips(S.cost, c));
        } else if (st === 'building') {
          stat('clock', `Warship ${k.n} · ${pct(k.built)}`, b.stall ? 'r' : 'p');
          if (b.stall && !b.paused) stat('warn', b.stall === 'power' ? 'No power' : `Needs ${b.stall}`, 'r');
          else if (!b.paused) stat('clock', `About ${secs((1 - k.built) * S.build / Math.max(0.05, c.sat ?? 1))} left`, 'p');
          stat('iron', `To pay: ${Object.keys(S.cost).map(r => `${fmtNum(S.cost[r] * (1 - k.built))} ${r}`).join(' · ')}`, 'd');
          if (mine) button(b.paused ? 'Resume the dock' : 'Pause the dock', 'dockpause', '', '', k.built);
        } else {
          stat('rocket', st === 'ready' ? `Warship ${k.n} ready` : `Warship ${k.n} refuelling`, st === 'ready' ? 'g' : 'p');
          stat('helium', `${fmtNum(Math.floor(k.fuel))} / ${S.tank}`, st === 'ready' ? 'g' : 'p');
          if (b.stall === 'helium' && !b.paused) stat('warn', 'No helium-3', 'r');
          if (b.stall === 'reserve' && !b.paused) stat('warn', 'Saving helium-3 for power', 'r');
          if (mine && k.fuel >= 1) button(st === 'ready' ? 'Launch the warship' : `Launch · ${pct(k.fuel / S.tank)} fuel`, 'docklaunch', 'gold');
        }
        lowPower();
        break;
      }
      case 'pad': {
        const R = CFG.rocket, st = rocketState(b), k = b.rocket, fuel = k ? k.fuel : 0, on = !b.paused;
        if (!on) stat('warn', 'Paused', 'r');
        else if (st === 'none') { stat('rocket', 'Needs iron', 'r'); stat('iron', `${fmtNum(c.res.iron || 0)} / ${R.iron + R.ironReserve}`, 'r'); }
        else if (st === 'ready') stat('rocket', b.supply ? `Supplying Station ${b.supply}` : ferrying(b) ? 'Loading the shuttle' : 'Rocket ready', 'g');
        else stat('rocket', st === 'fuelling' ? `Fuelling ${Math.floor(fuel / R.tank * 100)}%` : 'Fuelling', 'p');
        if (k) stat('fuel', `${fmtNum(Math.floor(fuel))} / ${R.tank}`, st === 'ready' ? 'g' : 'p');
        if (on && st === 'fuelling' && !(b.useFuel > 0)) stat('warn', pipeNetOf(b.i) && pipeNetOf(b.i).drills.length ? 'Drills unpowered' : 'No ice drills', 'r');
        const sh = shuttleOf(b);
        if (sh && !b.supply) stat('rocket', ferrying(b) ? `Supplying ${shuttleNames(b, 'colony')}` : `Not supplying ${shuttleNames(b, 'colony')}`, ferrying(b) ? 'g' : 'r');
        if (mine && canFly(b)) button('Fly the rocket', 'pad', 'gold');
        if (mine && sh && !b.supply) button(ferrying(b) ? 'Launch rockets instead' : `Supply ${shuttleNames(b, 'colony')}`, ferrying(b) ? 'ferryoff' : 'ferryon');
        break;
      }
      default: break;
    }
    if (b.dmg > 0.01) stat('warn', `Damaged: ${(hpOf(b) - b.dmg).toFixed(1)} hits left`, 'r');
  }
  return { stats: S.join(''), btn };
}

// pointing at a settlement (with nothing else selected) shows the land it reaches
function drawReachHover(z) {
  if (game.tool || game.aiming || blueprint || !mouse.in || pointingAtBody()) return;
  const t = hoverTile();
  if (t && building[t.i] === BLD_CODE.settlement) { /* drawSettlementHover rings its zone */ }
  else if (t && building[t.i] && HARVESTS[buildingAt(t.i).type]) reachRing(t.i, '#f2c14e', z, [5, 5], CFG.collectorReach);
  else if (t && building[t.i] === BLD_CODE.mortar) reachRing(t.i, aiOf[t.i] ? 'rgba(255,122,107,0.9)' : '#f2c14e', z, [4, 5], CFG.weapons.shell.range);
  else if (t && building[t.i] === BLD_CODE.turret) reachRing(t.i, aiOf[t.i] ? 'rgba(255,122,107,0.9)' : '#f2c14e', z, [4, 5], turretRange(buildingAt(t.i)));
  else if (t && building[t.i] === BLD_CODE.airdef) reachRing(t.i, aiOf[t.i] ? 'rgba(120,200,255,0.9)' : '#f2c14e', z, [6, 5], CFG.airDefense.range);
}

// a vehicle you drive: the trail it has left and the vehicle itself (its card says the rest)
function drawVehicle(e, z) {
  const [sx, sy] = toScreen(...shownPos(e));
  if (e.trail.length > 1) {
    ctx.beginPath();
    e.trail.forEach((p, k) => { const [x, y] = toScreen(p[0], p[1]); k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
    ctx.lineTo(sx, sy);
    ctx.setLineDash([2, 8]); ctx.lineCap = 'round'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(242,193,78,0.75)'; ctx.stroke();
    ctx.setLineDash([]); ctx.lineCap = 'butt';
  }
  const size = clamp(z * 2.6, 26, 60), spr = e.kind === 'boat' ? SPR.boat : SPR.truck, left = Math.cos(e.a) < 0;
  ctx.save();
  ctx.translate(sx, sy);
  // the vehicle in the view nearest its heading, a wake or dust behind it as it goes
  const [ex, ey] = shownPos(e), sa = screenAngle(ex, ey, e.a), hdx = Math.cos(sa), hdy = Math.sin(sa);
  const sp = Math.hypot(e.vx || 0, e.vy || 0), top = e.kind === 'boat' ? 10 : 11;
  if (ANG[e.kind]) {
    ctx.restore();
    if (e.kind === 'boat') drawWake(sx - hdx * size * 0.25, sy - hdy * size * 0.15 + size * 0.15, hdx, hdy, size * 0.9, clamp(sp / top, 0, 1), e.id);
    else {
      const t = idx(Math.floor(ex), Math.floor(ey)), land = biome[t] === OCEAN ? 'grass' : landKey(t);
      drawDust(sx - hdx * size * 0.3, sy - hdy * size * 0.2 + size * 0.15, hdx, hdy, size, clamp(sp / top, 0, 1), DUST[land] || DUST.grass);
    }
    drawAngled(e.kind === 'truck' && ANG.crawler && onMoon(idx(Math.floor(ex), Math.floor(ey))) ? 'crawler' : e.kind, sx, sy, size, sa);   // (on the Moon a crawler)
  } else {
  ctx.save(); ctx.rotate(e.a);
  ctx.beginPath(); ctx.moveTo(size * 0.82, 0); ctx.lineTo(size * 0.62, -size * 0.13); ctx.lineTo(size * 0.62, size * 0.13); ctx.closePath();
  ctx.fillStyle = '#f2c14e'; ctx.fill();
  ctx.restore();
  if (e.kind === 'truck') { ctx.rotate(e.a); if (left) ctx.scale(1, -1); } else if (left) ctx.scale(-1, 1);
  if (spr.complete) ctx.drawImage(spr, -size / 2, -size / 2, size, size);
  ctx.restore();
  }
}

function drawSelection(z) {
  // buildings picked for copying: the same dashed ring round each
  if (game.selection.length) {
    const r = Math.max(z * 0.72, 5);
    for (const i of game.selection) { const [sx, sy] = toScreen(...tileCenter(i)); dashRing(sx, sy, r, '#f2c14e', { width: z < 8 ? 1.5 : 2, march: 6 }); }
  }
  // paste preview following the cursor
  if (blueprint && mouse.in && !mouse.dragged && !game.tool) {
    const t = hoverTile();
    if (t) {
      for (const o of pastePlan(t.x, t.y).tiles) {
        if (!inb(o.x, o.y)) continue;
        const [sx, sy] = toScreen(o.x, o.y);
        ctx.fillStyle = o.ok ? 'rgba(123,211,137,0.32)' : 'rgba(255,122,107,0.32)';
        ctx.fillRect(sx, sy, z, z);
        if (z >= CFG.cityZoom) drawSprite(o.type, o.x + 0.5, o.y + 0.5, z * 1.25, 0.55);
      }
    }
  }
  // the box being dragged
  if (mouse.selecting) {
    const x = Math.min(mouse.sx, mouse.x), y = Math.min(mouse.sy, mouse.y);
    const w = Math.abs(mouse.x - mouse.sx), h = Math.abs(mouse.y - mouse.sy);
    ctx.fillStyle = 'rgba(242,193,78,0.12)'; ctx.fillRect(x, y, w, h);
    ctx.setLineDash([6, 4]); ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 0.5, y + 0.5, w, h); ctx.setLineDash([]);
  }
}

// country names written across their territory when you're zoomed out (hidden up close, where you see the details)
// Outlined text, drawn once into a small image and reused while the words, size and colour stay the same.
// Outlined, letter-spaced text is one of the slowest things a canvas draws; stamping an image is cheap.
const TEXT_IMG = new Map();
function textImage(text, weight, size, spacing, lw, color) {
  size = Math.round(size * 2) / 2;                   // half-pixel steps, so zooming doesn't make a new image every frame
  const key = textKey(text, weight, size, spacing, lw, color);
  let im = TEXT_IMG.get(key);
  if (im) return im;
  if (TEXT_IMG.size > 400) TEXT_IMG.clear();        // the population numbers keep changing: forget old ones now and then
  const font = `${weight} ${size}px 'Segoe UI', Inter, Arial, sans-serif`;
  ctx.save(); ctx.font = font; ctx.letterSpacing = `${spacing}px`;
  const w = Math.ceil(ctx.measureText(text).width + spacing + lw * 2 + 4), h = Math.ceil(size * 1.5 + lw * 2);
  ctx.restore();
  const c = document.createElement('canvas');
  c.width = Math.ceil(w * dpr); c.height = Math.ceil(h * dpr);
  const g = c.getContext('2d');
  g.scale(dpr, dpr);
  g.font = font; g.letterSpacing = `${spacing}px`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = lw; g.strokeStyle = 'rgba(10,14,24,0.75)'; g.strokeText(text, w / 2, h / 2);
  g.fillStyle = color; g.fillText(text, w / 2, h / 2);
  im = { c, w, h };
  TEXT_IMG.set(key, im);
  return im;
}
const POP_SHOWN = new WeakMap();                    // country/nation -> the population text on its label right now
const stampText = (im, x, y) => ctx.drawImage(im.c, x - im.w / 2, y - im.h / 2, im.w, im.h);

// A label's size follows the zoom, and a new image for every label at every step of a zoom was most of a zooming
// frame's work. So labels come in a ladder of sizes 10% apart, and each is drawn at the rung nearest its size,
// stretched or shrunk the last few percent: zooming reuses the same few images. (spacing: letter spacing per px of size)
// While the zoom is still moving, a label takes an image already made at a nearby rung if there is one (up to four
// rungs off): mid-zoom it makes no new images at all, only once the zoom has stopped somewhere new.
const textKey = (text, weight, size, spacing, lw, color) => `${text}|${weight}|${Math.round(size * 2) / 2}|${spacing}|${lw}|${color}|${dpr}`;
let labelZ = 0, labelZAt = 0;
function stampLabel(text, weight, size, spacing, lw, color, x, y) {
  const rung = Math.round(Math.log(size / 10) / Math.log(1.1));
  let q = 10 * 1.1 ** rung;
  if (performance.now() - labelZAt < 200) for (const d of [0, -1, 1, -2, 2, -3, 3, -4, 4]) {
    const qq = 10 * 1.1 ** (rung + d);
    if (TEXT_IMG.has(textKey(text, weight, qq, Math.round(qq * spacing), lw, color))) { q = qq; break; }
  }
  const im = textImage(text, weight, q, Math.round(q * spacing), lw, color), k = size / q;
  ctx.drawImage(im.c, x - im.w * k / 2, y - im.h * k / 2, im.w * k, im.h * k);
}
// a name that fits across the screen: the full name if there's room, else the short one, made smaller if it still won't fit
function fitName(full, short, useFull, size) {
  const room = cw - 16, wide = (t, s) => t.length * s * 0.82;
  const text = (useFull && wide(full, size) <= room ? full : short).toUpperCase();
  return [text, wide(text, size) > room ? Math.max(8, room / (text.length * 0.82)) : size];
}
// next to the name of a side you have a truce with: a green shield; once the truce is broken, a red one split in half
const truceMarkOf = side => inTruce(side, 'p' + ME) ? 'ok' : game.truceBroken && game.truceBroken[tkey(side, 'p' + ME)] ? 'broken' : null;
function shieldPath() {
  ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(7.5, -6); ctx.lineTo(7.5, 0); ctx.quadraticCurveTo(7, 6.5, 0, 10);
  ctx.quadraticCurveTo(-7, 6.5, -7.5, 0); ctx.lineTo(-7.5, -6); ctx.closePath();
}
function truceMark(x, y, size, kind) {
  if (!kind) return;
  const k = clamp(size / 11, 1, 2);
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k); ctx.lineJoin = 'round';
  const face = (fill, edge) => { shieldPath(); ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = edge; ctx.lineWidth = 1.6; ctx.stroke(); };
  if (kind === 'ok') {
    face('#3fae5a', '#1d5a2c');
    ctx.strokeStyle = '#eafbe9'; ctx.lineWidth = 1.8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-3.2, 0.5); ctx.lineTo(-0.8, 3); ctx.lineTo(3.6, -2.6); ctx.stroke();
  } else {
    // two halves along a jagged crack, pulled apart and tipped outwards
    const crack = [[0.5, -10], [-1.5, -5], [1.5, -1], [-1, 3], [0.8, 11]];
    for (const side of [-1, 1]) {
      ctx.save(); ctx.translate(side * 1.8, side * 0.4); ctx.rotate(side * 0.14);
      ctx.beginPath(); ctx.moveTo(side * 12, -12);
      for (const [cx, cy] of crack) ctx.lineTo(cx, cy);
      ctx.lineTo(side * 12, 12); ctx.closePath(); ctx.clip();
      face('#d9453a', '#6e1a14');
      ctx.restore();
    }
  }
  ctx.restore();
}
// where each rival's name was drawn this frame: a click or tap on it opens that rival's card (truce, or break it)
let LABEL_HITS = [];
function addLabelHit(side, sx, sy, text, size, above) {
  const w = text.length * size * 0.8, pad = TOUCH ? 10 : 4;
  let y0 = sy - size * (above ? 1.7 : 0.8) - pad, y1 = sy + size * 1.6 + pad;
  if (y1 - y0 < 44 && TOUCH) { const m = (y0 + y1) / 2; y0 = m - 22; y1 = m + 22; }
  LABEL_HITS.push({ side, x0: sx - w / 2 - size * 1.9 - pad, x1: sx + w / 2 + pad, y0, y1 });
}
function labelHit(x, y) {
  for (let k = LABEL_HITS.length - 1; k >= 0; k--) { const h = LABEL_HITS[k]; if (x >= h.x0 && x <= h.x1 && y >= h.y0 && y <= h.y1) return h.side; }
  return null;
}
function drawCountryLabels(z) {
  LABEL_HITS = [];
  if (z !== labelZ) { labelZ = z; labelZAt = performance.now(); }
  if (z < 0.15) return;
  const under = (who, people, sx, sy, size, color) => {   // the population, in smaller type under the name
    // the number changes nearly every tick: show a new one twice a second, so its image isn't redrawn 20 times a second
    const now = performance.now(), shown = POP_SHOWN.get(who);
    let txt = shown ? shown.txt : null;
    if (!shown || (now - shown.at > 500 && shown.n !== Math.floor(people))) {
      txt = `${fmtNum(people)} people`; POP_SHOWN.set(who, { txt, n: Math.floor(people), at: now });
    }
    const s2 = Math.max(10, size * 0.6);
    stampLabel(txt, 700, s2, 0, 3, color, sx, sy + size * 0.55 + s2 * 0.7);
  };
  for (const c of game.countries) {
    if (!c.alive || !c.tiles) continue;
    const span = Math.sqrt(c.tiles) * z;           // rough on-screen size of the country
    if (span < 18) continue;
    const [sx, sy0] = toScreen(c.lx, c.ly);
    const [text, size] = fitName(c.full, c.short, span > 140, clamp(span * 0.16, 11, 26));
    const sy = sy0 + (z < CFG.detailZoom ? 14 + size * 0.6 : z * 3.2);   // sit below the settlement at the centre
    const pc = c.player !== ME ? playerCol(c.player) : null;   // another player's country: their name over it, in their colour
    if (pc) { truceMark(sx - text.length * size * 0.4 - size * 0.9, sy - size * 0.1, size, truceMarkOf('p' + c.player)); addLabelHit('p' + c.player, sx, sy, text, size, true); }
    if (pc) stampLabel(playerName(c.player).toUpperCase(), 800, size * 0.7, 0.12, 4, `rgb(${pc.map(v => Math.round(v * 0.5 + 128)).join(',')})`, sx, sy - size * 1.05);
    stampLabel(text, 800, size, 0.12, 4, pc ? `rgb(${pc.map(v => Math.round(v * 0.4 + 150)).join(',')})` : c.id === game.active ? '#ffffff' : 'rgba(214,228,255,0.88)', sx, sy);
    under(c, c.people, sx, sy, size, '#f2c14e');
  }
  for (const n of game.nations) {
    if (!n.alive) continue;
    const span = Math.sqrt(n.tiles) * z;
    if (span < 18) {                               // too small for its name: just the shield (if any), which opens its card too
      const mk = n.tiles && truceMarkOf('n' + n.id);
      if (mk) { const [fx, fy] = toScreen(n.lx, n.ly); truceMark(fx, fy - 16, 12, mk); LABEL_HITS.push({ side: 'n' + n.id, x0: fx - 20, x1: fx + 20, y0: fy - 38, y1: fy + 4 }); }
      continue;
    }
    const [sx, sy0] = toScreen(n.lx, n.ly);
    const [text, size] = fitName(n.full, n.short, span > 160, clamp(span * 0.14, 10, 22));
    const sy = sy0 + (z < CFG.cityZoom ? 14 + size * 0.6 : 0);
    const [r, g, b] = n.col;
    stampLabel(text, 800, size, 0.12, 4, `rgb(${Math.min(255, r + 60)},${Math.min(255, g + 60)},${Math.min(255, b + 60)})`, sx, sy);
    truceMark(sx - text.length * size * 0.4 - size * 0.9, sy - size * 0.1, size, truceMarkOf('n' + n.id));
    addLabelHit('n' + n.id, sx, sy, text, size, false);
    under(n, n.people, sx, sy, size, 'rgba(255,255,255,0.85)');
  }
}

function nearestFrontier(tx, ty) {
  let best = null, bd = Infinity;
  for (const i of frontier) {
    const d = (i % W - tx) ** 2 + (((i / W) | 0) - ty) ** 2;
    if (d < bd) { bd = d; best = i; }
  }
  return best == null ? [tx, ty] : [best % W + 0.5, ((best / W) | 0) + 0.5];
}

