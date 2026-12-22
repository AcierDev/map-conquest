'use strict';
/*
 * Map Conquest home page: a little living settlement in the background (loggers chop the forest, miners break stone,
 * both carry it home, and the town grows), the menu (start a game, join a game) and the list of live games.
 * Every game is hosted from its player's browser, so every game that's open shows up under Join a game.
 *
 * Live games: every hosted game's tab announces itself in a shared lobby room (prototype/mp.js, lobbyAnnounce) every
 * few seconds, through the same Trystero / Nostr relays the shared worlds use. This page sits in that room and lists
 * whoever it hears; a game that stops announcing (its host closed the tab) drops off after 15 s.
 */

// ====================================================================== the scene
const cv = document.getElementById('scene');
const ctx = cv.getContext('2d');
const lo = document.createElement('canvas');           // the pixel-art buffer, scaled up crisp onto the page
const g = lo.getContext('2d');
const touch = matchMedia('(pointer: coarse)').matches;
let popTop = 0, sceneItems = [];
if (touch) {
  // Let the compositor scale the village. Only the floating text needs a sharp overlay.
  lo.className = 'village';
  cv.before(lo);
}
let S = 3, W = 300, H = 180, GY = 140, DPR = 1;

const rnd = (a, b) => a + Math.random() * (b - a);
const ri = (a, b) => Math.floor(rnd(a, b + 1));
let seedState = 1234567;
const srand = () => ((seedState = (seedState * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);

// world things (in buffer pixels; laid out again on resize)
let trees = [], rocks = [], houses = [], workers = [], clouds = [], birds = [], smoke = [], floaters = [], sparks = [], chips = [];
let hills = [], mountains = [];
let site = null, town = { x: 150 }, forest = { x0: 20, x1: 90 }, quarry = { x0: 210, x1: 270 }, pile = { wood: 0, stone: 0 };
const res = { wood: 0, stone: 0, people: 12 };
let built = 3;                                          // houses standing (the rest go up as wood and stone come in)

function layout() {
  DPR = Math.min(2, window.devicePixelRatio || 1);
  const w = innerWidth, h = innerHeight;
  S = Math.max(2, Math.min(Math.floor(h / 135), Math.floor(w / (w < 520 ? 118 : 210))));   // (phones: bigger pixels, so the village isn't tiny)
  W = Math.ceil(w / S); H = Math.ceil(h / S);
  lo.width = W; lo.height = H;
  GY = H - Math.max(20, Math.min(40, Math.round(H * 0.15)));
  if (touch) {
    lo.style.width = W * S + 'px'; lo.style.height = H * S + 'px';
    popTop = Math.max(0, GY - 50) * S;  // highest tree, rise of the text and icon margin
    cv.style.top = popTop + 'px'; cv.style.height = (h - popTop) + 'px';
  }
  cv.width = Math.round(w * DPR); cv.height = Math.round((h - popTop) * DPR);

  const narrow = W < 240;
  town.x = Math.round(W * 0.5);
  forest = { x0: 4, x1: Math.round(W * (narrow ? 0.27 : 0.3)) };
  quarry = { x0: Math.round(W * (narrow ? 0.74 : 0.72)), x1: W - 6 };

  seedState = 99;
  mountains = [];
  for (let x = -20; x < W + 40; x += ri(26, 46)) mountains.push({ x, w: ri(50, 90), h: ri(28, 52), snow: srand() < 0.6 });
  hills = [];
  for (let x = -10; x < W + 30; x += ri(18, 34)) hills.push({ x, w: ri(40, 70), h: ri(10, 20) });

  trees = [];
  for (let x = forest.x0 + 3; x < forest.x1; x += ri(6, 10)) trees.push({ x: x + ri(-1, 1), y: GY + ri(-2, 3), h: ri(14, 22), shake: 0, wood: ri(2, 4), stump: 0 });
  trees.sort((a, b) => a.y - b.y);
  rocks = [];
  for (let x = quarry.x0 + 2; x < quarry.x1 - 4; x += ri(7, 11)) rocks.push({ x, y: GY + ri(-2, 3), r: ri(4, 7), shake: 0, peb: ri(0, 2) ? 0 : ri(0, 1) ? 1 : -1 });
  rocks.sort((a, b) => a.y - b.y);

  // the town: a hall in the middle, houses around it (built ones stand; the others wait for wood and stone)
  const slots = [-14, 14, -28, 28, -42, 42, -56, 56, -70, 70].filter(d => town.x + d > forest.x1 + 8 && town.x + d < quarry.x0 - 8);
  houses = slots.map((d, k) => ({ x: town.x + d, y: GY - 1 + (k % 2 ? 1 : 0), w: ri(10, 13), h: ri(7, 10), roof: ['#b5482f', '#8f3d2b', '#c2622f', '#7b4a8c'][k % 4], up: k < built ? 1 : 0, chim: srand() < 0.7 }));
  pile = { x: town.x - 6 };

  // the piles at the edge of the forest and the quarry, where the gatherers' work waits for the carriers
  site = { wood: { x: forest.x1 + 4, n: 3 }, stone: { x: quarry.x0 - 5, n: 3 } };
  workers = [];
  // gatherers: always at work in the forest and the quarry, never leave it
  const gW = Math.max(2, Math.min(4, Math.round((forest.x1 - forest.x0) / 24))), gS = Math.max(2, Math.min(4, Math.round((quarry.x1 - quarry.x0) / 22)));
  const spread = (list, n) => { n = Math.min(n, list.length); return Array.from({ length: n }, (_, k) => list[Math.floor((k + 0.5) * list.length / n)]); };
  spread(trees, gW).forEach((tg, k) => workers.push(gatherer('wood', k, tg)));
  spread(rocks, gS).forEach((tg, k) => workers.push(gatherer('stone', k, tg)));
  // carriers: walk the road between the piles and the town, all the time
  const nC = W < 200 ? 1 : 2;
  for (const job of ['wood', 'stone']) for (let k = 0; k < nC; k++) {
    const wk = newWorker(job, k + 1);
    wk.role = 'carry';
    const from = site[job].x, f = (k + 0.5) / nC;
    wk.x = from + (pile.x - from) * f;
    if (k % 2) { wk.state = 'out'; wk.goal = from; } else { wk.state = 'back'; wk.carry = true; }
    workers.push(wk);
  }

  if (!clouds.length) for (let k = 0; k < 6; k++) clouds.push({ x: rnd(0, W), y: rnd(8, GY * 0.45), w: ri(18, 40), v: rnd(1.5, 4) });
  sceneItems = groundOrder();
}

function gatherer(job, k, tg) {
  const wk = newWorker(job, k);
  wk.role = 'gather'; wk.target = tg; tg.busy = true;
  wk.dir = k % 2 ? -1 : 1;
  wk.x = tg.x - (job === 'wood' ? 4 : tg.r + 2) * wk.dir;
  wk.state = 'work'; wk.swing = rnd(0, 3); wk.hits = ri(0, 2);
  return wk;
}
const SHIRTS = { wood: ['#3f7d3a', '#2f6aa8', '#8a4a2a'], stone: ['#6b6f86', '#9a5a2a', '#3a4d7a'] };
function newWorker(job, k) {
  return { job, x: town.x + rnd(-8, 8), y: GY + ri(1, 4), state: 'home', t: rnd(0, 2), dir: 1, step: 0, carry: false, target: null,
    shirt: SHIRTS[job][k % 3], speed: rnd(14, 19) };
}

// ---------------------------------------------------------------------- simulation
function pickTarget(wk) {
  if (wk.job === 'wood') {
    const ok = trees.filter(t => !t.stump && !t.busy);
    return ok.length ? ok[ri(0, ok.length - 1)] : null;
  }
  const ok = rocks.filter(r => !r.busy);
  return ok.length ? ok[ri(0, ok.length - 1)] : null;
}

function update(dt) {
  for (const wk of workers) {
    wk.t -= dt;
    if (wk.role === 'gather') {                     // chop / mine forever; every sixth blow brings in a piece
      const before = Math.floor(wk.swing);
      wk.swing += dt * 2.4;
      if (Math.floor(wk.swing) !== before) {
        hit(wk);
        if (++wk.hits % 6 === 0) collect(wk);
      }
      continue;
    }
    // carriers: out to the pile, a moment to pick up, back to town with it
    if (wk.state === 'pick') {
      if (wk.t > 0) continue;
      wk.carry = true; wk.state = 'back';
      continue;
    }
    if (wk.state === 'home') {
      if (wk.t > 0) continue;
      wk.state = 'out'; wk.goal = site[wk.job].x + rnd(-2, 2);
    }
    const goal = wk.state === 'out' ? wk.goal : pile.x + (wk.job === 'wood' ? -2 : 4);
    const d = goal - wk.x;
    wk.dir = Math.sign(d) || wk.dir;
    const mv = Math.min(Math.abs(d), wk.speed * dt * (wk.carry ? 0.8 : 1));
    wk.x += Math.sign(d) * mv;
    wk.step += mv;
    if (Math.abs(d) < 0.5) {
      if (wk.state === 'out') {
        const pl = site[wk.job];
        if (pl.n > 0) { pl.n--; wk.state = 'pick'; wk.t = 0.5; }
        else { wk.state = 'home'; wk.t = 0.6; wk.goal = pl.x; }   // nothing ready yet: wait by the pile
      } else deliver(wk);
    }
  }
  for (const t of trees) {
    t.shake = Math.max(0, t.shake - dt * 3);
    if (t.stump && (t.stump -= dt) <= 0) { t.stump = 0; t.wood = ri(2, 4); t.grow = 0; }
    if (t.grow != null && t.grow < 1) t.grow = Math.min(1, t.grow + dt * 0.5);
  }
  for (const r of rocks) r.shake = Math.max(0, r.shake - dt * 4);
  for (const h of houses) if (h.up > 0 && h.up < 1) h.up = Math.min(1, h.up + dt * 0.6);

  for (const c of clouds) { c.x += c.v * dt; if (c.x > W + 10) { c.x = -c.w - rnd(0, 30); c.y = rnd(8, GY * 0.45); } }
  if (Math.random() < dt * 0.08 && birds.length < 6) {
    const y = rnd(14, GY * 0.5);
    for (let k = 0; k < ri(2, 4); k++) birds.push({ x: -8 - k * 7, y: y + k * 3 * (k % 2 ? 1 : -1), v: rnd(16, 20), p: rnd(0, 6) });
  }
  for (const b of birds) { b.x += b.v * dt; b.p += dt * 9; }
  birds = birds.filter(b => b.x < W + 10);

  for (const h of houses) if (h.up >= 1 && h.chim && Math.random() < dt * 1.6) smoke.push({ x: h.x + 3, y: h.y - h.h - 5, a: 1, r: 1 });
  if (Math.random() < dt * 2) smoke.push({ x: town.x + 1, y: GY - 23, a: 1, r: 1 });
  for (const s of smoke) { s.y -= dt * 6; s.x += dt * 3; s.a -= dt * 0.35; s.r += dt * 0.9; }
  smoke = smoke.filter(s => s.a > 0);
  for (const s of sparks) { s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 80 * dt; s.a -= dt * 2.5; }
  sparks = sparks.filter(s => s.a > 0);
  for (const f of floaters) f.t += dt;
  floaters = floaters.filter(f => f.t < 1.6);
}

function hit(wk) {
  const tg = wk.target;
  tg.shake = 1;
  const x = tg.x - 1 * wk.dir, y = wk.job === 'wood' ? GY - 4 : tg.y - tg.r;
  const col = wk.job === 'wood' ? '#d9a35e' : '#ffe9a0';
  for (let k = 0; k < (wk.job === 'wood' ? 3 : 4); k++) sparks.push({ x, y, vx: rnd(-25, 25), vy: rnd(-45, -15), a: 1, col });
}

// a gatherer's blow brings in a piece: "+1" and the resource's icon float up off the tree, like the game's harvest pops
const RES_COLOR = { wood: '#e0a96d', stone: '#d6dade' };
// the same icons as the game's top bar (a stack of logs for wood, a rock for stone)
const RES_ICON = { wood: 'log', stone: 'rock' };
const ICONS = {};
for (const k of ['log', 'rock']) { ICONS[k] = new Image(); ICONS[k].src = `prototype/sprites/${k}.png`; }
function collect(wk) {
  const tg = wk.target, pl = site[wk.job];
  pl.n = Math.min(12, pl.n + 1);
  const top = wk.job === 'wood' ? tg.y - tg.h - 2 : tg.y - tg.r * 1.6 - 2;
  if (floaters.length < 30) floaters.push({ x: tg.x + rnd(-1.5, 1.5), y: top, t: 0, text: '+1', icon: RES_ICON[wk.job], col: RES_COLOR[wk.job] });
}
function deliver(wk) {
  wk.carry = false; wk.state = 'home'; wk.t = rnd(0.2, 0.6);
  res[wk.job] += 1;
  // a house goes up every 6 wood and 4 stone, and moves people in
  const next = houses.find(h => !h.up);
  if (next && res.wood >= built * 6 && res.stone >= built * 4) {
    next.up = 0.01; built++;
    setTimeout(() => { res.people += 4; floaters.push({ x: next.x, y: GY - 20, t: 0, text: '+4 people', col: '#9fd0ff' }); }, 1600);
  }
}

// ---------------------------------------------------------------------- drawing (buffer pixels)
const R = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };

function drawSky() {
  const sk = g.createLinearGradient(0, 0, 0, GY);
  sk.addColorStop(0, '#22204a'); sk.addColorStop(0.45, '#5b3f78'); sk.addColorStop(0.78, '#d0707a'); sk.addColorStop(1, '#f6b36a');
  g.fillStyle = sk; g.fillRect(0, 0, W, GY + 2);
  // a few stars up top
  seedState = 7;
  for (let k = 0; k < W / 6; k++) { const x = srand() * W, y = srand() * GY * 0.35; if (srand() < 0.5 + 0.5 * Math.sin(now * 1.5 + k)) R(x, y, 1, 1, 'rgba(255,240,220,0.7)'); }
  // the low sun
  const sx = Math.round(W * 0.78), sy = Math.round(GY - 30);
  g.fillStyle = 'rgba(255,214,140,0.25)'; g.beginPath(); g.arc(sx, sy, 18, 0, 7); g.fill();
  g.fillStyle = '#ffd98a'; g.beginPath(); g.arc(sx, sy, 11, 0, 7); g.fill();
  g.fillStyle = '#fff1c2'; g.beginPath(); g.arc(sx - 2, sy - 2, 6, 0, 7); g.fill();
}

function drawBack() {
  for (const m of mountains) {
    g.fillStyle = '#4a3366';
    g.beginPath(); g.moveTo(m.x, GY - 6); g.lineTo(m.x + m.w / 2, GY - 6 - m.h); g.lineTo(m.x + m.w, GY - 6); g.fill();
    g.fillStyle = '#5a3f78';
    g.beginPath(); g.moveTo(m.x + m.w / 2, GY - 6 - m.h); g.lineTo(m.x + m.w, GY - 6); g.lineTo(m.x + m.w * 0.62, GY - 6); g.fill();
    if (m.snow) { g.fillStyle = '#f3d8e6'; g.beginPath(); g.moveTo(m.x + m.w / 2, GY - 6 - m.h); g.lineTo(m.x + m.w / 2 + 7, GY - 6 - m.h + 9); g.lineTo(m.x + m.w / 2 + 2, GY - 6 - m.h + 7); g.lineTo(m.x + m.w / 2 - 2, GY - 6 - m.h + 10); g.lineTo(m.x + m.w / 2 - 7, GY - 6 - m.h + 9); g.fill(); }
  }
  for (const c of clouds) {
    R(c.x, c.y, c.w, 4, 'rgba(255,214,200,0.55)');
    R(c.x + 4, c.y - 3, c.w - 10, 3, 'rgba(255,226,212,0.6)');
    R(c.x + c.w * 0.3, c.y - 5, c.w * 0.3, 2, 'rgba(255,236,224,0.6)');
  }
  for (const b of birds) { const up = Math.sin(b.p) > 0; R(b.x, b.y, 1, 1, '#2a1d3d'); R(b.x - 2, b.y + (up ? -1 : 1), 2, 1, '#2a1d3d'); R(b.x + 1, b.y + (up ? -1 : 1), 2, 1, '#2a1d3d'); }
  for (const h of hills) { g.fillStyle = '#2f6a45'; g.beginPath(); g.ellipse(h.x + h.w / 2, GY, h.w / 2, h.h, 0, Math.PI, 0); g.fill(); }
}

function drawGround() {
  R(0, GY, W, H - GY, '#4f8f3a');
  R(0, GY, W, 2, '#7fc251');
  R(0, GY + 2, W, 1, '#69ad45');
  seedState = 3;
  for (let k = 0; k < W / 3; k++) { const x = srand() * W, y = GY + 3 + srand() * (H - GY - 3); R(x, y, 1, 1, srand() < 0.5 ? '#5fa344' : '#447d32'); }
  // the dirt road between the forest, the town and the quarry
  R(forest.x0, GY + 4, quarry.x1 - forest.x0, 3, '#a7814f');
  R(forest.x0, GY + 4, quarry.x1 - forest.x0, 1, '#c09862');
  R(0, GY + 12, W, H, '#3f7a2f');
  R(0, GY + 12, W, 1, '#4a8a36');
}

function drawTree(t) {
  if (t.stump) { R(t.x - 1, t.y - 2, 3, 2, '#6b4424'); R(t.x - 1, t.y - 2, 3, 1, '#c99a62'); return; }
  const s = t.grow != null && t.grow < 1 ? 0.3 + 0.7 * t.grow : 1;
  const h = Math.round(t.h * s), sh = t.shake ? Math.round(Math.sin(now * 40) * t.shake * 1.2) : 0;
  R(t.x - 1, t.y - 4, 2, 4, '#6b4424');
  for (let k = 0; k < 3; k++) {                    // three stacked layers of pine
    const ly = t.y - 3 - k * h * 0.28, lw = (7 - k * 2) * s + 1, lh = h * 0.42;
    g.fillStyle = k === 0 ? '#1f5a32' : k === 1 ? '#277040' : '#30854c';
    g.beginPath(); g.moveTo(t.x - lw + sh * (k + 1) * 0.5, ly); g.lineTo(t.x + sh * (k + 1) * 0.6, ly - lh); g.lineTo(t.x + lw + sh * (k + 1) * 0.5, ly); g.fill();
    R(t.x + sh * (k + 1) * 0.6 - 1, ly - lh * 0.6, 1, 2, '#58b06a');
  }
}

// A boulder the way the game draws its rocks, seen from the side: a dark outline, a bright face up and to the left,
// darker faces to the right and underneath, a shadow on the grass, and now and then a smaller stone beside it.
// Painted pixel by pixel once, into a little picture of its own, then just placed each frame.
const ROCK = { line: '#3e4348', hi: '#c2c8cd', lit: '#9aa1a8', mid: '#7b8289', dark: '#5f666d', shadow: 'rgba(0,0,0,0.22)' };
function rockSprite(r) {
  if (r.spr) return r.spr;
  const big = { dx: 0, w: r.r, h: Math.round(r.r * 1.35) };
  const parts = r.peb ? [{ dx: r.peb * (r.r + 1), w: Math.max(2, Math.round(r.r * 0.5)), h: Math.max(3, Math.round(r.r * 0.8)) }, big] : [big];
  const PW = r.r * 4 + 8, PH = big.h + 3, ox = PW / 2, oy = big.h + 1;   // (ox, oy): the rock's foot in the picture
  const c = document.createElement('canvas'); c.width = PW; c.height = PH;
  const q = c.getContext('2d'), P = (x, y, col) => { q.fillStyle = col; q.fillRect(ox + x, oy + y, 1, 1); };
  for (const p of parts) for (let x = -p.w - 1; x <= p.w + 2; x++) P(p.dx + x, 0, ROCK.shadow);   // shadow, off to the right
  for (const p of parts) {
    // inside: rounded on top, squarer at the foot so it sits flat on the ground
    const inside = (x, y) => {
      const nx = Math.abs((x + 0.5) / p.w), ny = (y + 0.5 - p.h / 2) / (p.h / 2), e = ny > 0 ? 2.2 : 4;
      return nx ** e + Math.abs(ny) ** e <= 1.02;
    };
    for (let y = 0; y < p.h; y++) for (let x = -p.w; x < p.w; x++) {
      if (!inside(x, y)) continue;
      const nx = (x + 0.5) / p.w, ny = (y + 0.5 - p.h / 2) / (p.h / 2);
      const edge = !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1);
      const col = edge ? ROCK.line : ny - nx > 0.35 ? ROCK.hi : nx > 0.45 ? ROCK.dark : ny < -0.35 ? ROCK.mid : ROCK.lit;
      P(p.dx + x, -1 - y, col);
    }
  }
  r.spr = { c, ox, oy };
  return r.spr;
}
function drawRock(r) {
  const sh = r.shake ? Math.round(Math.sin(now * 50) * r.shake) : 0, s = rockSprite(r);
  g.drawImage(s.c, Math.round(r.x + sh - s.ox), Math.round(r.y - s.oy));
}

