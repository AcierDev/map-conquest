'use strict';
// ---------- weapons: mortars (short range, quick) and missile silos (long range, slow, powered) ----------
const weaponOf = b => CFG.weapons[CFG.buildings[b.type].weapon];
const weaponsOf = () => game.buildings.filter(b => owner[b.i] && CFG.buildings[b.type].weapon);
// the weapons you aim yourself: missiles (F) and nuclear bombs (K). game.aimKind says which one you're aiming.
const AIMED = { missile: 'silo', nuke: 'nuke' };
const silosOf = (kind = game.aimKind || 'missile') => game.buildings.filter(b => isMine(b.i) && b.type === AIMED[kind]);
const anySilo = () => game.buildings.some(b => isMine(b.i) && (b.type === 'silo' || b.type === 'nuke'));
const tileDist = (i, x, y) => Math.hypot(i % W - x, ((i / W) | 0) - y);
const isRocketShot = w => w === 'missile' || w === 'nuke';   // climbs out of a silo and dives (see flight)
function setAiming(on, kind = 'missile') {
  const bld = AIMED[kind], def = CFG.buildings[bld];
  if (on && !silosOf(kind).length) {
    if (kind === 'nuke') return toast(isUnlocked('nuke') ? 'Build a nuclear silo first (Military tab), then press K to aim a nuclear bomb' : `Nuclear silos unlock at ${fmtNum(def.unlock)} people.`);
    return toast(isUnlocked('silo') ? 'Build a missile silo first: silos are the weapon you aim (mortars and turrets fire by themselves)' : `You aim missile silos, which unlock at ${def.unlock} people. Mortars and turrets fire by themselves.`);
  }
  game.aiming = on;
  if (on) game.aimKind = kind;
  if (on) {
    setTool(null); clearSelection();
    toast(kind === 'nuke' ? say('Aiming a NUCLEAR BOMB: click a target in range · K or Esc to stop', 'Aiming a NUCLEAR BOMB: tap a target, then tap it again to fire')
      : say('Aiming: click a target in range (or point at it and press Space) · F or Esc to stop', 'Aiming: drag the map to put the target under the crosshair, then press Fire'));
  }
  updateLaunchPad();
}
// Missiles aim from the middle of the screen: the crosshair stays put, you drag the map under it and press the
// red Fire button (or Space / Enter). Each launch goes through the same shared 'fire' command as a click did.
// The marks on the spots your missiles are flying to are drawn on your screen only (see drawMyTargets).
// That's on touch screens; on a computer the target follows the mouse instead (click, or Space, to fire).
function centreAim() { return TOUCH && game.aiming && (game.aimKind || 'missile') === 'missile'; }
// where the crosshair sits on screen: the middle, or on phones a little above it (the bottom of a phone is full of buttons)
const aimScreen = () => [cw / 2, TOUCH ? ch * 0.4 : ch / 2];
function aimCentre() { const [wx, wy] = toWorld(...aimScreen()); return { x: Math.floor(wx), y: Math.floor(wy) }; }
function launchState() {
  const c = aimCentre(), sh = shipAt(...aimScreen(), 1.6);
  if (sh) return { c, ok: true, inR: true, msg: `Warship ${sh.sn} in the crosshair: Fire leads it`, btn: 'Fire', ship: sh };
  if (!inb(c.x, c.y)) return { c, ok: false, inR: false, msg: 'Off the map', btn: 'Fire' };
  if (truceAt(idx(c.x, c.y), ME)) return { c, ok: false, inR: false, msg: `Truce with ${sideName(rivalAt(idx(c.x, c.y)))}: break it first to attack`, btn: 'Truce' };
  const { inR, ready } = pickWeapon(c.x, c.y, 'missile');
  if (!inR.length) return { c, ok: false, inR: false, msg: `Out of range: silos reach ${CFG.weapons.missile.range} tiles`, btn: 'Out of range' };
  const o = ready || inR[0], C = countryAt(o.b.i), cost = Object.entries(shotCost(o.Wp, o.b.i));
  const n = C ? Math.min(...cost.map(([r, k]) => Math.floor((C.res[r] || 0) / k))) : 0;
  if (!n) { const [r] = cost.find(([r, k]) => !C || (C.res[r] || 0) < k); return { c, ok: false, inR: true, msg: `Not enough ${r}: a missile costs ${cost.map(([r, k]) => k + ' ' + r).join(' + ')}`, btn: 'Fire' }; }
  if (!ready) return { c, ok: false, inR: true, msg: `Reloading: ${Math.ceil(Math.min(...inR.map(q => q.b.ready)) - game.time)} s`, btn: 'Reloading' };
  return { c, ok: true, inR: true, msg: `${Math.round(o.d)} tiles away · ${n} shot${n > 1 ? 's' : ''} left`, btn: 'Fire' };
}
function launchAim() {
  if (!centreAim()) return;
  const s = launchState(), b = $('launchbtn');
  b.classList.remove('hit'); void b.offsetWidth; b.classList.add('hit');
  if (!s.inR) return toast(s.msg);
  if (s.ship) return act({ t: 'fire', ship: s.ship.n, w: 'missile' });
  act({ t: 'fire', x: s.c.x, y: s.c.y, w: 'missile' });     // the silo's own checks say why if it can't fire
}
function updateLaunchPad() {
  const pad = $('launchpad'), on = centreAim();
  if (!pad) return;
  if (pad.hidden === on) pad.hidden = !on;
  if (!on) return;
  const s = launchState(), b = $('launchbtn'), note = pad.querySelector('.note');
  if (note.textContent !== s.msg) note.textContent = s.msg;
  note.classList.toggle('bad', !s.ok);
  if (b.textContent !== s.btn) b.textContent = s.btn;
  b.classList.toggle('off', !s.ok);
}
$('launchbtn').addEventListener('click', launchAim);
$('launchdone').addEventListener('click', () => setAiming(false));
// Where your missiles are about to land: a plain target on each spot, low-key so a barrage stays readable, and a
// number when more than one is on its way there (missiles aimed within a blast's reach of each other count together).
// Worked out from the missiles in the air, so it's the same however fast you fire, and drawn on your screen only.
function drawMyTargets(z) {
  const R = CFG.weapons.missile.radius, spots = [];
  for (const m of game.missiles) {
    if (m.done || m.ai >= 0 || m.w !== 'missile' || owner[idx(Math.floor(m.x0), Math.floor(m.y0))] !== ME + 1) continue;
    const sp = spots.find(q => Math.hypot(q.x - m.x1, q.y - m.y1) <= R);
    if (sp) sp.n++; else spots.push({ x: m.x1, y: m.y1, n: 1 });
  }
  const r = Math.max(9, (R + 0.5) * z * 0.8);
  for (const sp of spots) {
    const [sx, sy] = toScreen(sp.x, sp.y);
    if (sx < -r * 2 || sx > cw + r * 2 || sy < -r * 2 || sy > ch + r * 2) continue;
    ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(255,90,70,0.85)';
    ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(sx - r - 5, sy); ctx.lineTo(sx - r * 0.35, sy); ctx.moveTo(sx + r * 0.35, sy); ctx.lineTo(sx + r + 5, sy);
    ctx.moveTo(sx, sy - r - 5); ctx.lineTo(sx, sy - r * 0.35); ctx.moveTo(sx, sy + r * 0.35); ctx.lineTo(sx, sy + r + 5); ctx.stroke();
    if (sp.n < 2) continue;
    const txt = String(sp.n), bx = sx + r * 0.75, by = sy - r * 0.75;
    ctx.font = '700 12px system-ui, sans-serif'; const w = Math.max(18, ctx.measureText(txt).width + 10);
    ctx.fillStyle = '#e02424'; ctx.beginPath(); ctx.roundRect(bx - w / 2, by - 9, w, 18, 9); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(txt, bx, by + 0.5);
    ctx.textAlign = 'start'; ctx.textBaseline = 'alphabetic';
  }
}
// F / K: start aiming that weapon, switch to it, or stop if you're already aiming it
const toggleAim = kind => setAiming(!(game.aiming && (game.aimKind || 'missile') === kind), kind);
// which of your weapons would fire at a spot: the lightest one in range that's loaded
function pickWeapon(tx, ty, kind) {
  const inR = silosOf(kind).map(b => ({ b, Wp: weaponOf(b), d: tileDist(b.i, tx, ty) })).filter(o => o.d <= o.Wp.range)
    .sort((p, q) => p.Wp.range - q.Wp.range || p.d - q.d);
  return { inR, ready: inR.find(o => (o.b.ready || 0) <= game.time) };
}
// Air defense: a shot in the back half of its flight is knocked down by the other side's air defense, if one covers
// its target, is loaded and can pay. It bursts in the air and does nothing.
function tryIntercept(m) {
  if (CFG.weapons[m.w].noIntercept) return;
  const A = CFG.airDefense, byYou = m.ai < 0, tx = Math.floor(m.x1), ty = Math.floor(m.y1);
  for (const b of game.buildings) {
    if (b.type !== 'airdef' || (b.ready || 0) > game.time) continue;
    if (byYou ? !aiOf[b.i] : !owner[b.i]) continue;               // only the side being shot at defends
    if (tileDist(b.i, tx, ty) > A.range) continue;
    if (byYou) {
      const n = game.nations[aiOf[b.i] - 1];
      if ((n.iron || 0) < A.cost.iron) continue;
      n.iron -= A.cost.iron; b.rd = A.reload;
    } else {
      const C = countryAt(b.i);
      if (!C || C.res.iron < A.cost.iron) continue;
      C.res.iron -= A.cost.iron; b.rd = A.reload / Math.max(0.25, C.sat); b.stops = (b.stops || 0) + 1;
    }
    b.ready = game.time + b.rd;
    const f = flight(m, m.t), gx = f.x, gy = f.y;
    b.aim = [gx, gy]; b.fire = game.time;          // its launcher swings to face the shot
    const air = { s: f.s, H: f.H };                // how high up it was
    game.blasts.push({ x: gx, y: gy, t: 0, R: 0.4, life: 0.8, big: false, seed: (gx * 13 + gy * 7) | 0, air });
    game.tracers.push({ x0: b.i % W + 0.5, y0: ((b.i / W) | 0) + 0.5, x1: gx, y1: gy, air, t: 0 });
    floatText(gx, gy - 2.5, byYou ? 'Shot down' : 'Intercepted', byYou ? '#ff7a6b' : '#7bd389');
    m.done = true;
    return;
  }
}
// Your mortars pick their own targets: the nearest weapon or defense of a nation at war with you, or of a player you're
// at war with (either of you has pushed into the other's land, and no truce since), then its settlements.
// They hold fire below the iron reserve.
function yourMortars() {
  const Wp = CFG.weapons.shell;
  let theirs = null;
  for (const b of game.buildings) {
    if (b.type !== 'mortar' || !owner[b.i] || (b.ready || 0) > game.time) continue;
    const C = countryAt(b.i);
    if (!C || C.res.iron < Wp.cost.iron + CFG.mortarReserve) continue;
    theirs = theirs || game.buildings.filter(q => (isMilitary(q) || q.type === 'settlement') && (aiOf[q.i] ? game.nations[aiOf[q.i] - 1].hostile : !!owner[q.i]));
    const bx = b.i % W, by = (b.i / W) | 0;
    let tgt = null, best = Wp.range, city = null, bestC = Wp.range;
    for (const q of theirs) {
      if (aiOf[q.i] ? truceNP(aiOf[q.i] - 1, C.player) : owner[q.i] - 1 === C.player || !game.pwar[tkey('p' + C.player, 'p' + (owner[q.i] - 1))] || inTruce('p' + C.player, 'p' + (owner[q.i] - 1))) continue;   // a truce, or a player you're not at war with: hold fire
      const d = tileDist(q.i, bx, by);
      if (q.type === 'settlement') { if (d <= bestC && shellable(q)) { bestC = d; city = q; } }
      else if (d <= best) { best = d; tgt = q; }
    }
    tgt = tgt || city;
    if (!tgt) continue;
    C.res.iron -= Wp.cost.iron;
    b.rd = Wp.reload; b.ready = game.time + b.rd; b.shots = (b.shots || 0) + 1;
    launchShot(b, ...tileCenter(tgt.i), 'shell');
  }
}
// Gun turrets: each one guns down the soldiers of one enemy push at a time whose front (the ground it took in its last
// step) is within its range, paying a little iron per soldier. Yours shoot nations' waves, and other players' pushes
// that have been taking your land; a nation's shoot any player's push. A truce holds their fire.
const turLv = b => CFG.turret.levels[Math.min(b.lvl || 0, CFG.turret.levels.length - 1)];
const turretRange = b => turLv(b).range;
// is a push's front within R tiles of (bx, by)?
function frontNear(w, bx, by, R) {
  const R2 = R * R;
  if (w.hit) for (const i of w.hit) { const dx = i % W + 0.5 - bx, dy = ((i / W) | 0) + 0.5 - by; if (dx * dx + dy * dy <= R2) return true; }
  return w.lx != null && (w.lx - bx) ** 2 + (w.ly - by) ** 2 <= R2;
}
function gunStep(dt) {
  const T = CFG.turret;
  for (const b of game.buildings) {
    if (b.type !== 'turret') continue;
    const bx = b.i % W + 0.5, by = ((b.i / W) | 0) + 0.5, L = turLv(b);
    const P = owner[b.i] ? owner[b.i] - 1 : null, k = aiOf[b.i] ? aiOf[b.i] - 1 : null;
    if (P == null && k == null) continue;
    let tgt = null;
    if (P != null) for (const w of game.raids) {
      if (w.done || w.budget <= 0 || truceNP(w.n, P)) continue;
      if (frontNear(w, bx, by, L.range)) { tgt = w; break; }
    }
    if (!tgt) for (const w of game.pushes) {
      if (w.done || w.budget <= 0) continue;
      const wp = liveCountry(w.country)?.player;
      if (wp == null) continue;
      if (P != null ? wp === P || !(w.vs && w.vs.includes(P)) || inTruce('p' + wp, 'p' + P) : truceNP(k, wp)) continue;
      if (frontNear(w, bx, by, L.range)) { tgt = w; break; }
    }
    if (!tgt) continue;
    const kill = Math.min(tgt.budget, L.kills * dt), cost = kill * T.iron;
    if (P != null) { const C = countryAt(b.i); if (!C || C.res.iron < cost) continue; C.res.iron -= cost; b.killed = (b.killed || 0) + kill; }
    else { const n = game.nations[k]; if (!n.alive || (n.iron || 0) < cost) continue; n.iron -= cost; }
    tgt.budget -= kill;
    // one number a second: the soldiers this turret shot in that second (-50 a gun turret, -100 heavy, -1000 fortress)
    if (b.fire == null || game.time - b.fire > 0.5) { b.acc = 0; b.accT = game.time; }   // (a new burst starts its own count)
    b.fire = game.time; b.aim = [tgt.lx ?? bx, tgt.ly ?? by];
    b.acc = (b.acc || 0) + kill;
    if (game.time - (b.accT ?? game.time) >= 1 - 1e-6 || tgt.budget <= 0) {
      if (tgt.lx != null && b.acc >= 1) floatText(tgt.lx, tgt.ly - 1.2, `-${Math.round(b.acc)}`, P != null ? '#7bd389' : '#ff7a6b');
      b.acc = 0; b.accT = game.time;
    }
  }
}
// ground within reach of a turret of the side that holds tile i: attackers take `slow` x as long to take it
// (guns = the turrets, gathered once per step)
const turretsNow = () => game.buildings.filter(b => b.type === 'turret');
function underGuns(i, guns) {
  const side = aiOf[i] ? -aiOf[i] : owner[i];
  if (!side) return false;
  const x = i % W + 0.5, y = ((i / W) | 0) + 0.5;
  for (const b of guns) {
    if ((aiOf[b.i] ? -aiOf[b.i] : owner[b.i]) !== side) continue;
    const R = turretRange(b);
    if ((b.i % W + 0.5 - x) ** 2 + (((b.i / W) | 0) + 0.5 - y) ** 2 <= R * R) return true;
  }
  return false;
}
// raise a gun turret one level, paid by its country (iron, and uranium for a fortress)
function upgradeTurret(b) {
  const c = countryAt(b.i), lv = b.lvl || 0, nx = CFG.turret.levels[lv + 1];
  if (!c || b.type !== 'turret') return;
  if (!nx) return toast(`A ${turLv(b).name.toLowerCase()} is as strong as a turret gets`);
  if (peakOf(PID) < nx.unlock) return toast(`${nx.name}s unlock at ${fmtNum(nx.unlock)} people`);
  if (missingFor(nx.cost, c)) return askFor(c, nx.cost, `${nx.name} upgrade`, tileCenter(b.i));
  for (const [r, n] of Object.entries(nx.cost)) c.res[r] -= n;
  noteSpend(c, nx.cost);
  b.lvl = lv + 1; b.bump = game.time;
  const [x, y] = tileCenter(b.i);
  ringBurst(x, y, nx.range, '#f2c14e');
  floatText(x, y - 2, `Now a ${nx.name}: ${nx.kills} soldiers a second, ${nx.range} tiles`, '#f2c14e');
}
function launchShot(b, x1, y1, w, nation = null) {
  const Wp = CFG.weapons[w], [x0, y0] = tileCenter(b.i);
  b.aim = [x1, y1]; b.fire = game.time;            // a mortar's tube swings to face it (drawDefence)
  game.missiles.push({ x0, y0, x1, y1, t: 0, dur: Math.max(Wp.minDur || 0.6, Math.hypot(x1 - x0, y1 - y0) / Wp.speed), w, ai: nation ? nation.id : -1 });
  // the launch kicks up smoke round the launcher: a big billow under a missile, a puff from a mortar's tube
  const big = isRocketShot(w), n = big ? (w === 'nuke' ? 24 : 12) : 4, seed = (x0 * 31 + y0 * 17 + game.time * 7) | 0;
  for (let j = 0; j < n; j++) {
    const a = hash2(seed, j, 71) * Math.PI * 2, v = (big ? 0.9 : 0.5) * (0.4 + hash2(seed, j, 72));
    addSmoke(x0, y0, 0, 0, big, { vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7, life: big ? 3 : 1.4, size: big ? 1.8 : 1, rise: big ? 4 : 6 });
  }
}
// Where a shot is `t` (0..1) of the way through its flight: the spot on the ground under it (x, y), how far up its arc
// it is (s: 0 on the ground, 1 at the top) and how high the top is (H, in tiles).
// A mortar shell is lobbed: steady across the ground, up and down a parabola. A missile climbs straight up out of its
// silo, slowly at first, turns over at the top, then dives onto its target, fastest at the end.
function flight(m, t) {
  const Wp = CFG.weapons[m.w], dist = Math.hypot(m.x1 - m.x0, m.y1 - m.y0);
  let p = t, s = 4 * t * (1 - t);
  if (isRocketShot(m.w)) {
    const u = Math.pow(t, 1.5), v = 1 - u;          // a cubic curve: up from the silo, over, then steeply down
    p = 3 * v * u * u * 0.75 + 3 * v * v * u * 0.02 + u * u * u;
    s = 3 * v * u * (v + u) * 1.25 / 0.9375;
  }
  return { x: lerp(m.x0, m.x1, p), y: lerp(m.y0, m.y1, p), s, H: Math.max(isRocketShot(m.w) ? 6 : 3, dist * Wp.arc) };
}
// Smoke: puffs left in the air along a shot's flight, kicked up by a launch, and hanging over a blast.
// They sit where they were left (drifting by vx, vy tiles a second and rising `rise` px a second), grow and fade.
function addSmoke(x, y, s, H, big, o = {}) {
  if (game.smoke.length > 900) return;
  game.smoke.push({ x, y, s, H, big, t: 0, life: o.life || (big ? 2.2 : 0.9), size: o.size || 1, vx: o.vx || 0, vy: o.vy || 0,
    rise: o.rise || 3, hot: o.hot || 0, dark: o.dark || 0, seed: Math.random() * 6.283 });
}
function fireMissile(tx, ty, kind = 'missile') {
  if (!AIMED[kind]) return;
  if (inb(tx, ty) && truceAt(idx(tx, ty), PID)) return toast(`You have a truce with ${sideName(rivalAt(idx(tx, ty), PID))}: break it first to attack`);
  const { inR, ready } = pickWeapon(tx, ty, kind);
  if (!inR.length) return toast(`Out of range: ${CFG.buildings[AIMED[kind]].name.toLowerCase()}s reach ${CFG.weapons[kind].range} tiles`);
  if (!ready) return toast(`Reloading: ${Math.ceil(Math.min(...inR.map(o => o.b.ready)) - game.time)}s`);
  const s = ready.b, Wp = ready.Wp, C = countryAt(s.i), price = shotCost(Wp, s.i), miss = missingFor(price, C);
  if (miss) return askFor(C, price, Wp.name.toLowerCase(), tileCenter(s.i));   // trains and ships bring it in, storage room or not
  for (const [r, n] of Object.entries(price)) C.res[r] -= n;
  // a powered weapon reloads slower when its country is short of power
  s.rd = Wp.reload / (CFG.buildings[s.type].use ? Math.max(0.25, C.sat) : 1);
  s.ready = game.time + s.rd; s.shots = (s.shots || 0) + 1;
  launchShot(s, tx + 0.5, ty + 0.5, CFG.buildings[s.type].weapon);
  if (kind === 'nuke') toast(`Nuclear bomb launched from ${C.short}!`, { alert: true, at: [tx + 0.5, ty + 0.5] });
}
// Demolish one of your own buildings (hold right-click on it): it just breaks, nothing comes back
function demolish(b) {
  const x = b.i % W + 0.5, y = ((b.i / W) | 0) + 0.5, name = CFG.buildings[b.type].name;
  removeBuilding(b.i);
  recomputeBuildings();                            // a city gone: less housing (its people crowd out), a cabin gone: no more wood
  game.blasts.push({ x, y, t: 0, R: 1.1, life: 0.8, big: false, seed: (x * 31 + y * 17) | 0 });
  floatText(x, y - 0.6, `${name} demolished`, '#ff9a8a');
  if (PID === ME && inspected === b) inspect(null);
}
function removeBuilding(i) {
  const b = buildingAt(i);
  if (!b) return;
  building[i] = 0;
  game.buildings.splice(game.buildings.indexOf(b), 1);
  for (const arr of [game.stations, game.ports, game.selection]) { const k = arr.indexOf(i); if (k >= 0) arr.splice(k, 1); }
  // a rail line or sea lane that loses one end goes back to being a road: a new station (port) built near
  // the lost one, in the same country, lays it again along the same way to the end that still stands
  const C = countryAt(i);
  for (const L of game.links) if ((L.a === i || L.b === i) && (L.kind === 'rail' || L.kind === 'sea') && C) {
    const keep = L.a === i ? L.b : L.a;
    if (keep !== i && building[keep]) game.routes.push({ kind: L.kind === 'rail' ? 'truck' : 'boat', home: keep, colony: C.id, path: L.a === i ? [...L.path].reverse() : [...L.path] });
  }
  game.links = game.links.filter(L => L.a !== i && L.b !== i);
}
const everyone = () => game.countries.reduce((a, c) => a + (c.alive ? c.people : 0), 0) + game.nations.reduce((a, n) => a + n.people, 0);
// A city that is captured loses whoever still lives there (taking its land meant fighting them all first): they come
// off its old owner's total, and it starts empty for its new owner, whose people move in as it has room.
function loseSettlement(i) {
  const b = buildingAt(i);
  if (!b || b.type !== 'settlement') return;
  hurtCity(b, b.pop || 0);
  b.pop = 0; b.up = cityLevel(b);                  // it keeps its level
}
// What one blast sets off (a nuked fusion plant, a warship it destroys) goes off after it, in order: see later().
let boomQ = null;
const later = fn => (boomQ ? boomQ.push(fn) : fn());
function explode(x, y, m) {
  const was = boomQ; boomQ = [];
  try { explodeOnce(x, y, m); } finally { const q = boomQ; boomQ = was; for (const fn of q) fn(); }
}
function explodeOnce(x, y, m) {
  const Wp = CFG.weapons[m.w], R = Wp.radius, cx = Math.floor(x), cy = Math.floor(y), before = everyone();
  const foe = m.ai >= 0 ? game.nations[m.ai] : null;
  const hit = new Map();                           // nation or country -> tiles hit
  let wrecked = 0, damaged = 0, citiesGone = 0;
  const reach = Wp.wipe ? blastReach(R) : Math.ceil(R);
  for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) {
    if (!(Wp.wipe ? inBlast(cx, cy, R, dx, dy) : dx * dx + dy * dy <= R * R + 0.5) || !inb(cx + dx, cy + dy)) continue;
    const i = idx(cx + dx, cy + dy);
    if (building[i] && Wp.wipe) {                  // a nuclear bomb: everything here is gone, cities and their people too
      const b = buildingAt(i);
      if (b.type === 'settlement') { hurtCity(b, b.pop || 0); citiesGone++; } else wrecked++;
      if (b.type === 'fusion' && m.w === 'nuke') { const [fx, fy] = tileCenter(i); later(() => fusionBlast(fx, fy, 'A nuked fusion plant went up in a')); }
      removeBuilding(i);
    } else if (building[i]) {
      const b = buildingAt(i);
      if (b.type === 'settlement') damageCity(b, Wp.kill, Wp.hpHit || 0);   // never destroyed: it loses hit points and people
      else {
        b.dmg = (b.dmg || 0) + Wp.damage;
        b.hitFx = game.time;                       // it shudders where it stands
        if (b.dmg >= hpOf(b)) { removeBuilding(i); wrecked++; } else damaged++;
      }
    }
    const who = nationAt(i) || countryAt(i);
    if (who) hit.set(who, (hit.get(who) || 0) + 1);
  }
  if (!foe && !Wp.noBlame) for (const who of hit.keys()) if (who.col) provoke(who, owner[idx(Math.floor(m.x0), Math.floor(m.y0))] - 1);   // you shelled a nation: that's war
  // a warship over the world (landed or flying low) caught in it: a nuke or fusion blast destroys it, a missile damages it
  let caught = 0;
  for (const f of game.flights) {
    if (!f.ship || f.done || f.over !== FLY_HOME || Math.hypot(f.x - x, f.y - y) > R + 1) continue;
    caught++;
    if (Wp.wipe) later(() => shipDies(f, m.w === 'fusion' ? 'was caught in a fusion blast' : 'was hit by a nuclear bomb'));
    else if (m.w === 'missile') shipHit(f, 'missile');
  }
  let lost = 0;                                    // expeditions caught in the blast are gone
  for (const e of game.expeditions) {
    if (e.done || (Wp.wipe ? !inBlast(cx, cy, R, Math.floor(e.x) - cx, Math.floor(e.y) - cy) : Math.hypot(e.x - x, e.y - y) > R + 0.8)) continue;
    e.done = true; lost += Math.floor(e.n);
    if (game.driving === e) game.driving = null;
    tell(e.player ?? 0, foe ? `Your expedition was destroyed by ${foe.full}!` : 'Your expedition was caught in the blast.', { alert: true, at: [e.x, e.y] });
  }
  if (Wp.wipe) {                                   // soldiers caught in it: an attack whose front is in the blast is wiped out
    for (const w of [...game.raids, ...game.pushes]) {
      if (w.done || w.lx == null || !inBlast(cx, cy, R, Math.floor(w.lx) - cx, Math.floor(w.ly) - cy)) continue;
      lost += Math.floor(w.budget || 0); w.budget = 0; w.done = true;
    }
  }
  recomputeBuildings();                            // lost settlements: nations lose the people who lived there
  const waste = Wp.wipe ? falloutLand(cx, cy, R) : null;   // a nuclear bomb: the land is no one's, and scarred for good
  const killed = Math.round(before - everyone()) + lost;
  if (Wp.wipe) {
    nukeBlast(x, y, R);
    const parts = [`${fmtNum(killed)} killed`];
    if (citiesGone) parts.push(`${citiesGone} cit${citiesGone === 1 ? 'y' : 'ies'} wiped out`);
    if (wrecked) parts.push(`${wrecked} building${wrecked === 1 ? '' : 's'} destroyed`);
    if (waste.taken) parts.push(`${fmtNum(waste.taken)} tiles of land lost`);
    if (waste.deps) parts.push(`${waste.deps} resource tile${waste.deps === 1 ? '' : 's'} destroyed`);
    floatText(x, y - R - 2, parts.join(' · '), '#ffd36b');
    if (m.w === 'fusion') asPlayer(SYS, () => toast(`${m.lead ? m.lead + ' ' : ''}FUSION BLAST: ${parts.join(', ')}.`, { alert: true, at: [x, y] }));
    else if (!caught) toast(`Nuclear blast: ${parts.join(', ')}.`, { alert: true, at: [x, y] });   // (a warship caught in it: its fusion blast says it all)
    return;
  }
  const big = m.w === 'missile';
  game.blasts.push({ x, y, t: 0, R, life: big ? 2 : 1.2, big, seed: (x * 31 + y * 17) | 0, debris: true });
  game.scorch.push({ x, y, R, t: 0 });
  // dark smoke that hangs over the crater and climbs slowly after the fire is out
  for (let j = 0; j < (big ? 14 : 5); j++) {
    const a = Math.random() * Math.PI * 2, d = Math.random() * R * 0.7;
    addSmoke(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.7, 0, 0, big,
      { life: (big ? 4.5 : 2.6) * (0.7 + Math.random() * 0.5), size: big ? 2.6 : 1.5, rise: big ? 9 : 6, dark: 1,
        vx: Math.cos(a) * 0.25, vy: Math.sin(a) * 0.15 });
  }
  const parts = [];
  if (killed) parts.push(`${killed} killed`);
  if (wrecked) parts.push(`${wrecked} building${wrecked === 1 ? '' : 's'} destroyed`);
  if (damaged) parts.push(`${damaged} damaged`);
  if (parts.length) floatText(x, y - R - 1.5, parts.join(' · '), '#ff7a6b');
}

