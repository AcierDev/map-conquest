'use strict';
// ---------- missiles and nuclear bombs: drawing only ----------
// Nothing here touches the shared world (game): trails live in ROCKET_TRAILS on this screen alone and use this
// screen's own random numbers (never simRand), so shared worlds stay in step.
const ROCKET_TRAILS = new Map();                   // missile -> { pts: [{x, y, s, H, born, life, c}], last, seen }
let trailFrame = 0;
// The smoke a missile or nuke leaves: a thick trail that drifts with the wind, curls, rises and fades over
// 8 seconds (15 for a nuke). Sampled from flight() as the shot is drawn, so it follows the shot exactly.
function drawRocketTrails(z, liftPx, ks) {
  const now = game.time, frame = ++trailFrame;
  for (const m of game.missiles) {
    if (!isRocketShot(m.w)) continue;
    const mt = Math.min(1, m.t + lead / m.dur);
    let tr = ROCKET_TRAILS.get(m);
    if (!tr) { tr = { pts: [], last: Math.max(0, mt - 0.02), nuke: m.w === 'nuke' }; ROCKET_TRAILS.set(m, tr); }
    tr.seen = frame;
    const e = 0.05 / m.dur;
    for (let n = 0; tr.last + e <= mt && n < 60; n++) {
      tr.last += e;
      const f = flight(m, tr.last);
      tr.pts.push({ x: f.x, y: f.y, s: f.s, H: f.H, born: now - (mt - tr.last) * m.dur, life: tr.nuke ? 15 : 8, c: Math.random() * 6.283 });
    }
  }
  ctx.lineCap = 'round';
  for (const [m, tr] of ROCKET_TRAILS) {
    while (tr.pts.length && now - tr.pts[0].born > tr.pts[0].life) tr.pts.shift();
    if (!tr.pts.length && tr.seen !== frame) { ROCKET_TRAILS.delete(m); continue; }
    const pts = tr.pts, n = pts.length, pos = new Array(n);
    if (n < 2) continue;
    let onScreen = false;
    for (let i = 0; i < n; i++) {
      const p = pts[i], age = Math.max(0, now - p.born);
      const x = p.x + 0.45 * age + Math.sin(p.c + age * 0.9) * 0.12 * age, y = p.y - 0.12 * age + Math.cos(p.c * 1.3 + age * 0.7) * 0.08 * age;
      const [sx, sy] = toScreen(x, y);
      pos[i] = [sx, sy - liftPx(p.s, p.H) - age * 1.6 * ks];
      if (!onScreen && pos[i][0] > -60 && pos[i][1] > -60 && pos[i][0] < cw + 60 && pos[i][1] < ch + 60) onScreen = true;
    }
    if (!onScreen) continue;
    for (const pass of [0, 1]) for (let i = 1; i < n; i++) {   // a dark underside, then the smoke itself
      const p = pts[i], age = Math.max(0, now - p.born), a = Math.pow(Math.max(0, 1 - age / p.life), 1.4) * Math.min(1, age * 4 + 0.3);
      const wd = ((tr.nuke ? 3.4 : 1.8) + age * (tr.nuke ? 2.6 : 1.5)) * ks, dy = pass ? 0 : wd * 0.28, hot = age < 0.25 ? 1 - age / 0.25 : 0;
      ctx.beginPath(); ctx.moveTo(pos[i - 1][0], pos[i - 1][1] + dy); ctx.lineTo(pos[i][0], pos[i][1] + dy);
      ctx.strokeStyle = !pass ? `rgba(60,58,56,${0.25 * a})`
        : tr.nuke ? `rgba(${lerp(200, 255, hot) | 0},${lerp(196, 190, hot) | 0},${lerp(188, 110, hot) | 0},${0.55 * a})`
        : `rgba(${lerp(236, 255, hot) | 0},${lerp(234, 200, hot) | 0},${lerp(228, 120, hot) | 0},${0.5 * a})`;
      ctx.lineWidth = pass ? wd : wd * 1.15; ctx.stroke();
    }
  }
  ctx.lineCap = 'butt';
}
// A missile or nuke in flight. Zoomed out it's a glowing comet: a bright head with a flickering tongue of fire,
// lighting the ground under it as it comes down, the same size on screen at any zoom. Zoomed in close
// (past ROCKET_SKIN_ZOOM) the glow fades into the rocket itself.
const ROCKET_SKIN_ZOOM = [8, 12];                  // the comet starts fading at the first zoom; all rocket by the second
function drawRocket(m, mt, hx, hy, gx, gy, s, ang, z) {
  const nuke = m.w === 'nuke', skinA = clamp((z - ROCKET_SKIN_ZOOM[0]) / (ROCKET_SKIN_ZOOM[1] - ROCKET_SKIN_ZOOM[0]), 0, 1);
  const blink = nuke && Math.floor(game.time * 2.5) % 2 === 0, fl = mt < 0.25 ? 1.3 : 0.9;
  if (skinA < 1) {
    const gr = (nuke ? 30 : 18) * clamp(0.7 + z * 0.06, 0.7, 1.5), ga = 0.35 * (1 - s) * (1 - skinA);
    const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, gr); g.addColorStop(0, `rgba(255,150,60,${ga})`); g.addColorStop(1, 'rgba(255,120,40,0)');
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(gx, gy, gr, 0, Math.PI * 2); ctx.fill(); ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1 - skinA; drawComet(hx, hy, ang, nuke, blink, clamp(0.75 + z * 0.08, 0.75, 1.7)); ctx.globalAlpha = 1;
  }
  if (skinA > 0) {
    ctx.beginPath(); ctx.ellipse(gx, gy, 6 * (1 - 0.5 * s) * (nuke ? 1.6 : 1), 3 * (1 - 0.5 * s) * (nuke ? 1.6 : 1), 0, 0, Math.PI * 2);   // its shadow
    ctx.fillStyle = `rgba(0,0,0,${0.3 * (1 - 0.55 * s) * skinA})`; ctx.fill();
    const k = clamp(z / 9, 0.8, 2.6) * (nuke ? 1.35 : 1) * (1 + 0.4 * s);
    ctx.save(); ctx.globalAlpha = skinA; ctx.translate(hx, hy); ctx.rotate(ang); ctx.scale(k, k);
    if (nuke) skinNuke(fl, blink); else skinMissile(m.ai >= 0 ? game.nations[m.ai].hex : '#2f7de1', fl);
    ctx.restore();
  }
}
function drawComet(x, y, ang, nuke, blink, sc) {
  const L = (nuke ? 34 : 22) * sc * (0.85 + Math.random() * 0.3), w = (nuke ? 5 : 3.2) * sc, hr = (nuke ? 16 : 10) * sc;
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.globalCompositeOperation = 'lighter';
  const h = ctx.createRadialGradient(0, 0, 0, 0, 0, hr);
  h.addColorStop(0, nuke && blink ? 'rgba(255,90,60,0.8)' : 'rgba(255,200,120,0.75)'); h.addColorStop(0.4, nuke ? 'rgba(255,90,40,0.3)' : 'rgba(255,130,50,0.3)'); h.addColorStop(1, 'rgba(255,80,20,0)');
  ctx.fillStyle = h; ctx.beginPath(); ctx.arc(0, 0, hr, 0, Math.PI * 2); ctx.fill();
  const f = ctx.createLinearGradient(0, 0, -L, 0);
  f.addColorStop(0, 'rgba(255,245,210,1)'); f.addColorStop(0.25, 'rgba(255,190,90,0.9)'); f.addColorStop(0.6, 'rgba(255,100,40,0.5)'); f.addColorStop(1, 'rgba(200,40,20,0)');
  ctx.fillStyle = f; ctx.beginPath(); ctx.moveTo(w * 0.6, 0); ctx.quadraticCurveTo(0, -w, -L * 0.35, -w * 0.7); ctx.quadraticCurveTo(-L * 0.75, -w * 0.3, -L, 0);
  ctx.quadraticCurveTo(-L * 0.75, w * 0.3, -L * 0.35, w * 0.7); ctx.quadraticCurveTo(0, w, w * 0.6, 0); ctx.fill();
  ctx.beginPath(); ctx.arc(0, 0, w * 0.55, 0, Math.PI * 2); ctx.fillStyle = '#fffdf0'; ctx.fill();
  ctx.restore();
}
function rocketFlame(x, r, len, hot) {             // a flickering flame out of the nozzle at x, pointing back
  const fl = len * (0.85 + Math.random() * 0.3);
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(x - 2, 0, 0, x - 2, 0, r * 3.2 * hot);
  g.addColorStop(0, `rgba(255,190,90,${0.55 * hot})`); g.addColorStop(1, 'rgba(255,120,40,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x - 2, 0, r * 3.2 * hot, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x, -r); ctx.quadraticCurveTo(x - fl * 0.5, -r * 1.1, x - fl, 0); ctx.quadraticCurveTo(x - fl * 0.5, r * 1.1, x, r); ctx.closePath(); ctx.fillStyle = 'rgba(255,140,50,0.9)'; ctx.fill();
  ctx.beginPath(); ctx.moveTo(x, -r * 0.55); ctx.quadraticCurveTo(x - fl * 0.3, -r * 0.5, x - fl * 0.6, 0); ctx.quadraticCurveTo(x - fl * 0.3, r * 0.5, x, r * 0.55); ctx.closePath(); ctx.fillStyle = '#fff6cf'; ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
}
function skinMissile(col, fl) {                    // white body, fins, a band in its owner's colour, red nose; nose along +x
  rocketFlame(-10, 2.2, 14 * fl, Math.min(1.4, fl));
  ctx.fillStyle = '#353c44';
  ctx.beginPath(); ctx.moveTo(-10, -2.5); ctx.lineTo(-12.5, -6.6); ctx.lineTo(-6.5, -2.5); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-10, 2.5); ctx.lineTo(-12.5, 6.6); ctx.lineTo(-6.5, 2.5); ctx.closePath(); ctx.fill();
  const g = ctx.createLinearGradient(0, -2.6, 0, 2.6); g.addColorStop(0, '#ffffff'); g.addColorStop(0.45, '#d4d9de'); g.addColorStop(1, '#7d868f');
  ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(-10.5, -2.6, 17, 5.2, 1.2); ctx.fill();
  ctx.fillStyle = col; ctx.fillRect(-5, -2.6, 2.6, 5.2);
  ctx.fillStyle = '#353c44';
  ctx.beginPath(); ctx.moveTo(1, -2.6); ctx.lineTo(2.6, -4.2); ctx.lineTo(4.4, -2.6); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(1, 2.6); ctx.lineTo(2.6, 4.2); ctx.lineTo(4.4, 2.6); ctx.closePath(); ctx.fill();
  const n = ctx.createLinearGradient(0, -2.6, 0, 2.6); n.addColorStop(0, '#ff7a6b'); n.addColorStop(1, '#9e2a2f');
  ctx.fillStyle = n; ctx.beginPath(); ctx.moveTo(6.5, -2.6); ctx.quadraticCurveTo(12.5, -2, 14, 0); ctx.quadraticCurveTo(12.5, 2, 6.5, 2.6); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fillRect(-9, -2.1, 15, 0.7);
}
function skinNuke(fl, blink) {                     // olive body, a yellow-and-black hazard band, a trefoil, big fins, a red beacon
  rocketFlame(-15, 3.4, 20 * fl, Math.min(1.5, fl));
  ctx.fillStyle = '#2b3025';
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(-15, 3.6 * s); ctx.lineTo(-18.5, 9.5 * s); ctx.lineTo(-8, 3.6 * s); ctx.closePath(); ctx.fill(); }
  const g = ctx.createLinearGradient(0, -4, 0, 4); g.addColorStop(0, '#9aa384'); g.addColorStop(0.45, '#5f6a4a'); g.addColorStop(1, '#2f3626');
  ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(-15.5, -4, 25, 8, 2); ctx.fill();
  ctx.save(); ctx.beginPath(); ctx.rect(-8, -4, 6, 8); ctx.clip();
  ctx.fillStyle = '#f2c14e'; ctx.fillRect(-8, -4, 6, 8); ctx.fillStyle = '#16140f';
  for (let x = -12; x < 0; x += 2.6) { ctx.beginPath(); ctx.moveTo(x, 4); ctx.lineTo(x + 1.3, 4); ctx.lineTo(x + 5.3, -4); ctx.lineTo(x + 4, -4); ctx.closePath(); ctx.fill(); }
  ctx.restore();
  ctx.beginPath(); ctx.arc(3, 0, 2.3, 0, Math.PI * 2); ctx.fillStyle = '#f2c14e'; ctx.fill();
  ctx.fillStyle = '#16140f'; for (let j = 0; j < 3; j++) { ctx.beginPath(); ctx.moveTo(3, 0); ctx.arc(3, 0, 2, j * 2.094 - 0.5, j * 2.094 + 0.5); ctx.closePath(); ctx.fill(); }
  const n = ctx.createLinearGradient(0, -4, 0, 4); n.addColorStop(0, '#6d7377'); n.addColorStop(1, '#25292c');
  ctx.fillStyle = n; ctx.beginPath(); ctx.moveTo(9.5, -4); ctx.quadraticCurveTo(16, -3.4, 17, 0); ctx.quadraticCurveTo(16, 3.4, 9.5, 4); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#c8322f'; ctx.beginPath(); ctx.arc(16.4, 0, 1.2, 0, Math.PI * 2); ctx.fill();
  if (blink) { ctx.globalCompositeOperation = 'lighter'; const b = ctx.createRadialGradient(2, -4.2, 0, 2, -4.2, 6); b.addColorStop(0, 'rgba(255,60,50,1)'); b.addColorStop(1, 'rgba(255,0,0,0)'); ctx.fillStyle = b; ctx.beginPath(); ctx.arc(2, -4.2, 6, 0, Math.PI * 2); ctx.fill(); ctx.globalCompositeOperation = 'source-over'; }
  ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.fillRect(-14, -3.3, 22, 0.9);
}
// how many beats a nuke's warning has pulsed by `mt` of its flight: slow at launch, quick at the end
const nukePhase = (m, mt) => m.dur * (0.8 * mt + 7 * mt ** 3 / 3);
// where a nuke will land: a turning hazard ring, a pulse that quickens, a ring closing in on each beat, a
// countdown, and in the last quarter of its flight the ground darkening under it
function drawNukeWarning(m, mt, tx, ty, z) {
  const rr = Math.max(16, CFG.weapons.nuke.radius * z), ph = nukePhase(m, mt), pu = 0.5 + 0.5 * Math.sin(ph * Math.PI * 2);
  ctx.beginPath(); ctx.arc(tx, ty, rr, 0, Math.PI * 2); ctx.fillStyle = `rgba(255,60,40,${0.05 + 0.13 * pu * (0.4 + mt)})`; ctx.fill();
  if (mt > 0.75) {
    const d = (mt - 0.75) / 0.25, g = ctx.createRadialGradient(tx, ty, 0, tx, ty, rr);
    g.addColorStop(0, `rgba(0,0,0,${0.55 * d})`); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(tx, ty, rr, 0, Math.PI * 2); ctx.fill();
  }
  const fr = ph % 1;
  ctx.beginPath(); ctx.arc(tx, ty, rr * (1.7 - 0.7 * fr), 0, Math.PI * 2); ctx.strokeStyle = `rgba(255,80,60,${0.7 * fr})`; ctx.lineWidth = 2; ctx.stroke();
  const seg = 24, rot = game.time * 0.4, lw = Math.max(3, Math.min(7, rr * 0.08));
  for (let j = 0; j < seg; j++) { ctx.beginPath(); ctx.arc(tx, ty, rr, rot + j / seg * Math.PI * 2, rot + (j + 1) / seg * Math.PI * 2); ctx.strokeStyle = j % 2 ? '#16140f' : '#f2c14e'; ctx.lineWidth = lw; ctx.stroke(); }
  ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = 2; ctx.beginPath();
  for (let j = 0; j < 4; j++) { const a = j * Math.PI / 2; ctx.moveTo(tx + Math.cos(a) * (rr + 4), ty + Math.sin(a) * (rr + 4)); ctx.lineTo(tx + Math.cos(a) * (rr + 14), ty + Math.sin(a) * (rr + 14)); }
  ctx.stroke();
  const txt = `IMPACT IN ${Math.max(0, (1 - mt) * m.dur).toFixed(1)} s`;
  ctx.font = '700 13px system-ui, sans-serif'; const tw = ctx.measureText(txt).width;
  ctx.fillStyle = 'rgba(20,10,8,0.85)'; ctx.beginPath(); ctx.roundRect(tx - tw / 2 - 8, ty - rr - 36, tw + 16, 22, 5); ctx.fill();
  ctx.fillStyle = pu > 0.5 ? '#ffd36b' : '#ff7a6b'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillText(txt, tx, ty - rr - 20); ctx.textAlign = 'start';
}
// The mushroom cloud over a nuclear crater, for its first ~20 seconds: a stem of smoke rising into a cap that rolls
// like a smoke ring, glowing orange-red inside at first and cooling to sooty grey-brown, a dust skirt rolling out
// along the ground, the wind slowly pushing it over, then the billows dropping out one by one, leaving a thin haze.
// Each billow is three flat circles (shadow, mid tone, lit top), drawn in passes into a small chunky-pixel layer so
// they melt into one mass of smoke; the fire is tinted onto that layer, which is laid over the map with one fade.
// Drawing only. Its age comes from the crater's (game.fallout); its shape from where it hit (hash2, not simRand).
const CLOUD_PAL = {
  soot: [[56, 48, 44], [98, 87, 79], [150, 138, 124]],
  dust: [[110, 96, 76], [150, 133, 107], [190, 175, 146]],
  hot:  [[160, 44, 22], [238, 112, 42], [255, 212, 128]],
};
const cloudLayer = document.createElement('canvas'), cloudQ = [];
const cloudRgb = (a, b, t, k) => `rgb(${(lerp(a[0], b[0], t) * k) | 0},${(lerp(a[1], b[1], t) * k) | 0},${(lerp(a[2], b[2], t) * k) | 0})`;
function billow(x, y, r, heat, k, pal) { cloudQ.push([x, y, r, Math.min(1, Math.max(0, heat)), k, pal]); }
function flushBillows(L) {
  const PASS = [[0, 0, 1, 0], [0.12, 0.16, 0.8, 0], [0.26, 0.34, 0.46, 0.07]];   // offset x, offset y, size, brighten
  for (let s = 0; s < 3; s++) {
    const [ox, oy, sz, br] = PASS[s];
    for (const [x, y, r, heat, k, pal] of cloudQ) {
      if (s === 2 && k < 0.85) continue;           // undersides get no lit top
      L.fillStyle = cloudRgb(CLOUD_PAL[pal][s], CLOUD_PAL.hot[s], heat, Math.min(1, k + br));
      L.beginPath(); L.arc(x - r * ox, y - r * oy, r * sz, 0, Math.PI * 2); L.fill();
    }
  }
  cloudQ.length = 0;
}
function drawMushroom(f, z) {
  const secs = f.t * 120 + lead;
  if (secs > 21) return;
  const [sx, sy] = toScreen(f.x, f.y), R = Math.max(14, f.R * z * 0.9);
  if (sx < -R * 5 || sx > cw + R * 5 || sy < -R || sy > ch + R * 5) return;
  const seed = (f.x * 31 + f.y * 17) | 0, fade = secs < 9 ? 1 : Math.max(0, 1 - (secs - 9) / 9), dis = 1 - fade;
  const gone = (i, j) => hash2(seed, i, j) < dis * 0.75;   // as it fades, billows drop out one by one
  const rise = 1 - Math.exp(-secs / 2.6), ht = R * (0.2 + 2.1 * rise) + secs * R * 0.03;
  const cr = R * (0.3 + 0.6 * (1 - Math.exp(-secs / 2))) + secs * R * 0.012;
  const hot = Math.max(0, 1 - secs / 8), wind = R * 0.05 * secs, dx = u => wind * u * u;   // the wind leans the top over
  const cx = sx + dx(1), cy = sy - ht, sw = R * 0.15 * (0.6 + rise);
  if (secs > 4) {                                  // the haze it leaves, behind it
    const a = Math.min(1, (secs - 4) / 6) * Math.max(0, 1 - Math.max(0, secs - 13) / 8) * 0.32, hr = cr * (1.4 + secs * 0.05);
    const g = ctx.createRadialGradient(cx, cy + cr * 0.4, 0, cx, cy + cr * 0.4, hr);
    g.addColorStop(0, `rgba(120,110,100,${a})`); g.addColorStop(1, 'rgba(120,110,100,0)');
    ctx.save(); ctx.fillStyle = g; ctx.translate(cx, cy + cr * 0.4); ctx.scale(1.5, 1); ctx.translate(-cx, -cy - cr * 0.4);
    ctx.beginPath(); ctx.arc(cx, cy + cr * 0.4, hr, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    const g2 = ctx.createLinearGradient(sx - sw * 4, 0, sx + sw * 4, 0);
    g2.addColorStop(0, 'rgba(110,100,92,0)'); g2.addColorStop(0.5, `rgba(110,100,92,${a * 0.7})`); g2.addColorStop(1, 'rgba(110,100,92,0)');
    ctx.fillStyle = g2; ctx.fillRect(sx - sw * 4 + dx(0.5), cy + cr * 0.3, sw * 8, ht - cr * 0.3);
  }
  // the layer: chunky pixels, a few screen pixels each
  const px = Math.max(2, Math.round(z * 0.3)), s = 1 / px, lw = Math.ceil(cw * s), lh = Math.ceil(ch * s);
  if (cloudLayer.width !== lw || cloudLayer.height !== lh) { cloudLayer.width = lw; cloudLayer.height = lh; }
  const L = cloudLayer.getContext('2d');
  L.setTransform(s, 0, 0, s, 0, 0); L.clearRect(0, 0, cw, ch);
  const skirt = [];                                // the dust skirt rolling out along the ground
  if (secs < 13) {
    const sr = R * (0.25 + 1.05 * (1 - Math.exp(-secs / 1.6))), n = 36, sa = Math.max(0, 1 - Math.max(0, secs - 6) / 7);
    for (let j = 0; j < n; j++) {
      const a = j / n * Math.PI * 2 + hash2(seed, j, 31) * 0.3, d = sr * (0.85 + 0.25 * hash2(seed, j, 32));
      skirt.push([sx + Math.cos(a) * d + dx(0.05), sy + Math.sin(a) * d * 0.42 - R * 0.04, R * (0.19 + 0.08 * hash2(seed, j, 33)) * (0.7 + secs * 0.07) * (0.4 + 0.6 * sa), Math.sin(a)]);
    }
    skirt.sort((p, q) => p[3] - q[3]);
    for (const k of skirt) if (k[3] < 0) billow(k[0], k[1], k[2], hot * 0.3, 0.9, 'dust');
    flushBillows(L);
  }
  const N = 18, top = ht - cr * 0.2;               // the stem: ragged puffs rising from the ground into the cap
  for (let i = 0; i < N; i++) {
    if (gone(i, 70)) continue;
    const u = ((i + secs * 1.2) % N) / N, grow = Math.min(1, u / 0.06 + 0.35);
    const wob = Math.sin(secs * 1.6 + i * 2.1 + u * 6) * sw * 0.7 + (hash2(seed, i, 41) - 0.5) * sw * 0.8;
    const x = sx + wob * (0.3 + u) + dx(u), y = sy - u * top;
    const r = sw * (1.25 - 0.45 * u + 0.6 * Math.pow(1 - u, 4)) * (0.85 + 0.45 * hash2(seed, i, 42)) * grow;
    const heat = hot * (1.3 - u * 0.8);
    billow(x, y, r, heat, (0.86 + 0.08 * u) * (0.9 + 0.16 * hash2(seed, i, 45)), 'soot');
    if (hash2(seed, i, 43) < 0.5) billow(x + (hash2(seed, i, 44) - 0.5) * sw * 2.2, y + sw * 0.3, r * 0.55, heat, 0.82, 'soot');
  }
  flushBillows(L);
  for (const k of skirt) if (k[3] >= 0) billow(k[0], k[1], k[2], hot * 0.3, 0.95, 'dust');
  flushBillows(L);
  // the cap: a fat smoke ring rolling up its outside and in over the top, boiling, with a crown of billows
  const puffs = [], A = 12, B = 4, tube = cr * 0.36, ringR = cr * 0.6;
  for (let a = 0; a < A; a++) for (let b = 0; b < B; b++) {
    if (gone(a * 7 + b, 71)) continue;
    const ang = a / A * Math.PI * 2 + secs * 0.12 + (b & 1) * 0.26, roll = b / B * Math.PI * 2 + secs * 0.85;
    const rad = (ringR + tube * Math.cos(roll)) * (1 + dis * 0.35), up = tube * Math.sin(roll) * 0.85;
    const boil = Math.sin(secs * 1.3 + a * 2.7 + b) * cr * 0.06;
    const r = (1 - dis * 0.35) * cr * (0.27 + 0.16 * hash2(seed, a * 7 + b, 51)), inner = 1 - Math.min(1, rad / (ringR + tube));
    puffs.push([cx + Math.cos(ang) * (rad + boil), cy - up + Math.sin(ang) * rad * 0.3, r, Math.sin(ang) * rad + up * 0.2,
      hot * (0.55 + inner * 1.2 - Math.sin(roll) * 0.25), (Math.sin(roll) < -0.2 ? 0.8 : 0.95) * (0.9 + 0.14 * hash2(seed, a * 7 + b, 54))]);
  }
  for (let j = 0; j < 7; j++) {
    if (gone(j, 72)) continue;
    const ang = j / 7 * Math.PI * 2 - secs * 0.08, d = cr * (0.25 + 0.1 * hash2(seed, j, 52));
    puffs.push([cx + Math.cos(ang) * d, cy - cr * 0.38 + Math.sin(ang) * d * 0.3 - Math.sin(secs + j) * cr * 0.04, cr * (0.3 + 0.08 * hash2(seed, j, 53)),
      Math.sin(ang) * d + cr * 0.05, hot * 0.5, 1]);
  }
  puffs.sort((p, q) => p[3] - q[3]);
  for (const p of puffs) billow(p[0], p[1], p[2], p[4], p[5], 'soot');
  flushBillows(L);
  // light from the fire below, and the glowing heart, painted only onto the smoke
  L.globalCompositeOperation = 'source-atop';
  if (hot > 0) {
    const g = L.createLinearGradient(0, cy + cr * 0.5, 0, cy - cr * 0.4);
    g.addColorStop(0, `rgba(255,120,40,${0.55 * hot})`); g.addColorStop(1, 'rgba(255,120,40,0)');
    L.fillStyle = g; L.fillRect(cx - cr * 2, cy - cr, cr * 4, cr * 1.6);
  }
  const k = Math.max(0, 1 - secs / 11);
  if (k > 0) {
    const g = L.createRadialGradient(cx, cy + cr * 0.05, 0, cx, cy + cr * 0.05, cr * 0.75);
    g.addColorStop(0, `rgba(255,${130 + 80 * k | 0},50,${0.85 * k})`); g.addColorStop(0.55, `rgba(200,60,25,${0.45 * k})`); g.addColorStop(1, 'rgba(120,30,20,0)');
    L.fillStyle = g; L.fillRect(cx - cr, cy - cr, cr * 2, cr * 2);
  }
  L.globalCompositeOperation = 'source-over';
  if (secs < 2.4) {                                // the shockwave: a fast pale ring along the ground
    const e = secs / 2.4, rr = f.R * z * (0.3 + 2.2 * (1 - (1 - e) * (1 - e)));
    ctx.beginPath(); ctx.ellipse(sx, sy, rr, rr * 0.55, 0, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(235,240,245,${0.7 * (1 - e)})`; ctx.lineWidth = Math.max(2, R * 0.05) * (1 - e) + 1; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(sx, sy, rr * 0.93, rr * 0.93 * 0.55, 0, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(160,140,110,${0.35 * (1 - e)})`; ctx.lineWidth = Math.max(4, R * 0.12) * (1 - e); ctx.stroke();
  }
  ctx.save(); ctx.globalAlpha = Math.pow(fade, 0.6); ctx.imageSmoothingEnabled = false;
  ctx.drawImage(cloudLayer, 0, 0, lw, lh, 0, 0, lw * px, lh * px); ctx.restore();
}

// placing a cabin, camp or rig: every resource tile of yours on screen, grey where a collector already works it and
// glowing yellow where nothing does yet, with the reach of the ones you have. Shown without hovering (phones too).
function drawWorkedTiles(type, z) {
  const kinds = HARVESTS[type];
  if (!kinds || z < 4) return;
  for (const V of viewRanges()) drawWorkedRange(type, kinds, z, V);
}
function drawWorkedRange(type, kinds, z, { x0, y0, x1, y1 }) {
  const pulse = 0.55 + 0.35 * Math.sin(performance.now() / 260);
  ctx.lineWidth = Math.max(1.5, z / 10);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const t = y * W + x;
    if (owner[t] !== ME + 1 || depositOf[t] < 0 || !kinds.includes(deposits[depositOf[t]].type)) continue;
    const [sx, sy] = toScreen(x, y);
    if (isHarvested(t) && type !== 'rig') { ctx.fillStyle = 'rgba(40,46,56,0.35)'; ctx.fillRect(sx, sy, z, z); }
    else { ctx.strokeStyle = `rgba(255,214,90,${pulse})`; ctx.strokeRect(sx + 1, sy + 1, z - 2, z - 2); }
  }
  const mine = game.buildings.filter(b => owner[b.i] === ME + 1 && HARVESTS[b.type] && HARVESTS[b.type].some(k => kinds.includes(k)));
  if (mine.length) unionRings(mine.map(b => ringAt(b.i, CFG.collectorReach, z)), { color: 'rgba(255,255,255,0.45)', dash: [3, 6] });
}
// placing a star dock: the whole patch it needs, each tile green if it's clear ground of yours, red if not
function drawDockSpan(i, z) {
  const D = DOCK_SPAN, x = i % W, y = (i / W) | 0;
  for (let dy = -D.h; dy <= D.h; dy++) for (let dx = -D.w; dx <= D.w; dx++) {
    if (!inb(x + dx, y + dy)) continue;
    const t = idx(x + dx, y + dy), ok = owner[t] && owner[t] === owner[i] && !building[t];
    const [sx, sy] = toScreen(x + dx, y + dy);
    ctx.fillStyle = ok ? 'rgba(123,211,137,0.22)' : 'rgba(255,122,107,0.35)'; ctx.fillRect(sx, sy, z, z);
  }
  const [ax, ay] = toScreen(x - D.w, y - D.h);
  ctx.strokeStyle = 'rgba(255,179,71,0.9)'; ctx.lineWidth = 2; ctx.setLineDash([6, 4]);
  ctx.strokeRect(ax, ay, (2 * D.w + 1) * z, (2 * D.h + 1) * z); ctx.setLineDash([]);
}
function drawBuildPreview(z) {
  if (game.tool) drawWorkedTiles(game.tool, z);
  if (!game.tool || !mouse.in) return;
  const t = hoverTile();
  if (!t) return;
  const type = game.tool;
  const box = (i, ok) => {
    const [sx, sy] = toScreen(i % W, (i / W) | 0);
    ctx.fillStyle = ok ? 'rgba(123,211,137,0.3)' : 'rgba(255,122,107,0.3)'; ctx.fillRect(sx, sy, z, z);
    ctx.strokeStyle = ok ? '#7bd389' : '#ff7a6b'; ctx.lineWidth = 2; ctx.strokeRect(sx, sy, z, z);
  };
  if (type === 'bridge') {                         // the start you picked, and the span to where you're aiming
    const st = game.bridgeStart;
    if (st == null) return box(t.i, !!owner[t.i]);
    const p = bridgePlan(st, t.i), C = p.s != null && owner[p.s] ? countryAt(p.s) : null;
    const ok = !p.why && C && !missingFor(p.cost, C);
    box(st, true);
    if (p.b >= 0 && p.b != null) { drawBridge(p.s, p.b, z, ok ? '#7bd389' : '#ff7a6b'); box(p.b, ok); }
    else if (p.tiles && p.tiles.length) drawBridge(p.s, p.tiles[p.tiles.length - 1], z, '#ff7a6b');
    return;
  }
  const plan = planFor(t.i, type);
  const ok = !canBuild(t.i, type) && !missingFor(totalCost(type, plan, t.i), countryAt(t.i) || activeCountry());
  if (plan && plan.path) strokeRoute(plan.path, type === 'station' ? 'rail' : 'sea', z, true);
  if (type === 'settlement') drawReachPreview(t.i, z);
  if (HARVESTS[type]) drawHarvestPreview(t.i, type, z);
  if (type === 'mortar') reachRing(t.i, '#7bd389', z, [4, 5], CFG.weapons.shell.range);
  if (type === 'turret') reachRing(t.i, '#7bd389', z, [4, 5], CFG.turret.levels[0].range);
  if (type === 'dock') drawDockSpan(t.i, z);
  if (CFG.buildings[type].defense) {              // what it would cover, and what your other air defenses already do
    unionRings(game.buildings.filter(b => b.type === 'airdef' && owner[b.i]).map(b => ringAt(b.i, CFG.airDefense.range, z)),
      { color: 'rgba(255,255,255,0.3)', dash: [3, 7] });
    reachRing(t.i, '#7bd389', z, [6, 5], CFG.airDefense.range);
  }
  const [sx, sy] = toScreen(t.x, t.y);
  ctx.fillStyle = ok ? 'rgba(123,211,137,0.3)' : 'rgba(255,122,107,0.3)';
  ctx.fillRect(sx, sy, z, z);
  ctx.strokeStyle = ok ? '#7bd389' : '#ff7a6b'; ctx.lineWidth = 2;
  ctx.strokeRect(sx, sy, z, z);
  if (z >= CFG.cityZoom) {                         // the building itself, faded, at the size it will really be
    ctx.save(); ctx.globalAlpha = 0.6;
    try {
      if (type === 'nuclear' || type === 'fusion') {   // the big plants: drawn as they will stand, towers, sea pipe and all
        if (!PREVIEW_B || PREVIEW_B.i !== t.i || PREVIEW_B.type !== type) PREVIEW_B = { i: t.i, type };
        if (type === 'fusion') drawFusion(PREVIEW_B, z, 1); else drawNuclear(PREVIEW_B, z, 1);
      } else if (type === 'pad') drawSprite(RAS.padDeck ? 'pad' : skinOf(type, t.i), t.x + 0.5, t.y + 0.5, RAS.padDeck ? rocketSize(z) : z * spriteTiles(type));
      else drawSprite(skinOf(type, t.i), t.x + 0.5, t.y + 0.5, z * spriteTiles(type));
    } finally { ctx.restore(); }
  }
}
let PREVIEW_B = null;                              // the would-be plant the placing preview draws (kept, so its sea side is worked out once)