function drawHouse(h) {
  if (!h.up) {                                       // a marked plot waiting for materials
    R(h.x - h.w / 2, h.y - 1, h.w, 1, '#8a6a42');
    R(h.x - h.w / 2, h.y - 3, 1, 3, '#8a6a42'); R(h.x + h.w / 2 - 1, h.y - 3, 1, 3, '#8a6a42');
    return;
  }
  const u = h.up < 1 ? h.up : 1, hh = Math.round(h.h * u), x = Math.round(h.x - h.w / 2), y = h.y;
  R(x, y - hh, h.w, hh, '#e6cfa0');
  R(x, y - hh, 1, hh, '#c8ad7c');
  R(x + h.w - 1, y - hh, 1, hh, '#b99c6c');
  if (u >= 1) {
    R(x + 2, y - 4, 2, 4, '#5a3a22');                   // door
    const lit = Math.sin(now * 0.7 + h.x) > -0.6;
    R(x + h.w - 5, y - h.h + 2, 3, 2, lit ? '#ffd36b' : '#6d5a44');   // window
    g.fillStyle = h.roof;
    g.beginPath(); g.moveTo(x - 2, y - h.h); g.lineTo(h.x, y - h.h - 6); g.lineTo(x + h.w + 2, y - h.h); g.fill();
    R(x - 2, y - h.h, h.w + 4, 1, 'rgba(0,0,0,0.25)');
    if (h.chim) R(x + 2, y - h.h - 5, 2, 4, '#7a5a4a');
  } else {                                          // going up: scaffolding
    R(x - 1, y - h.h, 1, h.h, '#a07a4a'); R(x + h.w, y - h.h, 1, h.h, '#a07a4a'); R(x - 1, y - h.h, h.w + 2, 1, '#a07a4a');
  }
}