function floatText(x, y, text, color, space = false) { game.floats.push({ x, y, text, color, t: 0, space }); }
const floatSpace = (x, y, text, color) => floatText(x, y, text, color, true);   // over a rocket or station
// A nuclear blast, drawing only: a huge fireball and shockwave, a white flash over the whole screen, a mushroom
// cloud of smoke climbing out of it, and a scorched, glowing crater that fades slowly (see drawFallout).
function nukeBlast(x, y, R) {
  game.blasts.push({ x, y, t: 0, R, life: 3.5, big: true, nuke: true, seed: (x * 31 + y * 17) | 0, debris: true });
  game.blasts.push({ x, y, t: 0, R: R * 0.55, life: 2.2, big: true, seed: (x * 13 + y * 7) | 0 });
  game.scorch.push({ x, y, R: R * 1.05, t: 0 });
  game.fallout = game.fallout || [];
  game.fallout.push({ x, y, R, t: 0 });
  game.flash = Math.max(game.flash || 0, 1);
  // (the mushroom cloud, its dust skirt and shockwave are drawn from game.fallout: see drawMushroom)
}

// ---------- nuked wasteland: what a nuclear bomb leaves behind, for good ----------
// The ground a nuclear bomb blasts: a ragged blotch about R tiles across (from 0.7 to 1.25 of R, lumpy, with a frayed
// edge), not a neat circle. dx, dy are tiles from where it hit (cx, cy). The same on every screen and after loading:
// it comes only from cx, cy and R, through hash2 and vnoise (whole numbers and plain arithmetic, no sin or sqrt).
const blastReach = R => Math.ceil(R * 1.25 + 1.5);   // no tile further than this is ever in it
function inBlast(cx, cy, R, dx, dy) {
  const s = Math.imul(cx | 0, 7919) ^ Math.imul(cy | 0, 104729), x = cx + dx, y = cy + dy;
  const n = vnoise(x / 3.2, y / 3.2, s) * 0.6 + vnoise(x / 1.6, y / 1.6, s + 1) * 0.4;   // big lobes, smaller bites
  const lump = Math.min(1, Math.max(0, (n - 0.5) * 2.2 + 0.5));
  const r = R * (0.7 + 0.55 * lump) + (hash2(x, y, s + 2) - 0.5) * 2.2;   // and a frayed, tile-by-tile edge
  return dx * dx + dy * dy <= r * r + 0.5;
}
// Mark the land in the blast (inBlast) around (cx, cy) as nuked and take its deposits off the map. Safe to run again on the same spot
// (loading a save, joining a shared world). Returns the land tiles inside, how many were newly nuked, and how many
// deposit tiles went.
function scarLand(cx, cy, R) {
  const tiles = [];
  let fresh = 0, deps = 0;
  const reach = blastReach(R);
  for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) {
    if (!inBlast(cx, cy, R, dx, dy) || !inb(cx + dx, cy + dy)) continue;
    const i = idx(cx + dx, cy + dy);
    if (!isLand(i)) continue;
    tiles.push(i);
    if (!nuked[i]) { nuked[i] = 1; fresh++; }
    if (depositOf[i] >= 0) { depositOf[i] = -1; deps++; }
  }
  for (const d of deposits) {                      // what's left of a deposit the blast cut into (maybe nothing)
    if (!d.tiles.some(t => nuked[t])) continue;
    d.tiles = d.tiles.filter(t => !nuked[t]);
    if (d.tiles.length) {
      d.cx = d.tiles.reduce((a, t) => a + (t % W), 0) / d.tiles.length;
      d.cy = d.tiles.reduce((a, t) => a + ((t / W) | 0), 0) / d.tiles.length;
    }
  }
  return { tiles, fresh, deps };
}
// A nuclear bomb went off: the land it hit is no one's now (players' and nations' alike), so anyone can claim it
// again, at the price of mountains. Runs on every screen of a shared world, like the blast. Returns how many owned
// tiles were lost and how many deposit tiles went.
function falloutLand(cx, cy, R) {
  (game.nuked || (game.nuked = [])).push([cx, cy, R]);
  const { tiles, deps } = scarLand(cx, cy, R);
  let taken = 0;
  for (const i of tiles) {
    if (owner[i]) { owner[i] = 0; countryOf[i] = -1; game.ownedCount--; taken++; }
    if (aiOf[i]) { aiOf[i] = 0; taken++; }
  }
  rebuildFrontiers();
  for (const i of tiles) {                         // the blasted land and the new borders around it
    const x = i % W, y = (i / W) | 0;
    paintTerr(i);
    for (const [dx, dy] of DIRS4) {
      if (!inb(x + dx, y + dy)) continue;
      const n = idx(x + dx, y + dy);
      if (owner[n] || aiOf[n]) paintTerr(n);
    }
  }
  scanNationTiles(); buildFronts(); recomputeNations();
  recomputeNetwork();                              // a country cut in two splits; one with no land left is gone
  game.landDirty = game.bldDirty = true;
  paintCrater(cx, cy, R);
  return { taken, deps };
}
// unowned land touching players' land (where pushes go), and players' tiles touching another player's
function rebuildFrontiers() {
  frontier.clear(); pfront.clear();
  for (let t = 0; t < N; t++) {
    if (!owner[t]) continue;
    const x = t % W, y = (t / W) | 0;
    for (const [dx, dy] of DIRS4) {
      if (!inb(x + dx, y + dy)) continue;
      const n = idx(x + dx, y + dy);
      if (!owner[n] && isLand(n)) frontier.add(n);
      else if (owner[n] && owner[n] !== owner[t]) pfront.add(t);
    }
  }
}
// the colour of nuked ground: charred grey-brown, flecked here and there with sickly green
const wasteCol = (x, y) => (hash2(x, y, SEED + 21) < 0.06 ? [118, 142, 64]
  : mix([50, 46, 42], [86, 76, 64], hash2(x, y, SEED + 22)));
