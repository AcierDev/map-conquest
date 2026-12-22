// The computer players' colours: picks 100 that are as easy as possible to tell apart, best first, and prints them for
// BOT_COL in prototype/aiplayer.js.   node tools/player-colors.js
// Each next colour is the one furthest from everything picked before it: from the 8 colours people get (none of these
// may look like one of them), as itself and as it looks as a tint over land. It must also show up on every kind of ground.
const fs = require('fs'), path = require('path');
const src = f => fs.readFileSync(path.join(__dirname, '../prototype', f), 'utf8');
const PEOPLE = JSON.parse(src('countries.js').match(/PLAYER_COL = (\[\[.*?\]\]);/)[1]);
const TINT = +src('countries.js').match(/LAND_TINT = (\d+)/)[1] / 255;
const GROUND = { grass: [173, 194, 129], sand: [224, 203, 138], rock: [164, 162, 147], ice: [226, 236, 242], sea: [52, 106, 170] };
const TRUCE = [118, 255, 178];
const lin = v => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
function lab(c) {
  const [r, g, b] = c.map(lin), f = t => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047), y = f(0.2126 * r + 0.7152 * g + 0.0722 * b), z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
// how different two colours look (CIEDE2000: under 10 is hard to tell apart on a map)
function diffLab([L1, a1, b1], [L2, a2, b2]) {
  const r = Math.PI / 180, C = (Math.hypot(a1, b1) + Math.hypot(a2, b2)) / 2, G = 0.5 * (1 - Math.sqrt(C ** 7 / (C ** 7 + 25 ** 7)));
  const A1 = a1 * (1 + G), A2 = a2 * (1 + G), c1 = Math.hypot(A1, b1), c2 = Math.hypot(A2, b2), hue = (y, x) => (Math.atan2(y, x) / r + 360) % 360;
  const h1 = hue(b1, A1), h2 = hue(b2, A2); let dh = h2 - h1, H = (h1 + h2) / 2;
  if (Math.abs(dh) > 180) { dh -= Math.sign(dh) * 360; H += H < 180 ? 180 : -180; }
  const Lm = (L1 + L2) / 2, Cm = (c1 + c2) / 2, dH = 2 * Math.sqrt(c1 * c2) * Math.sin(dh / 2 * r);
  const T = 1 - 0.17 * Math.cos((H - 30) * r) + 0.24 * Math.cos(2 * H * r) + 0.32 * Math.cos((3 * H + 6) * r) - 0.2 * Math.cos((4 * H - 63) * r);
  const x = (L2 - L1) / (1 + 0.015 * (Lm - 50) ** 2 / Math.sqrt(20 + (Lm - 50) ** 2)), y = (c2 - c1) / (1 + 0.045 * Cm), z = dH / (1 + 0.015 * Cm * T);
  const R = -2 * Math.sqrt(Cm ** 7 / (Cm ** 7 + 25 ** 7)) * Math.sin(60 * Math.exp(-(((H - 275) / 25) ** 2)) * r);
  return Math.sqrt(Math.max(0, x * x + y * y + z * z + R * y * z));
}
const over = (c, g) => c.map((v, k) => v * TINT + g[k] * (1 - TINT));
const look = c => ({ c, raw: lab(c), land: lab(over(c, GROUND.grass)) });
const apart = (a, b) => Math.min(diffLab(a.raw, b.raw), 2 * diffLab(a.land, b.land));
const shows = c => Math.min(...Object.entries({ grass: 1, sand: 1, rock: 1.5, ice: 1.5 }).map(([g, k]) => k * diffLab(lab(over(c, GROUND[g])), lab(GROUND[g]))));   // (grass and sand are most of the land)
if (require.main === module) {
  const hsl = (h, s, l) => [0, 8, 4].map(n => { const q = (n + h / 30) % 12; return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(q - 3, 9 - q, 1)))); });
  const cand = [], SHOW = +process.argv[2] || 11;   // (how well it must show up: 7 let pale mint fade into grass and olive into sand)
  for (let h = 0; h < 360; h += 5) for (const s of [0.45, 0.7, 1]) for (const l of [0.22, 0.3, 0.38, 0.46, 0.54, 0.62, 0.7, 0.78, 0.86]) cand.push(hsl(h, s, l));
  for (const v of [22, 70, 245]) cand.push([v, v, v]);
  const ok = cand.filter(c => shows(c) >= SHOW && diffLab(lab(c), lab(TRUCE)) >= 14 && diffLab(lab(c), lab(GROUND.sea)) >= 8).map(look);
  const people = PEOPLE.map(look), picked = [];
  const near = ok.map(c => Math.min(...people.map(p => apart(c, p) * 0.68)));   // (looking like a person's colour is worse than two of them looking alike)
  while (picked.length < 100) {
    let k = 0; for (let j = 1; j < ok.length; j++) if (near[j] > near[k]) k = j;
    picked.push(ok[k]);
    if ([12, 24, 37, 45, 50, 100].includes(picked.length)) console.error(picked.length, 'colours: the closest two are', near[k].toFixed(1), 'apart; the closest to a person', Math.min(...picked.flatMap(a => people.map(p => apart(a, p)))).toFixed(1));
    ok.forEach((c, j) => { near[j] = Math.min(near[j], apart(c, ok[k])); });
  }
  console.log(picked.map(p => p.c.map(v => v.toString(16).padStart(2, '0')).join('')).join(' '));
}
module.exports = { lab, diffLab, look, apart, shows, PEOPLE };