function drawHall() {
  const x = town.x, y = GY;
  R(x - 9, y - 16, 18, 16, '#d9bf8c');
  R(x - 9, y - 16, 2, 16, '#b8a072');
  R(x - 2, y - 6, 4, 6, '#4a2e1a');
  R(x - 6, y - 12, 3, 3, '#ffd36b'); R(x + 3, y - 12, 3, 3, '#ffd36b');
  g.fillStyle = '#a8432e';
  g.beginPath(); g.moveTo(x - 12, y - 16); g.lineTo(x, y - 25); g.lineTo(x + 12, y - 16); g.fill();
  R(x - 12, y - 16, 24, 1, '#6e2a1c');
  // the flag on top, waving
  R(x, y - 37, 1, 13, '#3a2a1c');
  for (let k = 0; k < 7; k++) R(x + 1 + k, y - 37 + Math.round(Math.sin(now * 5 - k * 0.8) * 0.8), 1, 4, k % 2 ? '#2f7de1' : '#3a8bf0');
}

function drawPiles() {
  // the wood and stone piles beside the hall grow as things are brought in
  const nw = Math.min(10, Math.ceil(res.wood / 3)), ns = Math.min(9, Math.ceil(res.stone / 3));
  const wx = pile.x - 18;
  for (let k = 0; k < nw; k++) { const row = k < 4 ? 0 : k < 7 ? 1 : k < 9 ? 2 : 3, col = row === 0 ? k : row === 1 ? k - 4 : row === 2 ? k - 7 : 0; R(wx + col * 3 + row * 1.5, GY - 2 - row * 2, 3, 2, '#8a5a2b'); R(wx + col * 3 + row * 1.5 + 2, GY - 2 - row * 2, 1, 2, '#d39d5e'); }
  const sx = town.x + 13;
  for (let k = 0; k < ns; k++) { const row = k < 4 ? 0 : k < 7 ? 1 : 2, col = row === 0 ? k : row === 1 ? k - 4 : k - 7; R(sx + col * 3 + row * 1.5, GY - 2 - row * 2, 3, 2, '#8d8ba0'); R(sx + col * 3 + row * 1.5, GY - 2 - row * 2, 1, 1, '#c2c0d4'); }
}