// repaint the nuked tiles around (cx, cy) on the terrain image (paintTerrain does the same for the whole map)
function paintCrater(cx, cy, R) {
  const r = blastReach(R), x0 = Math.max(0, cx - r), y0 = Math.max(0, cy - r), x1 = Math.min(W - 1, cx + r), y1 = Math.min(H - 1, cy + r);
  if (!terrainCanvas.width || x1 < x0 || y1 < y0) return;   // (not painted yet: paintTerrain will draw them)
  const g = terrainCanvas.getContext('2d'), w = x1 - x0 + 1, img = g.getImageData(x0, y0, w, y1 - y0 + 1), d = img.data;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if (!nuked[idx(x, y)]) continue;
    const c = wasteCol(x, y), j = (hash2(x, y, SEED + 9) - 0.5) * 10, o = ((y - y0) * w + (x - x0)) * 4;
    d[o] = c[0] + j; d[o + 1] = c[1] + j; d[o + 2] = c[2] + j; d[o + 3] = 255;
  }
  g.putImageData(img, x0, y0);
}
// put back every crater in game.nuked: after loading a save, or joining a shared world (whose snapshot carries
// game.nuked and the tile owners, but not this screen's own terrain and deposit list)
function scarCraters() {
  let fresh = 0;
  for (const [x, y, R] of game.nuked || []) fresh += scarLand(x, y, R).fresh;
  if (fresh) for (const [x, y, R] of game.nuked) paintCrater(x, y, R);
  for (const [x, y, R] of game.boiled || []) boilSea(x, y, R, true);
}

// ---------- little effects: buildings popping up, rings, freshly claimed land glowing ----------
// Drawing only: none of this is saved, and none of it changes the game.
const easeOutBack = t => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2; };
// how big to draw a building right now: it pops up when built, bounces when its settlement grows, shudders when hit
function popScale(b) {
  let s = 1;
  if (b.born != null) { const t = (game.time - b.born) / 0.45; if (t >= 1) b.born = null; else s *= 0.15 + 0.85 * easeOutBack(Math.max(0, t)); }
  if (b.bump != null) { const t = (game.time - b.bump) / 0.6; if (t >= 1) b.bump = null; else s *= 1 + 0.22 * Math.sin(Math.max(0, t) * Math.PI) * (1 - t); }
  if (b.hitFx != null) { const t = (game.time - b.hitFx) / 0.4; if (t >= 1) b.hitFx = null; else s *= 1 + 0.1 * Math.sin(Math.max(0, t) * 38) * (1 - t); }
  return s;
}
// a ring that grows and fades where something happened (a building put down, a settlement growing up)
const burstFx = [];
function ringBurst(x, y, R, col) { if (burstFx.length < 60) burstFx.push({ x, y, R, col, t0: game.time }); }
function drawRingFx(z) {
  for (let j = burstFx.length - 1; j >= 0; j--) {
    const r = burstFx[j], t = (game.time - r.t0) / 0.6;
    if (t >= 1) { burstFx.splice(j, 1); continue; }
    if (t < 0) continue;
    const [sx, sy] = toScreen(r.x, r.y), e = 1 - (1 - t) ** 3;
    ctx.globalAlpha = (1 - t) * 0.9;
    ctx.strokeStyle = r.col; ctx.lineWidth = 1 + 3 * (1 - t);
    ctx.beginPath(); ctx.arc(sx, sy, Math.max(6, r.R * z) * (0.35 + 0.65 * e), 0, Math.PI * 2); ctx.stroke();
  }
  ctx.globalAlpha = 1;
}
// the name of the city whose card is open over it, and the land it protects. From City up the name is coloured
// by how much of its powered housing has power: blue all of it, gold some, grey none.
function drawCityLevels(z) {
  const b = inspected;
  if (!b || b.type !== 'settlement' || !owner[b.i] || z < CFG.cityZoom * 0.5) return;
  reachRing(b.i, 'rgba(242,193,78,0.85)', z, [6, 6], zoneOf(b));
  const [sx, sy] = toScreen(b.i % W + 0.5, ((b.i / W) | 0) + 0.5);
  const f = poweredShare(countryAt(b.i)), pow = poweredHousing(cityLevel(b)) > 0;
  const col = !pow || f >= 0.995 ? '#8fd3ff' : f > 0.02 ? '#f2c14e' : '#8a93a3';
  pill(sx, sy - Math.max(18, z * 2.6), cityName(b), { fg: col, border: col, size: 11, bold: 800 });
}
// you built something: it pops up out of a puff of dust with a gold ring
function popIn(i) {
  const b = buildingAt(i);
  if (!b) return;
  b.born = game.time;
  const [x, y] = tileCenter(i);
  ringBurst(x, y, 1.8, '#f2c14e');
  for (let j = 0; j < 6; j++) {
    const a = j / 6 * Math.PI * 2 + Math.random() * 0.6;
    addSmoke(x, y + 0.3, 0, 0, false, { vx: Math.cos(a) * 0.7, vy: Math.sin(a) * 0.45, life: 0.8, size: 0.7, rise: 1.5 });
  }
}
// land you just claimed glows for a moment and fades into your colour: a ring buffer of (tile, time)
const CLAIM_FX = 8192, claimI = new Int32Array(CLAIM_FX), claimT = new Float64Array(CLAIM_FX);
let claimHead = 0, claimLen = 0;
function noteClaim(i) {
  claimI[claimHead] = i; claimT[claimHead] = game.time;
  claimHead = (claimHead + 1) % CLAIM_FX;
  if (claimLen < CLAIM_FX) claimLen++;
}
function drawClaimFlash(z, x0, y0, x1, y1) {
  const LIFE = 1.1, s = Math.max(z, 1.5);
  ctx.fillStyle = '#d8ecff';
  let k = 0;
  for (; k < claimLen; k++) {
    const j = (claimHead - 1 - k + CLAIM_FX) % CLAIM_FX, age = game.time - claimT[j];
    if (age > LIFE) break;                         // newest first: everything after this is older still
    const i = claimI[j], x = i % W, y = (i / W) | 0;
    if (x < x0 || x > x1 || y < y0 || y > y1 || age < 0) continue;
    const [sx, sy] = toScreen(x, y);
    ctx.globalAlpha = 0.75 * (1 - age / LIFE) ** 2;
    ctx.fillRect(sx, sy, s, s);
  }
  claimLen = k;                                    // forget the faded ones
  ctx.globalAlpha = 1;
}