function drawSitePiles() {
  const w = site.wood, st = site.stone;
  for (let k = 0; k < Math.min(w.n, 8); k++) { const row = k < 4 ? 0 : k < 7 ? 1 : 2, col = row === 0 ? k : row === 1 ? k - 4 : 0; const x = w.x - 5 + col * 3 + row * 1.5, y = GY + 3 - row * 2; R(x, y, 3, 2, '#8a5a2b'); R(x + 2, y, 1, 2, '#d39d5e'); }
  for (let k = 0; k < Math.min(st.n, 8); k++) { const row = k < 4 ? 0 : k < 7 ? 1 : 2, col = row === 0 ? k : row === 1 ? k - 4 : 0; const x = st.x - 5 + col * 3 + row * 1.5, y = GY + 3 - row * 2; R(x, y, 3, 2, '#8d8ba0'); R(x, y, 1, 1, '#c2c0d4'); }
}
function drawWorker(wk) {
  const x = Math.round(wk.x), y = Math.round(wk.y), walking = wk.state === 'out' || wk.state === 'back';
  const leg = walking ? (Math.floor(wk.step / 2) % 2) : 0;
  R(x - 1, y - 2, 1, 2, '#3a2a22'); R(x + 1, y - 2, 1, 2, '#3a2a22');   // legs
  if (leg) R(x - 1 + wk.dir, y - 1, 1, 1, '#3a2a22');
  R(x - 1, y - 5, 3, 3, wk.shirt);                                       // body
  R(x - 1, y - 7, 3, 2, '#f0c79a');                                      // head
  R(x - 1, y - 8, 3, 1, wk.job === 'wood' ? '#c23b2b' : '#e8b62c');      // cap
  if (wk.carry) {
    if (wk.job === 'wood') { R(x - 3, y - 10, 7, 2, '#8a5a2b'); R(x + 3, y - 10, 1, 2, '#d39d5e'); }
    else { R(x - 1, y - 11, 3, 3, '#8d8ba0'); R(x - 1, y - 11, 1, 1, '#c2c0d4'); }
  } else if (wk.state === 'work') {                                      // the axe or pick, swinging
    const ph = wk.swing % 1, up = ph < 0.55;
    const hx = x + wk.dir * 2, hy = y - 5;
    if (up) { R(hx, hy - 4, 1, 4, '#7a5a3a'); R(hx - (wk.job === 'wood' ? 0 : 1), hy - 5, wk.job === 'wood' ? 2 : 3, 1, '#c8c8d8'); }
    else { R(hx, hy, 3 * wk.dir, 1, '#7a5a3a'); R(hx + 3 * wk.dir, hy - 1, 1, wk.job === 'wood' ? 2 : 3, '#c8c8d8'); }
  } else {
    R(x + wk.dir * 2, y - 5, 1, 4, '#7a5a3a');                          // tool held by their side
  }
}

// Workers move horizontally, so the back-to-front order only changes on resize.
function groundOrder() {
  const items = [];
  for (const t of trees) items.push([t.y, () => drawTree(t)]);
  for (const r of rocks) items.push([r.y, () => drawRock(r)]);
  for (const h of houses) items.push([h.y - 0.5, () => drawHouse(h)]);
  items.push([GY - 0.2, drawHall], [GY - 0.1, drawPiles], [GY + 2.9, drawSitePiles]);
  for (const w of workers) items.push([w.y + 0.1, () => drawWorker(w)]);
  return items.sort((a, b) => a[0] - b[0]).map(item => item[1]);
}
let now = 0;
function draw() {
  drawSky();
  drawBack();
  drawGround();
  for (const paint of sceneItems) paint();
  for (const s of smoke) { g.fillStyle = `rgba(230,220,230,${s.a * 0.55})`; g.fillRect(Math.round(s.x - s.r / 2), Math.round(s.y - s.r / 2), Math.ceil(s.r), Math.ceil(s.r)); }
  for (const s of sparks) R(s.x, s.y, 1, 1, s.col);

  ctx.imageSmoothingEnabled = false;
  if (touch) ctx.clearRect(0, 0, cv.width, cv.height);
  else ctx.drawImage(lo, 0, 0, W * S * DPR, H * S * DPR);
  // the harvest pops ("+1 wood"), drawn at full resolution so the text stays sharp: they pop in, rise and fade
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  const fs = Math.max(11, Math.min(20, 3.6 * S)) * DPR;
  for (const f of floaters) {
    const pop = f.t < 0.2 ? 0.6 + 0.4 * (f.t / 0.2) : 1;
    ctx.font = `800 ${Math.round(fs * pop)}px system-ui, 'Segoe UI', sans-serif`;
    ctx.globalAlpha = Math.max(0, Math.min(1, Math.min(f.t * 8, (1.6 - f.t) * 2.5)));
    const img = f.icon && ICONS[f.icon], ic = img && img.complete && img.naturalWidth ? Math.round(fs * pop * 1.8) : 0;   // the icon after the "+1"
    const tw = ctx.measureText(f.text).width, gap = ic ? 2 * DPR : 0, half = (tw + gap + ic) / 2 + 4 * DPR;
    const x = Math.max(half, Math.min(cv.width - half, f.x * S * DPR)), y = ((f.y - f.t * 7) * S - popTop) * DPR;   // (kept on screen)
    const tx = x - (gap + ic) / 2;
    ctx.lineWidth = 3 * DPR; ctx.strokeStyle = 'rgba(14,18,26,0.85)';
    ctx.strokeText(f.text, tx, y);
    ctx.fillStyle = f.col; ctx.fillText(f.text, tx, y);
    if (ic) {                                      // on a dark disc, so a tree still reads in front of the forest
      const ix = Math.round(tx + tw / 2 + gap), iy = Math.round(y - ic / 2);
      ctx.fillStyle = 'rgba(14,18,26,0.7)'; ctx.beginPath(); ctx.arc(ix + ic / 2, iy + ic / 2, ic * 0.46, 0, Math.PI * 2); ctx.fill();
      ctx.drawImage(img, ix, iy, ic, ic);
    }
  }
  ctx.globalAlpha = 1;
}