// ---------- what each collector is doing ----------
// A cabin, camp or rig's own share of its country's output: the tiles it works times the yield, slowed by too few
// people (cabins, camps) or too little power (rigs). An AI nation's collectors just work.
function outputOf(b) {
  if (!HARVESTS[b.type] || !b.work) return null;
  const c = owner[b.i] ? game.countries[countryOf[b.i]] : null, out = {};
  const k = !c ? 1 : POWERED(b.type) ? CFG.power.rigMult * (c.sat ?? 1) : (c.staff ?? 1);
  for (const t of DEP_TYPES) if (b.work[t]) out[DEP_RES[t]] = b.work[t] * CFG.prodPerTile[t] * k;
  return out;
}
const isFull = (c, r) => !!(c && c.store && !(c.res[r] < c.store[r] - 0.01));   // no room left for any more of it
// how hard its crew is going, 0..1: 0 when there's nobody, no power, nothing to work, or nowhere left to put it
function effortOf(b) {
  if (!b.work || !tilesWorked(b.work)) return 0;
  if (!owner[b.i]) return 1;
  const c = game.countries[countryOf[b.i]], out = outputOf(b);
  if (!Object.keys(out).some(r => !isFull(c, r))) return 0;     // storage full: they down tools
  return POWERED(b.type) ? (c.sat ?? 1) : (c.staff ?? 1);
}
// The hover card for a building: what it is and what it's doing right now. [html, bad]
function buildingCard(b) {
  const def = CFG.buildings[b.type], foe = nationAt(b.i), c = owner[b.i] ? game.countries[countryOf[b.i]] : null;
  const rows = [`<div class="t">${def.name}${foe ? ` · ${foe.full}` : ''}</div>`], line = (cls, s) => rows.push(`<div class="${cls}">${s}</div>`);
  let bad = false;
  const verb = { cabin: 'Chopping', camp: 'Mining', rig: 'Drilling' }[b.type];
  if (verb) {
    const tiles = DEP_TYPES.filter(k => b.work && b.work[k]).map(k => `${b.work[k]} ${k}`).join(', ');
    if (!tiles) { line('r', 'Nothing in reach to work'); bad = true; }
    else {
      line('d', `${verb} ${tiles} tile${tiles === '1 forest' || tiles === '1 stone' || tiles === '1 iron' ? '' : 's'}`);
      const out = outputOf(b);
      for (const r in out) {
        const full = isFull(c, r);
        line(full ? 'r' : 'g', full ? `${r}: storage full, nothing coming in` : `+${out[r].toFixed(2)} ${r} / sec`);
        if (full) bad = true;
      }
      if (c && b.type !== 'rig') {
        if (c.staff < 0.999) { line('r', `Short of people: working at ${Math.round(c.staff * 100)}%`); bad = true; }
        else line('d', `${def.workers} of ${c.short}'s people at work here`);
      }
      if (c && b.type === 'rig') {
        if (c.sat < 0.999) { line('r', `Short of power: running at ${Math.round(c.sat * 100)}%`); bad = true; }
        else line('d', `Fully powered · ${def.use} MW`);
      }
    }
  } else if (b.type === 'burner' && c && c.mw) {
    const per = c.pw.burners ? c.mw.burn / c.pw.burners : 0, load = per / CFG.power.burnerWood;
    if (per > 0.001) {
      line('g', `Burning ${per.toFixed(2)} wood / sec for ${(load * def.gen).toFixed(1)} MW`);
      line('d', `Running at ${Math.round(load * 100)}%`);
    } else if (c.res.wood < 1 && c.mw.need > c.mw.gen) { line('r', 'Out of wood: the fire is out'); bad = true; }
    else line('d', 'Idle: nothing needs its power right now');
  } else if (b.type === 'solar') line('g', `Making ${def.gen} MW from the sun, for free`);
  else if (def.desc) line('d', def.desc.split('. ')[0] + '.');
  return [rows.join(''), bad];
}
// "+2 wood" popping up over the tile a collector works, each time it has brought in a few more
const RES_COLOR = { wood: '#e0a96d', stone: '#d6dade', iron: '#ef9a6a' };
const pops = [], popAcc = new WeakMap();
function stepPops(dt) {
  for (const p of pops) p.t += dt;
  while (pops.length && pops[0].t > 1.6) pops.shift();
  for (const b of game.buildings) {
    if (!b.spots || !owner[b.i] || !HARVESTS[b.type]) continue;
    const c = game.countries[countryOf[b.i]], out = outputOf(b);
    let acc = popAcc.get(b);
    if (!acc) popAcc.set(b, acc = {});
    for (const r in out) {
      if (!c.store || isFull(c, r)) continue;         // full (or before the first tick): nothing is coming in
      const step = Math.max(1, Math.round(out[r] * 2.5));   // a pop every two or three seconds, whatever the rate
      acc[r] = (acc[r] || Math.random() * step) + out[r] * dt;   // start part-way, so neighbours don't pop together
      if (acc[r] >= step) {
        acc[r] -= step;
        const t = b.spots[0] ?? b.i;
        if (pops.length < 240) pops.push({ x: t % W + 0.5, y: ((t / W) | 0) + 0.1, text: `+${step} ${r}`, color: RES_COLOR[r], t: 0 });
      }
    }
  }
}
function drawPops(z) {
  if (z < CFG.cityZoom) return;
  ctx.font = `800 ${clamp(z * 0.2, 10, 22)}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(14,18,26,0.85)';
  for (const p of pops) {
    const [sx, sy] = toScreen(p.x, p.y);
    if (sx < -40 || sy < -40 || sx > cw + 40 || sy > ch + 40) continue;
    const y = sy - p.t * z * 0.55 - 4;
    ctx.globalAlpha = clamp(Math.min(p.t * 8, (1.6 - p.t) * 2.5), 0, 1);
    ctx.strokeText(p.text, sx, y); ctx.fillStyle = p.color; ctx.fillText(p.text, sx, y);
  }
  ctx.globalAlpha = 1; ctx.textAlign = 'left';
}

// A worker out on the nearest tile a cabin or camp works: a lumberjack swinging an axe into a tree, a miner
// bringing a pickaxe down on rock. Slow wind-up, fast strike, chips flying off on the hit. Fewer people means a
// slower swing; nobody, or full storage, and the tool rests. A rig (powered) shakes its tile with dust instead.
const SWING = { cabin: 1.15, camp: 0.95 };
function drawWorkers(b, z) {
  const spots = b.spots;
  if (!spots || spots[0] === undefined) return;
  const effort = effortOf(b), bx = b.i % W, by = (b.i / W) | 0;
  if (POWERED(b.type)) {                           // no workers: dust kicked up off the worked tiles (silver off helium-3)
    const dust = b.type === 'extractor' ? '214,222,240' : '150,128,100';
    if (effort <= 0) return;
    for (const t of spots) {
      if (t === undefined) continue;
      const [sx, sy] = toScreen(t % W + 0.5, ((t / W) | 0) + 0.7), u = z / 16;
      for (let k = 0; k < 4; k++) {
        const f = (game.time * 0.9 * effort + k / 4 + hash2(t, k, 76)) % 1, s = u * (1.5 + f * 3);
        ctx.fillStyle = `rgba(${dust},${0.55 * (1 - f)})`;
        ctx.fillRect(sx + (hash2(t, k, 77) - 0.5) * z * 0.6 + f * u * 3 - s / 2, sy - f * z * 0.4 - s / 2, s, s);
      }
    }
    return;
  }
  const u = Math.max(1, z / 14), cabin = b.type === 'cabin';
  spots.forEach((t, w) => {
    if (t === undefined || (w === 1 && tilesWorked(b.work) < 4)) return;
    const tx = t % W, ty = (t / W) | 0, face = tx > bx || (tx === bx && ty > by) ? 1 : -1;   // face the tile, away from home
    const [fx, fy] = toScreen(tx + 0.5 - face * 0.1, ty + 0.8);                                    // feet: out at the tree or rock
    const iron = depositOf[t] >= 0 && deposits[depositOf[t]].type === 'iron';
    const period = SWING[b.type] / Math.max(0.35, effort), v = hash2(t, w, 78);
    const p = effort > 0 ? (game.time / period + v) % 1 : 0.9;
    // tool angle (0 = straight ahead, negative = raised back over the head)
    const a = p < 0.62 ? -0.3 - 2.0 * Math.sin(p / 0.62 * Math.PI / 2)           // wind up
      : p < 0.72 ? -2.3 + 3.2 * ((p - 0.62) / 0.1)                                // strike
      : 0.9 - 1.2 * ((p - 0.72) / 0.28);                                           // lift back off
    ctx.save();
    ctx.translate(Math.round(fx), Math.round(fy)); ctx.scale(face, 1);
    const R = (x, y, w2, h, c) => { ctx.fillStyle = c; ctx.fillRect(x * u, y * u, w2 * u, h * u); };
    R(-2.5, 0, 5, 1, 'rgba(0,0,0,0.25)');                                       // shadow
    R(-1.5, -3, 1, 3, '#3a3f4a'); R(0.5, -3, 1, 3, '#3a3f4a');                  // legs
    R(-1.5, -7, 3, 4, cabin ? '#b8433a' : '#3f6ea8');                           // shirt: lumberjack red, miner blue
    if (cabin) R(-1.5, -5, 3, 1, '#7a2a24');                                    // plaid stripe
    R(-1, -9, 2, 2, '#f0c08a');                                                 // head
    if (cabin) R(-1.2, -10, 2.4, 1, '#5a3a22'); else R(-1.5, -10, 3, 1.2, '#f2c14e');   // cap / hard hat
    // the tool, swung from the shoulder
    ctx.save(); ctx.translate(0.5 * u, -6.5 * u); ctx.rotate(a);
    R(0, -0.4, 6, 0.8, '#8a5a34');                                              // handle
    if (cabin) { R(5, -2, 1.6, 2.4, '#c9ced6'); R(5, -2, 1.6, 0.6, '#eef2f8'); }   // axe head
    else { R(5.2, -2.6, 0.9, 5.2, '#9aa3ad'); R(5.2, -2.6, 0.9, 0.8, '#d6dade'); } // pick head
    ctx.restore();
    // chips flying off the hit
    if (effort > 0 && p >= 0.72 && p < 0.95) {
      const q = (p - 0.72) / 0.23, ix = 6 * u, iy = -3 * u, cyc = Math.floor(game.time / period + v);
      for (let k = 0; k < 5; k++) {
        const h1 = hash2(cyc, k, 79 + w), h2 = hash2(k, cyc, 80 + w);
        const cx = ix + (h1 - 0.25) * 9 * u * q, cy = iy - (2 + h2 * 4) * u * q + 9 * u * q * q;
        const col = cabin ? (k % 2 ? '#d9a066' : '#8a5a3c') : iron && k < 2 ? '#ffd166' : k % 2 ? '#b8bdc2' : '#7d848c';
        ctx.globalAlpha = 1 - q * 0.6;
        R(cx / u - 0.5, cy / u - 0.5, k < 2 && !cabin && iron ? 0.8 : 1.1, k < 2 && !cabin && iron ? 0.8 : 1.1, col);
      }
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  });
}