let last = performance.now(), nextDraw = 0, resizePending = false;
function loop(t) {
  requestAnimationFrame(loop);
  // Resizing clears the canvases. Coalesce resize events and paint in the same frame.
  if (resizePending) {
    resizePending = false;
    layout();
    nextDraw = 0;
  }
  if (touch && t < nextDraw - 1) return;
  nextDraw = Math.max(t, nextDraw) + 1000 / 30;
  const dt = Math.min(0.1, (t - last) / 1000);
  last = t; now += dt;
  update(dt);
  draw();
}
layout();
addEventListener('resize', () => { resizePending = true; });
requestAnimationFrame(loop);

// ====================================================================== the menu
const $ = id => document.getElementById(id);
const store = {
  get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* storage blocked */ } },
};
const nameIn = $('name');
nameIn.value = store.get('mf-mp-name') || '';
nameIn.addEventListener('input', () => { store.set('mf-mp-name', nameIn.value.trim()); nameIn.classList.remove('need'); syncName(); });
// no name, no playing: it's what everyone else sees over your land. Until there is one the buttons are greyed out.
function syncName() {
  const none = !nameIn.value.trim();
  document.querySelector('.card').classList.toggle('noname', none);
  for (const b of [$('start'), $('start-saved'), $('start-new')]) b.disabled = none;
  if (none) $('startform').hidden = true;
}
function needName() {
  const n = nameIn.value.trim();
  if (n) { store.set('mf-mp-name', n); return n; }
  nameIn.classList.remove('need'); void nameIn.offsetWidth; nameIn.classList.add('need');
  nameIn.focus();
  return null;
}
// your saved world's map number, if this version of the game can open it (SAVE_V in prototype/worlds.js: raise both together)
const SAVE_V = 5;
const savedSeed = () => { try { const v = JSON.parse(store.get('map-factory-save-v1')); return v && v.v === SAVE_V && Number.isFinite(v.seed) && !(Array.isArray(v.nations) && v.nations.length) ? v.seed : null; } catch (e) { return null; } };
const hasSave = savedSeed() != null;
if (!hasSave) { $('start-saved').hidden = true; $('start-new').textContent = 'Start'; }

// Start a game opens a little form (name it, continue or new map); the live games to join are always listed below
$('start').onclick = () => {
  $('startform').hidden = !$('startform').hidden;
  if (!$('startform').hidden) { const n = nameIn.value.trim(); if (!$('gname').value) $('gname').placeholder = n ? `${n}'s world` : 'My world'; $('gname').focus(); }
};
const newRoom = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), b => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
// your saved world keeps its room, so friends who played in it before come back as themselves (prototype/mp.js, myRoom)
function savedRoom() {
  try { const r = JSON.parse(store.get('mf-mp-myroom')); if (r && r.seed === savedSeed() && typeof r.room === 'string') return r.room; } catch (e) { /* */ }
  return null;
}
function start(fresh) {
  const n = needName();
  if (!n) return;
  if (fresh && hasSave && !confirm('A new map replaces your saved world on this device. Start a new map?')) return;
  const room = (!fresh && savedRoom()) || newRoom();
  const previous = !fresh && store.get('mf-mp-gname-' + room);
  const gname = ($('gname').value.trim() || previous || `${n}'s world`).slice(0, 32);
  store.set('mf-mp-gname-' + room, gname);
  const seed = fresh ? `seed=${(Math.random() * 1e6) | 0}&` : '';
  location.href = `prototype/?${seed}host=${room}${fresh ? worldSettingsLink(wset) : ''}`;
}

// The owner's settings for a new map (prototype/world-settings.js): the small gear next to New map. They go in the new
// world's link, only those that aren't the default, and this device remembers them for next time.
const wsetDef = S => touch && S.phone != null ? S.phone : S.def;   // (a phone starts with fewer AI players)
const wsetSave = () => store.set('mc-world-settings', JSON.stringify({ ...wset, v: 2 }));
const wset = (() => {
  let old = {};
  try { old = JSON.parse(store.get('mc-world-settings') || '{}') || {}; } catch (e) { /* unreadable: the defaults */ }
  // (before v 2 the defaults were stored too, chosen or not: those move to where this device starts them)
  return worldSettingsFrom(k => { const S = WORLD_SETTINGS.find(s => s.key === k); return old[k] == null || (!old.v && old[k] === S.def) ? wsetDef(S) : old[k]; });
})();
function wsetShow() {
  const P = $('wsetpanel'), words = worldSettingsWords(wset, wsetDef);
  $('wset').classList.toggle('on', !!words);
  $('wset').title = words ? `New map settings: ${words}` : 'Settings for a new map';
  wsetSave();
  if (P.hidden) return;
  // the kind of game (`mode`) as tabs along the top, the other settings under them
  const mode = WORLD_SETTINGS.find(S => S.key === 'mode');
  P.innerHTML = `<div class="tabs">${mode.choices.map(([v, label]) => `<button data-k="mode" data-v="${v}"${wset.mode === v ? ' class="on"' : ''}>${label}</button>`).join('')}</div>`
    + (wset.mode === 1 ? '<div class="tabnote">You start flying a fusion warship in low orbit over your land. Its helium-3 never runs out. The rest of the game goes on as usual.</div>' : '')
    + WORLD_SETTINGS.filter(S => S !== mode).map(S => `<div class="row"><div class="nm"${S.hint ? ` title="${S.hint}"` : ''}>${S.name}</div>` + (S.choices
    ? `<div class="seg">${S.choices.map(([v, label]) => `<button data-k="${S.key}" data-v="${v}"${wset[S.key] === v ? ' class="on"' : ''}>${label}</button>`).join('')}</div>`
      + ((S.choices.find(c => c[0] === wset[S.key]) || [])[2] ? `<div class="desc">${S.choices.find(c => c[0] === wset[S.key])[2]}</div>` : '')
    : `<div class="num"><input type="range" data-k="${S.key}" min="${S.min}" max="${S.max}" value="${wset[S.key]}"><input type="number" data-k="${S.key}" min="${S.min}" max="${S.max}" value="${wset[S.key]}"></div>`) + '</div>').join('')
    + `<div class="foot"><span>${words ? 'Only for a new map.' : 'As the normal game. Only for a new map.'}</span><button id="wset-reset">Reset</button><button id="wset-done">Done</button></div>`;
}
$('wset').onclick = () => { const P = $('wsetpanel'); P.hidden = !P.hidden; $('wset').setAttribute('aria-expanded', String(!P.hidden)); wsetShow(); };
$('wsetpanel').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.id === 'wset-done') { $('wsetpanel').hidden = true; $('wset').setAttribute('aria-expanded', 'false'); }
  else if (b.id === 'wset-reset') for (const S of WORLD_SETTINGS) wset[S.key] = wsetDef(S);
  else if (b.dataset.k) wset[b.dataset.k] = +b.dataset.v;
  wsetShow();
});
$('wsetpanel').addEventListener('input', e => {
  const k = e.target.dataset.k, S = WORLD_SETTINGS.find(s => s.key === k);
  if (!S || e.target.value === '') return;
  wset[k] = cleanWorldSetting(S, e.target.value);
  for (const el of $('wsetpanel').querySelectorAll(`input[data-k="${k}"]`)) if (el !== e.target) el.value = wset[k];
  const words = worldSettingsWords(wset, wsetDef);
  $('wset').classList.toggle('on', !!words);
  wsetSave();
});
wsetShow();
syncName();
$('start-saved').onclick = () => start(false);
$('start-new').onclick = () => start(true);

// ====================================================================== the live games
const LIB = 'https://cdn.jsdelivr.net/npm/trystero@0.26.0/+esm';
const LOBBY_APP = 'factory-conquest-shared-worlds', LOBBY_ROOM = 'map-conquest-lobby-v1';
const games = new Map();                                // room -> { ad, peer, at, seen }
const pageOpened = Math.round(performance.timeOrigin);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ago = ms => { const m = Math.round(ms / 60000); return m < 1 ? 'just started' : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };
function okAd(a) {
  return a && typeof a === 'object' && typeof a.room === 'string' && /^[a-z0-9]{4,16}$/.test(a.room) && Number.isFinite(+a.seed)
    && (a.players == null || Number.isInteger(a.players)) && (a.max == null || Number.isInteger(a.max));
}
function renderGames() {
  if (lobbyFailed) return;
  const t = Date.now();
  for (const [k, v] of games) if (t - v.at > 15000) games.delete(k);
  const list = [...games.values()].sort((a, b) => (b.ad.players || 0) - (a.ad.players || 0) || a.ad.since - b.ad.since);
  $('live-n').textContent = list.length || lobbyUp ? `(${list.length})` : '';   // (how many games are open right now)
  const box = $('games');
  if (!list.length) { box.innerHTML = `<div class="empty">${lobbyUp ? 'No games running right now. Start one!' : 'Looking for games…'}</div>`; return; }
  const have = new Set();
  let prev = null;                                  // (the row before this one, to keep the sorted order)
  for (const { ad, seen } of list) {
    have.add(ad.room);
    // A disconnected player's empire still occupies a seat, but they can return with their saved token.
    const full = (ad.players || 0) >= (ad.max || 8) || (ad.full && !store.get('mf-mp-me-' + ad.room));
    const col = Array.isArray(ad.col) ? `rgb(${ad.col.map(n => +n | 0).join(',')})` : '#2f7de1';
    // a game that opened while this page was open: how long it took to show up here (the two clocks may differ a little)
    const lag = ad.opened > pageOpened && seen ? (seen - ad.opened) / 1000 : null;
    const html = `<i class="flag" style="background:${col}"></i><div class="info"><div class="gn">${esc(ad.name || 'A world')}</div>` +
      `<div class="meta">${esc(ad.host || 'Someone')} · ${ad.players || 1}/${ad.max || 8} players · ${ago(Date.now() - (ad.since || Date.now()))}` +
      `${lag != null ? ` · <span class="seen">showed up ${Math.max(0, lag).toFixed(1)} s after it opened</span>` : ''}</div></div>` +
      `<button ${full ? 'disabled' : ''}>${full ? 'Full' : 'Join'}</button>`;
    let row = box.querySelector(`[data-room="${ad.room}"]`);
    if (!row) { row = document.createElement('div'); row.className = 'game'; row.dataset.room = ad.room; }
    if (row.dataset.html !== html) {
      row.dataset.html = html; row.innerHTML = html;
      row.querySelector('button').onclick = () => {
        const live = games.get(ad.room);
        if (live && needName()) location.href = `prototype/?seed=${+live.ad.seed}&join=${ad.room}&go=1`;
      };
    }
    // put it in its place only if it isn't there already: moving a row restarts its pop-in animation (it blinked)
    const want = prev ? prev.nextSibling : box.firstChild;
    if (want !== row) box.insertBefore(row, want);
    prev = row;
  }
  for (const el of [...box.children]) if (!el.dataset.room || !have.has(el.dataset.room)) el.remove();
}
let lobbyUp = false, lobbyFailed = false;
(async () => {
  let room;
  try {
    const lib = await import(LIB);
    room = lib.joinRoom({ appId: LOBBY_APP }, LOBBY_ROOM);
  } catch (e) {
    lobbyFailed = true;
    $('games').innerHTML = '<div class="empty">Could not reach the game list. Check your connection and reload.</div>';
    return;
  }
  const adAction = room.makeAction('ad');
  // a world this device just left: never list that copy of it again (only a page opened after leaving counts)
  let left = null;
  const shut = new Map();                         // room -> the closed page's start time
  try { left = JSON.parse(localStorage.getItem('mf-mp-left')); } catch (e) { /* */ }
  adAction.onMessage = (ad, { peerId }) => {
    if (!okAd(ad)) return;
    // A reopened world has the same room code. A late ad or goodbye from the old tab mustn't replace it.
    const current = games.get(ad.room);
    if (current && current.ad.opened > ad.opened) return;
    if (shut.has(ad.room) && !(ad.opened > shut.get(ad.room))) return;
    if (ad.closed) { games.delete(ad.room); shut.set(ad.room, ad.opened || 0); return renderGames(); }
    if (left && ad.room === left.room && !(ad.opened > left.opened)) return;
    const at = Date.now(), seen = current && current.ad.opened === ad.opened ? current.seen : at;
    games.set(ad.room, { ad, at, seen, peer: peerId });
    renderGames();
  };
  room.onPeerLeave = peer => {                   // its page closed: gone at once, not after 15 s of silence
    for (const [k, v] of games) if (v.peer === peer) games.delete(k);
    renderGames();
  };
  window.__lobby = { room, games };
  setTimeout(() => { lobbyUp = true; renderGames(); }, 6000);
})();
setInterval(renderGames, 2000);

// ====================================================================== the owner's recording link
// Opening this page with #rec=KEY switches the game's recorder on for this device (prototype/recorder.js); #rec=off, off.
(() => {
  const m = /^#rec=([\w-]+)$/.exec(location.hash);
  if (!m) return;
  history.replaceState(null, '', location.pathname + location.search);   // (the key doesn't stay in the address)
  let text = 'This browser blocks saving, so recording can\'t be switched on.';
  try {
    if (m[1] === 'off') { localStorage.removeItem('mc-rec'); localStorage.removeItem('mc-rec-wait'); text = 'Recording is off.'; }
    else { localStorage.setItem('mc-rec', m[1]); text = '● Recording is on for this device. Start a game and play.'; }
  } catch (e) { /* storage blocked */ }
  const p = document.createElement('p');
  p.className = 'recnote'; p.textContent = text;
  document.querySelector('.card').prepend(p);
})();

// ====================================================================== version, top right
// Read from the game's own page (its game.js?v=N cache number), so it never needs a hand edit. The date is when that page
// was last published. If anything fails, the label just stays hidden.
fetch('prototype/index.html', { cache: 'no-cache' }).then(r => {
  if (!r.ok) return;
  const when = new Date(r.headers.get('Last-Modified') || NaN);
  return r.text().then(html => {
    const m = /game\.js\?v=(\d+)/.exec(html), el = document.getElementById('ver');
    if (!m || !el) return;
    el.textContent = 'v' + m[1] + (isNaN(when) ? '' : ' · ' + when.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }));
    el.hidden = false;
  });
}).catch(() => {});
