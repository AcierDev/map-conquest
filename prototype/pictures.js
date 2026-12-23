'use strict';
/*
 * What things look like.
 * SHAPES: the drawn pictures. Loading the PNGs of sprites/ over them, the effect strips and the turning vehicles.
 * Which picture an item or a city wears (pictureFor, settleSprite, lookOf), and the buildings painted by code: the port,
 * the station, the nuclear and fusion plants, the ice drill, the houses round a city, turrets that turn.
 * Ground and deposits: ground.js. Rockets: flight.js. The warship: warship.js. Planets: sky.js.
 */

// ======================================================================
// sprites (same item models as the concept art)
// ======================================================================
// little front-on buildings, reused to draw settlements at each level
const cot = (x, y, w, roof = '#c9553a', wall = '#e8d3a8') => {
  const h = w * 0.7;
  return `<rect x="${x - w / 2}" y="${y - h}" width="${w}" height="${h}" fill="${wall}" stroke="#6b4a2b" stroke-width="0.9"/>
    <path d="M${x - w / 2 - 1.5} ${y - h} L${x} ${y - h - w * 0.6} L${x + w / 2 + 1.5} ${y - h} Z" fill="${roof}" stroke="#6b2b1b" stroke-width="0.9" stroke-linejoin="round"/>`;
};
const blk = (x, w, h, fill) => {
  let win = '';
  for (let y = 9 - h + 3; y < 8; y += 3.5) win += `M${x - w / 2 + 1.5} ${y} H${x + w / 2 - 1.5} `;
  return `<rect x="${x - w / 2}" y="${10 - h}" width="${w}" height="${h}" fill="${fill}" stroke="#2b323d" stroke-width="0.9"/><path d="${win}" stroke="#f2d98a" stroke-width="1.1"/>`;
};
const SHADOW = '<ellipse cx="0" cy="10" rx="13" ry="3" fill="#000" opacity="0.2"/>';
const SETTLE_ART = [
  SHADOW + cot(0, 9, 13),
  SHADOW + cot(-7, 5, 8) + cot(7, 5, 8) + cot(0, 10, 10),
  SHADOW + cot(-9, 6, 8) + cot(9, 6, 8) + `<rect x="-4" y="-9" width="8" height="19" fill="#d9c7a0" stroke="#6b4a2b" stroke-width="0.9"/>
    <path d="M-5.5 -9 L0 -15 L5.5 -9 Z" fill="#4d6f96" stroke="#2c4260" stroke-width="0.9" stroke-linejoin="round"/>
    <path d="M-1.5 -5 H1.5 M-1.5 -1 H1.5" stroke="#6b4a2b" stroke-width="1.2"/>` + cot(-6, 11, 7) + cot(6, 11, 7),
  SHADOW + blk(-9, 6, 12, '#7c8fa4') + blk(9, 6, 15, '#8fa3b8') + blk(-3, 7, 20, '#5f6b7d') + blk(4, 6, 24, '#6f7d92') + cot(-11, 11, 5) + cot(11, 11, 5),
];
// Trees, boulders and ore, seen from above. Several variants of each, built from a few helpers,
// so a forest or a deposit can be drawn as many different pieces instead of one stamp per tile.
const ring = (n, R, r, fill, ox = 0, oy = 0, rot = 0) => Array.from({ length: n }, (_, k) => {
  const a = rot + k / n * Math.PI * 2;
  return `<circle cx="${(ox + Math.cos(a) * R).toFixed(1)}" cy="${(oy + Math.sin(a) * R).toFixed(1)}" r="${r}" fill="${fill}"/>`;
}).join('');
const star = (n, R, r, fill, rot = 0) => `<polygon fill="${fill}" points="${Array.from({ length: n * 2 }, (_, k) => {
  const a = rot + k / (n * 2) * Math.PI * 2, q = k % 2 ? r : R;
  return (Math.cos(a) * q).toFixed(1) + ',' + (Math.sin(a) * q).toFixed(1);
}).join(' ')}"/>`;
const TSHADOW = '<ellipse cx="2.5" cy="3.5" rx="10" ry="8" fill="#000" opacity="0.22"/>';
// a leafy canopy: a lobed dark base, then smaller, lighter clumps climbing towards the light (top left)
const broadleaf = (dark, mid, light, hi) => TSHADOW + ring(7, 6.2, 4.4, dark) + `<circle r="7" fill="${dark}"/>` +
  ring(6, 3.8, 3.6, mid, -0.8, -0.8, 0.4) + ring(4, 2.2, 2.6, light, -1.8, -1.8, 0.9) + ring(3, 1.2, 1.3, hi, -3, -3, 0.2);
// a faceted lump of rock: a base, a lit top, and three sides in different shades
const chunk = p => `<ellipse cx="1.5" cy="5.5" rx="10" ry="4.5" fill="#000" opacity="0.22"/>
  <path d="M-9 3 L-7 -4 L-2 -8 L5 -7 L9 -1 L8 5 L2 8 L-5 7 Z" fill="${p[0]}"/>
  <path d="M-7 -4 L-2 -8 L5 -7 L3 -2 L-3 -1 Z" fill="${p[1]}"/>
  <path d="M-9 3 L-7 -4 L-3 -1 L-4 4 Z" fill="${p[2]}"/>
  <path d="M3 -2 L5 -7 L9 -1 L8 5 L4 3 Z" fill="${p[3]}"/>
  <path d="M-3 -1 L3 -2 L4 3 L-4 4 Z" fill="${p[4]}"/>`;
const at = (x, y, s, inner) => `<g transform="translate(${x} ${y}) scale(${s})">${inner}</g>`;
const fleck = (x, y, s) => `<path d="M${x} ${y - s} L${x + s * 0.6} ${y} L${x} ${y + s} L${x - s * 0.6} ${y} Z" fill="#e3edf4"/>`;
const GREY = ['#7b8289', '#c2c8cd', '#9aa1a8', '#5f666d', '#878e95'], PALE = ['#8a8f8c', '#d2d5cf', '#a9ada8', '#6b706d', '#969a96'];
const RUST = ['#7a4a38', '#bd7b56', '#96604a', '#4f2f25', '#85523f'], DEEP = ['#6a3d33', '#a8654a', '#84503f', '#43261f', '#74463a'];
const SHAPES = {
  treeA: broadleaf('#2f5a2b', '#3f7a35', '#56963f', '#7bb85a'),
  treeB: broadleaf('#264d2f', '#33663a', '#447c44', '#5c9652'),
  treeD: broadleaf('#566f2a', '#718f33', '#90ad43', '#b6cc68'),
  treeC: TSHADOW + star(9, 11, 6, '#1c4030') + star(9, 8.2, 4.4, '#28573c', 0.35) + star(8, 5.4, 2.8, '#35704a', 0.7) + star(6, 2.8, 1.4, '#4d8f5f', 0.2),
  rockA: chunk(GREY),
  rockB: at(-4, 1, 0.62, chunk(PALE)) + at(5, -3, 0.5, chunk(GREY)) + at(4, 6, 0.4, chunk(GREY)),
  rockC: at(-5, -3, 0.36, chunk(GREY)) + at(4, -5, 0.3, chunk(PALE)) + at(0, 3, 0.46, chunk(PALE)) + at(8, 4, 0.28, chunk(GREY)) + at(-8, 5, 0.25, chunk(GREY)),
  oreA: chunk(RUST) + fleck(-2, -4.5, 1.7) + fleck(4.5, -1, 1.3) + fleck(-5.5, 2, 1.1),
  oreB: at(-4, 1, 0.62, chunk(DEEP)) + at(5, -3, 0.5, chunk(RUST)) + at(4, 6, 0.4, chunk(RUST)) + fleck(-5, -1, 1.3) + fleck(5, -4.5, 1.1) + fleck(4, 5.5, 0.9),
  oreC: at(-5, -3, 0.36, chunk(RUST)) + at(4, -5, 0.3, chunk(DEEP)) + at(0, 3, 0.46, chunk(RUST)) + at(8, 4, 0.28, chunk(DEEP)) + at(-8, 5, 0.25, chunk(RUST)) + fleck(0, 1.5, 1.1) + fleck(-5, -4, 0.8),
  ruin: SHADOW + `<path d="M-12 9 L-12 -2 L-9 -5 L-7 -1 L-7 9 Z" fill="#7d746a" stroke="#3a342e" stroke-width="0.9"/>
    <path d="M-4 9 L-4 -8 L1 -11 L3 -6 L5 -9 L6 9 Z" fill="#8a8076" stroke="#3a342e" stroke-width="0.9"/>
    <path d="M7 9 L7 0 L10 -3 L12 1 L12 9 Z" fill="#6f665d" stroke="#3a342e" stroke-width="0.9"/>
    <path d="M-1 -4 H2 V0 H-1 Z M8 3 H10 V6 H8 Z" fill="#2a2420"/>
    <path d="M-13 10 Q-6 6 0 9 Q6 6 13 10 Z" fill="#5c544c"/><circle cx="-3" cy="8" r="1.6" fill="#7d746a"/><circle cx="4" cy="8.5" r="1.3" fill="#8a8076"/>
    <path d="M-2 -12 C-5 -16 1 -18 -1 -22 M4 -10 C2 -14 7 -15 5 -19" stroke="#9a9a9a" stroke-width="1.4" fill="none" opacity="0.55"/>`,
  settle1: SETTLE_ART[0], settle2: SETTLE_ART[1], settlement: SETTLE_ART[1],
  cityMetro: SETTLE_ART[3], cityMega: SETTLE_ART[3], cityMegalo: SETTLE_ART[3], city: SETTLE_ART[2],   // (stand-ins while their PNGs load; the other new ones: the crate loop below)
  person: `<circle cx="0" cy="-4.5" r="3" fill="#f2c14e" stroke="#5a4310" stroke-width="0.8"/>
    <path d="M-4.5 5 C-4.5 0 -2.5 -0.8 0 -0.8 C2.5 -0.8 4.5 0 4.5 5 Z" fill="#f2c14e" stroke="#5a4310" stroke-width="0.8"/>`,
  // houses round a settlement, front-on like the settlements; several looks per kind (HOUSE_LOOKS)
  house: SHADOW + cot(0, 9, 13),
  houseB: SHADOW + cot(0, 9, 14, '#4d6f96', '#a0683e'),
  houseC: SHADOW + cot(-2, 9, 12, '#8a5a3c', '#d9c7a0'),
  houseD: SHADOW + cot(3, 9, 11, '#c98f2a') + '<circle cx="-8" cy="4" r="4" fill="#3f7a35"/>',
  house2: SHADOW + blk(0, 13, 12, '#e8d3a8') + `<path d="M-8 -2 L0 -9 L8 -2 Z" fill="#4d6f96"/>`,
  house2B: SHADOW + blk(-5, 9, 12, '#f0d9a8') + blk(5, 10, 12, '#e8b3a3') + `<path d="M-10 -2 L-5 -7 L0 -2 L5 -7 L10 -2 Z" fill="#8a5a3c"/>`,
  house2C: SHADOW + blk(0, 15, 12, '#e8d3a8') + `<rect x="-7.5" y="4" width="15" height="2" fill="#d64045"/><path d="M-9 -2 L0 -9 L9 -2 Z" fill="#c9553a"/>`,
  house3: SHADOW + blk(0, 15, 18, '#7c8fa4'),
  house3B: SHADOW + blk(-6, 8, 13, '#5f6b7d') + blk(4, 11, 22, '#a3b4c6'),
  house4: SHADOW + blk(0, 12, 24, '#4a9a9c'), house4B: SHADOW + blk(0, 12, 24, '#39426b'),
  house3C: SHADOW + blk(0, 16, 19, '#a0543c') + `<rect x="-8" y="-10" width="16" height="2" fill="#4f7a4a"/>`,
  burner: `<rect x="-9" y="-7" width="22" height="20" fill="#000" opacity="0.22"/>
    <rect x="-11" y="-6" width="20" height="16" rx="1.5" fill="#8a5a44" stroke="#4a2a1e" stroke-width="1"/>
    <rect x="3" y="-13" width="5" height="9" fill="#6b4535" stroke="#4a2a1e" stroke-width="0.9"/>
    <path d="M-6 6 C-7 2 -4 0 -3 -2 C-2 1 0 1 0 -1 C2 2 2 5 0 6 Z" fill="#ffb238" stroke="#d9531e" stroke-width="0.9"/>
    <circle cx="5.5" cy="-14" r="2.2" fill="#c8c8c8" opacity="0.7"/>`,
  rig: `<rect x="-8" y="-8" width="22" height="22" fill="#000" opacity="0.2"/>
    <path d="M-9 11 L0 -12 L9 11" fill="none" stroke="#e0a93a" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M-5.5 2 H5.5 M-3 -5 H3" stroke="#e0a93a" stroke-width="1.6"/>
    <rect x="-11" y="9" width="22" height="4" rx="1" fill="#59616b" stroke="#2b3038" stroke-width="0.8"/>
    <path d="M0 -12 V9" stroke="#3d434a" stroke-width="1.6"/><circle cx="0" cy="-12" r="2" fill="#f2c14e" stroke="#5a4310" stroke-width="0.8"/>`,
  solar: `<rect x="-10" y="-8" width="24" height="22" fill="#000" opacity="0.18"/>
    <rect x="-12" y="-11" width="24" height="22" rx="1" fill="#1d3e78" stroke="#c9d3df" stroke-width="1.2"/>
    <path d="M-4 -11 V11 M4 -11 V11 M-12 -3.7 H12 M-12 3.7 H12" stroke="#6f93cf" stroke-width="1"/>
    <path d="M-11 -10 L-6 -10 L-10 -6 Z" fill="#9fc0f0" opacity="0.7"/>`,
  workshop: `<path fill="#111c29" opacity=".35" d="M-11 0H14V13H-11Z"/>
    <g stroke="#352b26" stroke-width="1.2" stroke-linejoin="round">
    <path fill="#744738" d="M4 3V-12H9V3Z"/><path fill="#dd7942" d="M3-10V-13H10V-10Z"/>
    <path fill="#b05b38" d="M-12 11V-3L-4-9V-3L4-9V-3L12-6V11Z"/>
    <path d="M-12-3L-4-9V-3L4-9V-3L12-6" stroke="#ffd083" stroke-width="2" fill="none"/>
    <path fill="#37424a" d="M-6 11V2H3V11Z"/><path stroke="#98b2b8" d="M-5 4H2M-5 7H2"/>
    <path fill="#ffda71" d="M-10-2H-6V0H-10ZM-2-2H2V0H-2ZM6-2H10V0H6Z"/>
    <path fill="#e4a24e" d="M5 4H13V12H5Z"/><path d="M6 5L12 11M6 11L12 5" stroke="#805229"/></g>`,
  cabin: `<rect x="-9" y="-5" width="22" height="18" fill="#000" opacity="0.22"/>
    <path d="M-12 -1 L0 -11 L12 -1 Z" fill="#7a4a2a" stroke="#3e2414" stroke-width="1" stroke-linejoin="round"/>
    <rect x="-10" y="-1" width="20" height="12" fill="#a0683e" stroke="#3e2414" stroke-width="1"/>
    <path d="M-10 3 H10 M-10 7 H10" stroke="#6e4426" stroke-width="0.9"/><rect x="-3" y="3" width="6" height="8" fill="#3e2414"/>
    <path d="M7 -14 L11 -6 M11 -14 L7 -6" stroke="#cfd5db" stroke-width="1.6"/>`,
  camp: `<rect x="-9" y="-6" width="22" height="19" fill="#000" opacity="0.22"/>
    <path d="M-12 11 L-3 -9 L6 11 Z" fill="#c9a66b" stroke="#5a4310" stroke-width="1" stroke-linejoin="round"/>
    <path d="M-3 -9 V11" stroke="#5a4310" stroke-width="0.9"/><path d="M-6 11 L-3 3 L0 11 Z" fill="#4a3a28"/>
    <path d="M5 -10 L12 -3 M8 -12 L4 -6 L10 -8" stroke="#8d969e" stroke-width="2" stroke-linecap="round"/>
    <path d="M6 -8 L13 1" stroke="#7a4a2a" stroke-width="1.6" stroke-linecap="round"/>`,
  silo: `<rect x="-11" y="-10" width="26" height="25" fill="#000" opacity="0.22"/>
    <rect x="-13" y="-13" width="26" height="26" rx="2" fill="#7d858f" stroke="#2b3038" stroke-width="1"/>
    <rect x="-11.5" y="-11.5" width="23" height="23" rx="1.5" fill="none" stroke="#f2c14e" stroke-width="1.6" stroke-dasharray="3 2.5"/>
    <rect x="-13" y="-4" width="5" height="8" fill="#5a626c" stroke="#2b3038" stroke-width="0.8"/><rect x="8" y="-4" width="5" height="8" fill="#5a626c" stroke="#2b3038" stroke-width="0.8"/>
    <circle r="8" fill="#22262c" stroke="#14171b" stroke-width="1.2"/><circle r="6.2" fill="none" stroke="#454c55" stroke-width="0.9"/>
    <path d="M-5.5 -5.5 L5.5 5.5 M5.5 -5.5 L-5.5 5.5" stroke="#b9c0c6" stroke-width="1.8"/>
    <circle r="4.2" fill="#e8ecef" stroke="#8d969e" stroke-width="0.8"/><circle r="2.5" fill="#f6f8f9"/><circle r="1.5" fill="#d64045"/>`,
  nuke: `<rect x="-11" y="-10" width="26" height="25" fill="#000" opacity="0.25"/>
    <rect x="-13" y="-13" width="26" height="26" rx="2" fill="#4f5a44" stroke="#1d2318" stroke-width="1"/>
    <rect x="-11.5" y="-11.5" width="23" height="23" rx="1.5" fill="none" stroke="#f2c14e" stroke-width="2" stroke-dasharray="3 2.5"/>
    <circle r="8.6" fill="#1d2126" stroke="#0e1013" stroke-width="1.2"/>
    <circle r="6.6" fill="#f2c14e"/><circle r="1.4" fill="#1d2126"/>
    <path d="M0 -1.8 L-2.9 -6.2 A6.6 6.6 0 0 1 2.9 -6.2 Z M1.6 0.9 L6.6 0.6 A6.6 6.6 0 0 1 3.7 5.6 Z M-1.6 0.9 L-3.7 5.6 A6.6 6.6 0 0 1 -6.6 0.6 Z" fill="#1d2126"/>`,
  turret: `<ellipse cx="1.5" cy="3" rx="12" ry="10" fill="#000" opacity="0.2"/>` + ring(10, 9, 3, '#8f7a52') + ring(10, 9, 2.3, '#bfa674', -0.4, -0.5) +
    `<circle r="6.6" fill="#4a4034"/><circle r="4.6" fill="#55603a" stroke="#262b18" stroke-width="0.9"/>
    <g transform="rotate(-30)"><rect x="1" y="-2.6" width="12" height="1.8" rx="0.6" fill="#22262c"/><rect x="1" y="0.8" width="12" height="1.8" rx="0.6" fill="#22262c"/>
    <rect x="-3.4" y="-3.4" width="6.8" height="6.8" rx="1.4" fill="#6f7a4a" stroke="#262b18" stroke-width="0.8"/></g>`,
  airdef: `<rect x="-10" y="-9" width="24" height="23" fill="#000" opacity="0.22"/>
    <rect x="-12" y="-12" width="24" height="24" rx="3" fill="#5f6f78" stroke="#263238" stroke-width="1"/>
    <circle r="8.5" fill="#3d4a52" stroke="#1d262b" stroke-width="1"/>
    <g transform="rotate(-35)"><rect x="-6.5" y="-3.2" width="15" height="2.6" rx="1" fill="#dfe6ea" stroke="#59616b" stroke-width="0.6"/>
    <rect x="-6.5" y="0.6" width="15" height="2.6" rx="1" fill="#dfe6ea" stroke="#59616b" stroke-width="0.6"/>
    <path d="M8.5 -3.2 L11 -1.9 L8.5 -0.6 Z M8.5 0.6 L11 1.9 L8.5 3.2 Z" fill="#d64045"/>
    <rect x="-7.5" y="-4.2" width="5" height="8.4" rx="1" fill="#7c8a93" stroke="#263238" stroke-width="0.7"/></g>
    <path d="M-9.5 9.5 A13.5 13.5 0 0 1 -9.5 -9.5" fill="none" stroke="#7bd389" stroke-width="1.3" stroke-dasharray="2.5 2"/>`,
  mortar: `<ellipse cx="1.5" cy="3" rx="12" ry="10" fill="#000" opacity="0.2"/>` + ring(9, 8.6, 3.3, '#8f7a52') + ring(9, 8.6, 2.6, '#bfa674', -0.4, -0.5) +
    `<circle r="6.4" fill="#4a4034"/><circle r="4.2" fill="#6b6f74" stroke="#2b3038" stroke-width="0.9"/>
    <rect x="-2.2" y="-12" width="4.4" height="13" rx="1.6" fill="#3a4049" stroke="#1d2126" stroke-width="0.8" transform="rotate(38)"/>
    <circle cx="6.6" cy="-8.4" r="1.5" fill="#111417"/>`,
  // the same three defences split in two: a fixed base, and a top drawn pointing right that turns to aim (see drawDefence)
  turretBase: `<ellipse cx="1.5" cy="3" rx="12" ry="10" fill="#000" opacity="0.2"/>` + ring(10, 9, 3, '#8f7a52') + ring(10, 9, 2.3, '#bfa674', -0.4, -0.5) +
    `<circle r="6.6" fill="#4a4034"/>`,
  turretGun: `<rect x="1" y="-2.6" width="12" height="1.8" rx="0.6" fill="#22262c"/><rect x="1" y="0.8" width="12" height="1.8" rx="0.6" fill="#22262c"/>
    <rect x="-3.4" y="-3.4" width="6.8" height="6.8" rx="1.4" fill="#6f7a4a" stroke="#262b18" stroke-width="0.8"/>`,
  mortarBase: `<ellipse cx="1.5" cy="3" rx="12" ry="10" fill="#000" opacity="0.2"/>` + ring(9, 8.6, 3.3, '#8f7a52') + ring(9, 8.6, 2.6, '#bfa674', -0.4, -0.5) +
    `<circle r="6.4" fill="#4a4034"/><circle r="4.2" fill="#6b6f74" stroke="#2b3038" stroke-width="0.9"/>`,
  mortarTube: `<rect x="-1" y="-2.2" width="13" height="4.4" rx="1.6" fill="#3a4049" stroke="#1d2126" stroke-width="0.8"/><circle cx="10.7" r="1.5" fill="#111417"/>`,
  airdefBase: `<rect x="-10" y="-9" width="24" height="23" fill="#000" opacity="0.22"/>
    <rect x="-12" y="-12" width="24" height="24" rx="3" fill="#5f6f78" stroke="#263238" stroke-width="1"/>
    <circle r="8.5" fill="#3d4a52" stroke="#1d262b" stroke-width="1"/>`,
  airdefTop: `<rect x="-6.5" y="-3.2" width="15" height="2.6" rx="1" fill="#dfe6ea" stroke="#59616b" stroke-width="0.6"/>
    <rect x="-6.5" y="0.6" width="15" height="2.6" rx="1" fill="#dfe6ea" stroke="#59616b" stroke-width="0.6"/>
    <path d="M8.5 -3.2 L11 -1.9 L8.5 -0.6 Z M8.5 0.6 L11 1.9 L8.5 3.2 Z" fill="#d64045"/>
    <rect x="-7.5" y="-4.2" width="5" height="8.4" rx="1" fill="#7c8a93" stroke="#263238" stroke-width="0.7"/>`,
  truck:`<ellipse cx="0" cy="8" rx="12" ry="2.5" fill="#000" opacity="0.2"/>
    <rect x="-12" y="-6" width="15" height="11" rx="1" fill="#c9a66b" stroke="#5a4310" stroke-width="1"/>
    <path d="M-12 -2 H3" stroke="#a6844c" stroke-width="0.9"/>
    <path d="M3 -3 H8 L12 1 V5 H3 Z" fill="#2f7de1" stroke="#1c4f99" stroke-width="1" stroke-linejoin="round"/>
    <path d="M5 -1.5 H7.5 L9.8 1 H5 Z" fill="#cfe3ff"/>
    <circle cx="-7" cy="6" r="2.6" fill="#2b3038"/><circle cx="7" cy="6" r="2.6" fill="#2b3038"/>
    <circle cx="-7" cy="6" r="1" fill="#8d969e"/><circle cx="7" cy="6" r="1" fill="#8d969e"/>`,
  bolt: `<path d="M2 -11 L-7 2 H-1 L-3 11 L7 -3 H1 Z" fill="#f2c14e" stroke="#5a4310" stroke-width="0.9" stroke-linejoin="round"/>`,
  // the wood icon: three cut logs in a little pyramid (sprites/log.png draws it in pixels)
  log: `<ellipse cx="1" cy="11" rx="10" ry="2.2" fill="#000" opacity="0.2"/>
    <g stroke="#3e2414" stroke-width="0.9">${[[-3, -3.5], [-8, 5], [2, 5]].map(([x, y]) =>
      `<path d="M${x} ${y - 4.6} L${x + 7} ${y - 8.6} A4.6 4.6 0 0 1 ${x + 7} ${y + 0.6} L${x} ${y + 4.6} Z" fill="#8a5a32"/>`).join('')}
    ${[[-8, 5], [2, 5], [-3, -3.5]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4.6" fill="#e3c58d"/><circle cx="${x}" cy="${y}" r="2.8" fill="none" stroke="#c9a66b" stroke-width="1"/>`).join('')}</g>`,
  station: `<rect x="-10" y="-8" width="24" height="20" fill="#000" opacity="0.22"/>
    <rect x="-12" y="-10" width="24" height="20" rx="2" fill="#a3aab1" stroke="#4c535b" stroke-width="1"/>
    <path d="M-9 -2 V6 M-4 -2 V6 M1 -2 V6 M6 -2 V6" stroke="#6b5240" stroke-width="1.6"/>
    <path d="M-12 0 H12 M-12 4 H12" stroke="#3d434a" stroke-width="1.4"/>
    <rect x="-7" y="-10" width="14" height="6" fill="#c4553a" stroke="#6b2b1b" stroke-width="0.8"/>`,
  port: `<rect x="-12" y="-12" width="24" height="24" rx="2" fill="#4a86ab"/><rect x="-12" y="-12" width="24" height="7" fill="#dccf93"/>
    <rect x="-4" y="-7" width="8" height="18" fill="#a67c52" stroke="#6b4a2b" stroke-width="0.9"/>
    <path d="M-4 -2 H4 M-4 3 H4 M-4 8 H4" stroke="#6b4a2b" stroke-width="0.8"/>
    <circle cx="-5.5" cy="10" r="1.4" fill="#5a3d22"/><circle cx="5.5" cy="10" r="1.4" fill="#5a3d22"/>`,
  bridge: `<rect x="-13" y="2" width="26" height="11" rx="2" fill="#4a86ab"/>
    <path d="M-10 6 H10 M-7 10 H5" stroke="#8fc0dd" stroke-width="1" stroke-linecap="round"/>
    <path d="M-14 -4 H14 V1 H10 A5 5 0 0 0 0 1 A5 5 0 0 0 -10 1 H-14 Z" fill="#b3aa9b" stroke="#4f4a44" stroke-width="1" stroke-linejoin="round"/>
    <path d="M-14 -4 H14" stroke="#e2dccf" stroke-width="1.4"/>
    <path d="M-7 -4 V-1 M0 -4 V-1 M7 -4 V-1" stroke="#857d70" stroke-width="0.8"/>`,
  wall: `<rect x="-14" y="6" width="28" height="5" fill="#000" opacity="0.22"/><path d="M-14 -3 h28 v11 h-28 z" fill="#4d535c" stroke="#2a2e35"/>
    <path d="M-14 -7 h4 v3 h3 v-3 h4 v3 h3 v-3 h4 v3 h3 v-3 h4 v3 h3 v6 h-28 z" fill="#aeb5bd" stroke="#2a2e35" stroke-linejoin="round"/>
    <path d="M-10 4 h6 M0 4 h6 M-6 6.5 h5 M5 6.5 h6" stroke="#2a2e35" stroke-width="0.9"/>
    <path d="M0 -7 v-7 l6 2.5 -6 2.5" fill="#2f7de1" stroke="#2a2e35" stroke-width="0.9"/>`,
  drill: `<rect x="-9" y="-8" width="22" height="22" fill="#000" opacity="0.2"/>
    <rect x="-11" y="2" width="22" height="10" rx="2" fill="#dfe8ef" stroke="#3d4a56" stroke-width="1"/>
    <circle cx="-5.5" cy="7" r="3" fill="#5fc4f0" stroke="#1d5a7a" stroke-width="0.8"/>
    <rect x="3" y="4.5" width="6" height="5" rx="1" fill="#f2c14e" stroke="#5a4310" stroke-width="0.7"/>
    <path d="M-6 2 L0 -12 L6 2" fill="none" stroke="#7a8794" stroke-width="2" stroke-linejoin="round"/>
    <path d="M-3.5 -4 H3.5" stroke="#7a8794" stroke-width="1.4"/>
    <path d="M0 -12 V11" stroke="#2b3038" stroke-width="1.8"/><circle cx="0" cy="-12" r="1.8" fill="#5fc4f0" stroke="#1d5a7a" stroke-width="0.7"/>`,
  pad: `<rect x="-11" y="-10" width="26" height="25" fill="#000" opacity="0.22"/>
    <rect x="-13" y="-13" width="26" height="26" rx="2" fill="#b3b9be" stroke="#2b3038" stroke-width="1"/>
    <path d="M-13 -3 H-8 M-13 3 H-8" stroke="#6b737b" stroke-width="1.2"/>
    <circle cx="-1" r="8.5" fill="#8a9198" stroke="#f2c14e" stroke-width="2" stroke-dasharray="3 2"/>
    <circle cx="-1" r="5" fill="#2f353b" stroke="#14171b" stroke-width="0.8"/><circle cx="-1" r="2" fill="#5fc4f0"/>
    <rect x="8" y="-12" width="4" height="15" fill="#c94b3c" stroke="#5a1f18" stroke-width="0.8"/>
    <path d="M8 -8 H12 M8 -4 H12 M8 0 H12" stroke="#5a1f18" stroke-width="0.7"/>
    <rect x="6" y="7" width="6" height="5" rx="1" fill="#dfe8ef" stroke="#3d4a56" stroke-width="0.7"/>`,
  rocket: `<ellipse cx="1.5" cy="12.5" rx="6.5" ry="2" fill="#000" opacity="0.25"/>
    <path d="M-5 3 L-9.5 11 L-5 9.5 Z M5 3 L9.5 11 L5 9.5 Z" fill="#d64045" stroke="#5a1f18" stroke-width="0.8" stroke-linejoin="round"/>
    <path d="M0 -14 C4 -10 5 -4 5 4 L5 10 L-5 10 L-5 4 C-5 -4 -4 -10 0 -14 Z" fill="#eef2f5" stroke="#2b3038" stroke-width="1"/>
    <path d="M0 -14 C2.6 -11.5 3.6 -9 4.2 -7 L-4.2 -7 C-3.6 -9 -2.6 -11.5 0 -14 Z" fill="#d64045"/>
    <path d="M2.6 -6 V9" stroke="#c4ccd3" stroke-width="1.4"/>
    <circle cx="0" cy="-2" r="2" fill="#5fc4f0" stroke="#1d5a7a" stroke-width="0.8"/>
    <path d="M-3 10 L-2.2 13 L2.2 13 L3 10 Z" fill="#59616b" stroke="#2b3038" stroke-width="0.6"/>`,
  helium: `<circle r="8" fill="#c9d0e0" stroke="#3a4250" stroke-width="1"/><circle cx="-2.5" cy="-2.5" r="3" fill="#eef2fa"/>
    <path d="M5 -9 V-3 M2 -6 H8 M-7 5 V9 M-9 7 H-5" stroke="#ffffff" stroke-width="1.4"/>`,
  fusion: `<rect x="-13" y="8" width="26" height="5" rx="1" fill="#7c838a" stroke="#2b3038" stroke-width="0.8"/>
    <circle cy="-3" r="10" fill="none" stroke="#2b3038" stroke-width="5"/><circle cy="-3" r="10" fill="none" stroke="#c9cfd5" stroke-width="3"/>
    <path d="M0 -12 V-3 M-7.8 1.5 L0 -3 M7.8 1.5 L0 -3" stroke="#ff4a3a" stroke-width="1.6"/>
    <circle cy="-3" r="4" fill="#ffd27a"/><circle cy="-3" r="2" fill="#ffffff"/>`,
  extractor: `<rect x="-11" y="-6" width="24" height="19" fill="#000" opacity="0.2"/>
    <rect x="2" y="-13" width="3" height="20" fill="#c9d0d6" stroke="#2b3038" stroke-width="0.8"/><circle cx="9" cy="-3" r="4" fill="#dfe5f0" stroke="#3a4250" stroke-width="0.9"/>
    <path d="M-10 10 V-2 L-6 -6 V-2 L-2 -6 V-2 L2 -6 V10 Z" fill="#7d8b9a" stroke="#2b3038" stroke-width="1"/><path d="M-8 3 H0" stroke="#f2d98a" stroke-width="1.6"/>`,
  uranium: `<ellipse cx="1" cy="4" rx="8" ry="3.5" fill="#000" opacity="0.2"/>
    <path d="M-8 2 L-5 -5 L1 -7 L6 -4 L8 2 L4 6 L-4 5 Z" fill="#3f4a38" stroke="#20281c" stroke-width="1"/>
    <path d="M-5 -5 L1 -7 L6 -4 L2 0 L-4 -1 Z" fill="#5b6b4c"/>
    <path d="M-4 3 L-2 -1 L0 3 Z M2 0 L4 -4 L5.5 0 Z" fill="#9dff7a"/>
    <circle cx="-3" cy="2" r="1.8" fill="#b8ff8a"/><circle cx="3" cy="-2.5" r="1.5" fill="#b8ff8a"/><circle cx="4.5" cy="2.5" r="1.1" fill="#f2ffe8"/>`,
  nuclear: `<rect x="-12" y="-4" width="26" height="17" fill="#000" opacity="0.2"/>
    <path d="M2 11 C3.5 4 3.5 -2 1.5 -9 L10.5 -9 C8.5 -2 8.5 4 10 11 Z" fill="#d9dee3" stroke="#59636d" stroke-width="1"/>
    <path d="M1.8 -6 L10.2 -6" stroke="#aab3bc" stroke-width="1"/>
    <circle cx="4" cy="-12" r="2.6" fill="#f2f4f6" opacity="0.85"/><circle cx="8" cy="-13.5" r="2.1" fill="#f2f4f6" opacity="0.7"/>
    <rect x="-12" y="3" width="14" height="8" fill="#b8c0c8" stroke="#59636d" stroke-width="1"/>
    <path d="M-11 3 A6 6 0 0 1 1 3 Z" fill="#e7ebef" stroke="#59636d" stroke-width="1"/>
    <circle cx="-5" cy="7" r="1.6" fill="#9dff7a" stroke="#2f5a22" stroke-width="0.6"/>`,
  dock: `<rect x="-13" y="-9" width="28" height="22" rx="2" fill="#000" opacity="0.22"/>
    <rect x="-14" y="-11" width="28" height="22" rx="2.5" fill="#2b2f38" stroke="#14161b" stroke-width="1"/>
    <path d="M-14 -6 H14 M-14 6 H14" stroke="#3d434f" stroke-width="1"/>
    <circle cx="-11" cy="-9" r="0.9" fill="#ff8a2a"/><circle cx="-5" cy="-9" r="0.9" fill="#ff8a2a"/><circle cx="1" cy="-9" r="0.9" fill="#ff8a2a"/><circle cx="7" cy="-9" r="0.9" fill="#ff8a2a"/>
    <circle cx="-11" cy="9" r="0.9" fill="#ff8a2a"/><circle cx="-5" cy="9" r="0.9" fill="#ff8a2a"/><circle cx="1" cy="9" r="0.9" fill="#ff8a2a"/><circle cx="7" cy="9" r="0.9" fill="#ff8a2a"/>
    <path d="M-12 -3 L-9 -5 H-3 V5 H-9 L-12 3 Z" fill="#3d434f" stroke="#14161b" stroke-width="0.8"/>
    <path d="M6 -4 H10 L12 -2 V2 L10 4 H6 Z" fill="#3d434f" stroke="#14161b" stroke-width="0.8"/>
    <path d="M10 0 L14 -2.5 M10 0 L14 2.5" stroke="#3d434f" stroke-width="1.4"/>
    <circle cx="1.5" r="5.2" fill="#14161b"/><circle cx="1.5" r="4.6" fill="none" stroke="#ff6a2a" stroke-width="1.3"/><circle cx="1.5" r="4.6" fill="none" stroke="#3d434f" stroke-width="1.3" stroke-dasharray="2.4 1.2"/>
    <circle cx="1.5" r="2" fill="#ff5a1f"/><circle cx="1.5" r="0.9" fill="#ffe0a0"/>`,
  fuel: `<path d="M0 -11 C4 -5 8 -1 8 4 A8 8 0 0 1 -8 4 C-8 -1 -4 -5 0 -11 Z" fill="#5fc4f0" stroke="#1d5a7a" stroke-width="1.2"/>
    <path d="M-4.5 3 A4.5 4.5 0 0 0 0 7.5" stroke="#d8f3ff" stroke-width="1.6" fill="none" stroke-linecap="round"/>`,
  tree: `<ellipse cx="1" cy="11.5" rx="7.5" ry="2" fill="#000" opacity="0.22"/>
    <path d="M-1.8 4 L-2.4 11.5 H2.4 L1.8 4 Z" fill="#8a5a32" stroke="#4a2e18" stroke-width="0.9" stroke-linejoin="round"/>
    <g stroke="#1f4a1c" stroke-width="1.6"><circle cx="-5.5" cy="1" r="5"/><circle cx="5.5" cy="1" r="5"/><circle cx="0" cy="-5" r="7"/><circle cx="0" cy="2.5" r="5"/></g>
    <g fill="#3f8a36"><circle cx="-5.5" cy="1" r="5"/><circle cx="5.5" cy="1" r="5"/><circle cx="0" cy="-5" r="7"/><circle cx="0" cy="2.5" r="5"/></g>
    <circle cx="3.5" cy="2.5" r="3.6" fill="#33752d"/><circle cx="-2.5" cy="-7" r="3.8" fill="#58a845"/>
    <circle cx="-6.5" cy="-0.5" r="2.4" fill="#58a845"/><circle cx="-3.5" cy="-8.3" r="1.6" fill="#8fd16a"/><circle cx="-7.3" cy="-1.5" r="0.9" fill="#8fd16a"/>`,
  rock: `<ellipse cx="1" cy="4" rx="8" ry="3.5" fill="#000" opacity="0.2"/>
    <path d="M-8 3 L-6 -4 L-1 -7 L5 -5 L8 1 L5 5 L-4 6 Z" fill="#8e959c" stroke="#5f666d" stroke-width="1"/>
    <path d="M-6 -4 L-1 -7 L5 -5 L1 -1 L-4 0 Z" fill="#bcc2c8"/>`,
  ore: `<ellipse cx="1" cy="4" rx="8" ry="3.5" fill="#000" opacity="0.2"/>
    <path d="M-8 2 L-5 -5 L1 -7 L6 -4 L8 2 L4 6 L-4 5 Z" fill="#7a5040" stroke="#45291f" stroke-width="1"/>
    <path d="M-5 -5 L1 -7 L6 -4 L2 0 L-4 -1 Z" fill="#a96d52"/>
    <circle cx="-3" cy="2" r="1.1" fill="#d6e1ea"/><circle cx="3" cy="-2.5" r="0.9" fill="#d6e1ea"/>`,
  boat: `<path d="M-12 0 H12 L8 7 H-8 Z" fill="#a67c52" stroke="#5a3d22" stroke-width="1"/>
    <path d="M0 -12 V0" stroke="#5a3d22" stroke-width="1.5"/><path d="M1 -11 L10 -3 H1 Z" fill="#f4f1e6" stroke="#8d969e" stroke-width="0.6"/>`,
  // trains, seen from above and facing right (drawn turned along the track)
  engine: `<rect x="-13" y="-5" width="26" height="10" fill="#b8432f" stroke="#5a1f18" stroke-width="1"/>
    <rect x="10" y="-2.5" width="2.5" height="5" fill="#f2c14e"/>`,
  wagon: `<rect x="-13" y="-5" width="26" height="10" fill="#2f3540" stroke="#14171b" stroke-width="1"/>`,
};
SHAPES.ship = SHAPES.boat;   // cargo boats on sea routes look like the expedition boat unless sprites/ship.png says otherwise
// SPR holds each sprite as an SVG image; RAS holds it drawn once into two small bitmaps (large and small).
// The map draws from RAS: stamping a bitmap is many times faster than drawing an SVG image, which the
// browser re-renders from its shapes on every draw, and a forest is thousands of draws a frame.
const SVG = {}, SPR = {}, RAS = {};
for (const [name, inner] of Object.entries(SHAPES)) {
  SVG[name] = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-15 -15 30 30" width="64" height="64">${inner}</svg>`;
  const img = new Image();
  img.onload = () => {
    if (PIXEL_ART.has(name)) return;   // a pixel-art PNG already took this sprite's place
    RAS[name] = [128, 40].map(px => {
      const c = document.createElement('canvas');
      c.width = c.height = px;
      c.getContext('2d').drawImage(img, 0, 0, px, px);
      return c;
    });
  };
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(SVG[name]);
  SPR[name] = img;
}

// A crate: what a new item shows until its picture has loaded, if nothing is drawn for it here
const STAND_IN = '<path d="M-11 -9 H11 V11 H-11 Z" fill="#a0683e" stroke="#3e2414" stroke-width="2"/><path d="M-11 -9 L11 11 M11 -9 L-11 11" stroke="#6e4426" stroke-width="2"/>';
// An item's pictures that have no drawing here (its Moon card, the harbour house of a port ...) come as PNGs, and its home
// card's drawing stands in until they load. Which picture goes where: `pictures` in items.js.
for (const { pictures: P } of Object.values(ITEMS)) for (const w in P) for (const place in P[w]) {
  if (place !== 'turning') for (const name of [P[w][place]].flat()) SHAPES[name] = SHAPES[name] || SHAPES[P.base.card] || STAND_IN;
}
// The houses round a city are skins of their own: the Moon's are habitats under heaps of moon dust (tools/moon_town_sprites.py)
Object.assign(SHAPES, { moonHouse: SHAPES.house, moonHouseB: SHAPES.house, moonHouseC: SHAPES.house, moonHouse2: SHAPES.house2,
  moonHouse2B: SHAPES.house2, moonHouse3: SHAPES.house3, moonHouse3B: SHAPES.house3 });
for (const n of ['ruinHouse', 'ruinHouse2', 'ruinHouse3', 'moonRuinHouse']) SHAPES[n] = SHAPES.ruin;
// the nuclear silo's Moon card: its plate in grey regolith instead of olive (drawn, no PNG)
SVG.moonNuke = SVG.nuke.replace('#4f5a44', '#8a857c').replace('#1d2318', '#3f3c38');
// Which picture an item has in a place ('card', 'map' ...) on a world: the world's own, else that of the world it copies,
// and so on down to home. One that hasn't loaded is passed over (`loaded`: where to look, RAS for the map and SVG for cards).
// `l`: which one, where there's a picture for each city level (0 = Village); the last one goes for every level above it.
function pictureFor(type, world, place, loaded = RAS, l = 0) {
  const P = ITEMS[type].pictures;
  let name;
  for (let w = world; w; w = WORLDS[w].copies) {
    const p = P[w] && P[w][place];
    if (!p) continue;
    name = Array.isArray(p) ? p[Math.min(l, p.length - 1)] : p;
    if (loaded[name]) return name;
  }
  return name;
}
// a building from further away, and while you place it: its whole picture
const skinOf = (type, i, l = 0) => pictureFor(type, worldAt(i), 'far', RAS, l) || pictureFor(type, worldAt(i), 'map', RAS, l) || ITEMS[type].pictures.base.card;
// which of its pictures a building wears (`map`, `top`, `far` may be one for each level): a turret's grow with it
const pictureLevel = b => (b.type === 'turret' && b.lvl) || 0;
// a vehicle's turning pictures (see ANG): on the Moon a truck is a crawler on tracks
const turningSkin = (type, world) => pictureFor(type, world, 'turning', ANG) || type;
// a settlement's centre at level l (0-based): a village to a capital, home or Moon look
const settleSprite = (b, l) => pictureFor('settlement', worldAt(b.i), 'map', RAS, l);
// a world's great city (level index 6, the Moonopolis) is drawn from a 64x64 sprite at the same pixel size as the others:
// 8.5 tiles across, its centre lifted so its domes stand on the city's tile (look.topCity in the world's sheet). Other
// levels: their 32x32 centre, bigger as they grow.
const BIG_CITY = 6;
const bigCity = (b, lvl) => (lvl >= BIG_CITY && worldOf(b.i).look.topCity) || null;
// Earth's cities, one picture for each level (tools/city-ladder/sprites.py and tools/city_sprites.py), each taller and
// wider than the one before: `tiles` across, the big ones lifted so their foot stays on their tile; their houses
// (sprawlOf): `n` of them, out to `reach` tiles. Keyed by picture, so other worlds keep their own.
const GROWN_CITY = {
  settle1: { tiles: 2.5, n: 14, reach: 3.2 }, township: { tiles: 2.6, n: 18, reach: 3.7 }, settle2: { tiles: 2.85, n: 22, reach: 4.3 },
  borough: { tiles: 2.95, n: 27, reach: 4.8 }, city: { tiles: 3.6, n: 34, reach: 5.6 }, grandCity: { tiles: 4, n: 42, reach: 6.2 },
  cityMetro: { tiles: 4.6, n: 50, reach: 6.8 }, supercity: { tiles: 5, n: 61, reach: 7.5 }, cityMega: { tiles: 5.6, n: 72, reach: 8.2 },
  hypercity: { tiles: 6.2, n: 82, reach: 8.8 }, ultracity: { tiles: 6.8, n: 92, reach: 9.3 }, cityMegalo: { tiles: 7.4, n: 102, reach: 9.8 },
  titanopolis: { tiles: 8, n: 114, reach: 10.4 }, gigalopolis: { tiles: 8.8, n: 126, reach: 11 }, teralopolis: { tiles: 9.7, n: 138, reach: 11.6 },
  ecumenopolis: { tiles: 10.6, n: 150, reach: 12.2 },
};
const grownCity = (b, lvl) => !bigCity(b, lvl) && GROWN_CITY[settleSprite(b, lvl)] || null;
const citySpriteSize = (b, lvl, z) => z * (bigCity(b, lvl)?.tiles || grownCity(b, lvl)?.tiles || 2.5 + lvl * 0.35);
const citySpriteLift = (b, lvl) => { const g = grownCity(b, lvl); return bigCity(b, lvl)?.lift || (g?.tiles >= 4 ? g.tiles * 0.41 - 1 : 0); };
// how big a city looks for its dot, icon and rings: Earth's 16 levels in steps half as big as another world's
const cityBulk = (b, lvl = settlementLevel(b)) => worldOf(b.i) === HOME ? lvl / 2 : lvl;
// a city's houses on Earth (d: 0 middle, 1 edge): townhouses from Borough up, office blocks inside them from Grand City
// up, glass towers here and there in the middle from Megalopolis up; cottages at the edge. The middle grows with the city.
const TOWER_CITY = 11, towersTo = lvl => lvl >= TOWER_CITY ? 0.3 + (lvl - TOWER_CITY) * 0.075 : 0;
function grownHouse(lvl, d, x, y) {
  if (d < towersTo(lvl) && hash2(x, y, 78) >= 0.5) return 'house4';
  return lvl >= 5 && d < 0.36 + (lvl - 5) * 0.045 ? 'house3' : lvl >= 3 && d < Math.min(0.94, 0.42 + (lvl - 3) * 0.05) ? 'house2' : 'house';
}
// a city's ruins look like the city it was, broken: its roofs fallen in, its walls snapped, its colours burnt to ash, a
// heap of rubble round its feet (sprites ruin1-4 and moonRuin1-4, made from the city sprites by tools/pixel_sprites.py).
// (Until they load the old drawn ruins stand in.) Its houses lie in ruins round it too (ruinHouse*).
const ruinSprite = (b, l = settlementLevel(b)) => { const n = pictureFor('settlement', worldAt(b.i), 'ruin', RAS, l); return RAS[n] ? n : 'ruin'; };
const RUIN_HOUSES = { home: { house: 'ruinHouse', house2: 'ruinHouse2', house3: 'ruinHouse3', house4: 'ruinHouse3' }, moon: { house: 'moonRuinHouse', house2: 'moonRuinHouse', house3: 'moonRuinHouse' }, };
const housesAt = h => worldOf(idx(h.x, h.y)).look.houses;   // which set of houses its world has
const ruinHouseLook = h => { const n = RUIN_HOUSES[housesAt(h)][h.type]; return RAS[n] ? n : null; };
// Pixel-art skins. Put a PNG named after any SHAPES key in prototype/sprites/ (sprites/boat.png,
// sprites/settle1.png, ...) and list the name in sprites/sprites.json: it replaces the drawn shape on the map
// and in the HUD. Anything not listed keeps its drawn shape. See sprites/README.md.
// A PNG's square fills the same square as the shape's 30-unit box, and its pixels stay hard-edged:
// scaled up by a whole number with smoothing off, so a 32x32 drawing never blurs.
const PIXEL_ART = new Set();   // sprite names now drawn from a PNG
function pixelCanvas(img, k) {
  const c = document.createElement('canvas');
  c.width = img.width * k; c.height = img.height * k;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.drawImage(img, 0, 0, c.width, c.height);
  return c;
}
function applyPixelSprite(name, img) {
  const big = pixelCanvas(img, Math.max(1, Math.floor(128 / img.width)));
  PIXEL_ART.add(name);
  RAS[name] = [big, pixelCanvas(img, 1)];
  const url = big.toDataURL();
  const spr = new Image(); spr.src = url; SPR[name] = spr;
  SVG[name] = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${big.width} ${big.height}" width="64" height="64">` +
    `<image href="${url}" width="${big.width}" height="${big.height}" style="image-rendering:pixelated"/></svg>`;
}
// The pictures other worlds have of their own wait until someone lives there (livedOn), but for a great city: the tech tree
// shows it. `w`: that world; without it, all the rest.
const pictureWorld = name => Object.keys(WORLDS).find(k => WORLDS[k].look.dusty && name.startsWith(k) && !name.endsWith('Settle5'));
function loadPixelSprites(w) {
  const stamp = Date.now();   // skip the browser cache, so a re-saved PNG shows on the next reload
  fetch('sprites/sprites.json?t=' + stamp)
    .then(r => r.ok ? r.json() : []).catch(() => [])
    .then(names => Promise.all(names.filter(name => pictureWorld(name) === w).map(name => new Promise(done => {
      if (!SHAPES[name]) { console.warn(`sprites.json: "${name}" is not a sprite name`); return done(); }
      const img = new Image();
      img.onload = () => { applyPixelSprite(name, img); done(); };
      img.onerror = () => { console.warn(`sprites/${name}.png did not load; keeping the drawn ${name}`); done(); };
      img.src = `sprites/${name}.png?t=${stamp}`;
    }))))
    .then(() => {
      if (!PIXEL_ART.size) return;
      try { iconFill(); renderBuildBar(); if (menuOpen) renderBuildMenu(); } catch (e) { /* the HUD isn't built yet; it will use the PNGs when it is */ }
    });
}
loadPixelSprites();
// Effect strips (sprites/blastS.png ...): one row of square frames, left to right, played once over the effect's
// life. Each is optional: without its PNG the effect is drawn by code as before. Drawn by tools/pixel_sprites.py.
//   blastS: a mortar shell hitting the ground · blastM: a missile · blastA: a shell shot down in the air · scorch: 1 frame
const FX = {};
for (const name of ['blastS', 'blastM', 'blastA', 'scorch']) {
  const img = new Image();
  img.onload = () => { FX[name] = { img, n: img.height, frames: Math.max(1, Math.round(img.width / img.height)) }; };
  img.src = `sprites/${name}.png?t=${Date.now()}`;
}
// Angle skins (sprites/angles/<name>.png, drawn by tools/vehicle_angles.py): a strip of square frames (24: one per
// 15 degrees of heading on the screen), from facing right round through facing down. A vehicle wears the frame
// nearest the way it's heading. `scale`: how much bigger than the old one-view sprite the frame is drawn, since the
// model fills less of its square. Without the PNG the vehicle keeps its old turned sprite.
const ANG = {}, ANG_SCALE = { truck: 1.6, crawler: 1.6, boat: 1.55, ship: 1, engine: 1.55, wagon: 1.55, wagonFull: 1.55 };
for (const name of Object.keys(ANG_SCALE)) {
  const img = new Image();
  img.onload = () => { ANG[name] = { img, n: img.height, frames: Math.max(1, Math.round(img.width / img.height)) }; };
  img.src = `sprites/angles/${name}.png?t=${Date.now()}`;
}
// the heading on screen of something at world (wx, wy) heading world angle a (the view can be turned or warped)
function screenAngle(wx, wy, a) {
  const [x0, y0] = toScreen(wx, wy), [x1, y1] = toScreen(wx + Math.cos(a) * 0.25, wy + Math.sin(a) * 0.25);
  return Math.atan2(y1 - y0, x1 - x0);
}
// an angle skin at a screen point, `size` as the old sprite's square, facing screen angle `ang`; false if not loaded
function drawAngled(name, sx, sy, size, ang) {
  const A = ANG[name];
  if (!A) return false;
  const k = ((Math.round(ang / (Math.PI * 2 / A.frames)) % A.frames) + A.frames) % A.frames, s = size * ANG_SCALE[name];
  const smooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = s * dpr < A.n;       // pixel art: hard edges when enlarged
  ctx.drawImage(A.img, k * A.n, 0, A.n, A.n, sx - s / 2, sy - s / 2, s, s);
  ctx.imageSmoothingEnabled = smooth;
  return true;
}
// a wake behind something sailing screen-direction (dx, dy) from (sx, sy): two white lines spreading back from its
// stern, and foam that drifts back along them. k: 0..1, how fast it's going; len: how long the wake is
function drawWake(sx, sy, dx, dy, len, k, seed = 0) {
  if (k < 0.05) return;
  const nx = -dy, ny = dx, a = 0.45 * k;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    const g = ctx.createLinearGradient(sx, sy, sx - dx * len, sy - dy * len);
    g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx - dx * len + nx * side * len * 0.35, sy - dy * len + ny * side * len * 0.35);
    ctx.lineWidth = Math.max(1, len * 0.07); ctx.strokeStyle = g; ctx.stroke();
  }
  ctx.fillStyle = `rgba(255,255,255,${a * 0.9})`;
  for (let i = 0; i < 4; i++) {                    // foam: each fleck runs back along the wake and fades
    const u = (game.time * 0.9 + i / 4 + seed * 0.37) % 1, side = i % 2 ? 1 : -1, r = Math.max(1, len * 0.05 * (1 - u));
    ctx.globalAlpha = 1 - u;
    ctx.fillRect(sx - dx * len * u + nx * side * len * 0.3 * u - r / 2, sy - dy * len * u + ny * side * len * 0.3 * u - r / 2, r, r);
  }
  ctx.globalAlpha = 1; ctx.lineCap = 'butt';
}
const DUST = { grass: '#b8a27a', desert: '#e3cf9a', mountain: '#a49a8c', ice: '#eef3f6' };
const worldDust = w => `rgb(${rgbStr(w.look.dustTint.map(c => Math.min(255, c * (w.look.dust[0] + w.look.dust[1]) / 2)))})`;   // (another world's, as light and tinted as what its rockets throw up)
// dust kicked up behind a truck going screen-direction (dx, dy) from its rear (sx, sy), in the ground's colour
function drawDust(sx, sy, dx, dy, size, k, col) {
  if (k < 0.1) return;
  for (let i = 0; i < 5; i++) {
    const u = (game.time * 1.6 + i / 5) % 1, wob = Math.sin(i * 2.3 + game.time * 3) * size * 0.12;
    const r = size * (0.1 + 0.2 * u);
    ctx.globalAlpha = 0.7 * Math.min(1, k * 1.5) * (1 - u);
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.arc(sx - dx * size * 0.7 * u - dy * wob, sy - dy * size * 0.7 * u + dx * wob - size * 0.1 * u, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}
// frame `f` of a strip, `size` px square, with its anchor (cx, cy: 0..1 across the frame) on the screen point
function drawFx(fx, f, sx, sy, size, cy = 0.5, rot = 0, alpha = 1) {
  const smooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = size * dpr < fx.n;    // hard pixels when enlarged, smooth when shrunk
  if (alpha !== 1) ctx.globalAlpha = alpha;
  if (rot) { ctx.save(); ctx.translate(sx, sy); ctx.rotate(rot); sx = 0; sy = 0; }
  ctx.drawImage(fx.img, f * fx.n, 0, fx.n, fx.n, sx - size / 2, sy - size * cy, size, size);
  if (rot) ctx.restore();
  if (alpha !== 1) ctx.globalAlpha = 1;
  ctx.imageSmoothingEnabled = smooth;
}

// A port faces the real sea: a wooden pier from its tile out over the water, a boat moored at the end (bobbing),
// and the harbour house mirrored so its crane reaches toward the water.
const portPiers = new WeakMap();                   // per port: { vx, vy, len } in tiles (the sea never changes)
function portPier(b) {
  let P = portPiers.get(b);
  if (P) return P;
  const S = nukeSeaOf(b), x = b.i % W + 0.5, y = ((b.i / W) | 0) + 0.5;
  let len = 1.4;
  for (let d = 0.5; d <= 4; d += 0.25) {           // walk out until the pier is over water, then a little further
    const tx = Math.floor(x + S.vx * d), ty = Math.floor(y + S.vy * d);
    if (inb(tx, ty) && biome[idx(tx, ty)] === OCEAN) { len = Math.min(3, d + 0.9); break; }
  }
  P = { vx: S.vx, vy: S.vy, len };
  portPiers.set(b, P);
  return P;
}
function drawPort(b, z, k) {
  const P = portPier(b), x = b.i % W + 0.5, y = ((b.i / W) | 0) + 0.5;
  const [sx, sy] = toScreen(x, y), [ex, ey] = toScreen(x + P.vx * P.len, y + P.vy * P.len);
  const L = Math.hypot(ex - sx, ey - sy) || 1, dx = (ex - sx) / L, dy = (ey - sy) / L, u = z * k;
  // the pier: planks across a wooden deck, posts down its sides, a dark rim
  ctx.save(); ctx.translate(sx, sy); ctx.rotate(Math.atan2(dy, dx));
  const w = u * 0.36, R = (x0, y0, ww, hh, c) => { ctx.fillStyle = c; ctx.fillRect(x0, y0, ww, hh); };
  R(0, -w / 2 - 1, L + 1, w + 2, '#2a1f1a');
  R(0, -w / 2, L, w, '#a67c52'); R(0, -w / 2, L, w * 0.2, '#c99a6a'); R(0, w / 2 - w * 0.18, L, w * 0.18, '#6b4a2b');
  const gap = Math.max(3, u * 0.16);
  for (let t = u * 0.45; t < L - 1; t += gap) R(t, -w / 2, Math.max(1, u * 0.025), w, '#7d5a3a');
  for (let t = u * 0.6; t < L; t += u * 0.55) { R(t - u * 0.05, -w / 2 - u * 0.07, u * 0.1, u * 0.07, '#4e3a2b'); R(t - u * 0.05, w / 2, u * 0.1, u * 0.07, '#4e3a2b'); }
  ctx.restore();
  // a boat tied up beside the pier's end, rocking on the swell
  const side = dx < 0 ? -1 : 1, px = -dy * side, py = dx * side;   // the pier's side away from the viewer's left
  const bob = Math.sin(game.time * 1.8 + b.i % 7) * u * 0.04;
  const bx = ex - dx * u * 0.35 + px * u * 0.5, by = ey - dy * u * 0.35 + py * u * 0.5 + bob;
  if (!drawAngled('boat', bx, by, u * 0.95, Math.atan2(dy, dx))) drawTurnedSprite('boat', bx, by, u * 0.95, 0, dx < -0.2);
  // the harbour house, a little inland, its crane toward the sea
  drawTurnedSprite(pictureFor('port', worldAt(b.i), 'map'), sx - dx * u * 0.18, sy - dy * u * 0.18 - u * 0.1, u * 1.3, 0, dx < -0.2);
}
// A station sits on its real rail line: the track runs through its tile along the way its rail leaves (ending in
// a buffer stop behind it), the hall stands beside the track, and a truck waits by the hall, ready to launch.
// A station with no rail yet gets a short stretch of track, buffers at both ends.
// where a station's track runs and its hall stands on screen (shared by drawing and clicking: the hall is what you click)
function stationGeom(b, z, k) {
  const x = b.i % W + 0.5, y = ((b.i / W) | 0) + 0.5, L = game.links.find(q => q.kind === 'rail' && (q.a === b.i || q.b === b.i));
  let vx = 1, vy = 0;
  if (L) {
    const n = L.path.length - 1, t = L.path[L.a === b.i ? Math.min(1, n) : Math.max(0, n - 1)], [tx, ty] = tileCenter(t);
    const d = Math.hypot(tx - x, ty - y);
    if (d > 0.01) { vx = (tx - x) / d; vy = (ty - y) / d; }
  }
  const [sx, sy] = toScreen(x, y), [ax, ay] = toScreen(x + vx, y + vy);
  const D = Math.hypot(ax - sx, ay - sy) || 1, dx = (ax - sx) / D, dy = (ay - sy) / D, u = z * k, nx = -dy, ny = dx;
  const side = ny < 0 || (Math.abs(ny) < 0.2 && nx < 0) ? 1 : -1, px = nx * side, py = ny * side;
  const off = u * (0.55 + 0.4 * Math.abs(px));     // the hall is wider than it is tall: further out beside an upright track
  return { L, sx, sy, dx, dy, nx, ny, u, px, hx: sx + px * off - dx * u * 0.15, hy: sy + py * off - dy * u * 0.15 };
}
// is screen point (x, y) on a station's hall as drawn?
function onStationHall(b, z, x, y) {
  const g = stationGeom(b, z, popScale(b));
  return Math.abs(x - g.hx) < g.u * 0.62 && Math.abs(y - (g.hy - g.u * 0.2)) < g.u * 0.55;
}
function drawRailStation(b, z, k) {
  const { L, sx, sy, dx, dy, nx, ny, u, px, hx, hy } = stationGeom(b, z, k);
  // the track: sleepers, then two rails, the way strokeRoute draws a rail line, so it runs on into the line
  const back = u * 0.9, front = L ? u * 0.5 : u * 0.9;
  const seg = () => { ctx.beginPath(); ctx.moveTo(sx - dx * back, sy - dy * back); ctx.lineTo(sx + dx * front, sy + dy * front); };
  ctx.lineCap = 'butt';
  seg(); ctx.setLineDash([Math.max(1.5, z * 0.13), Math.max(3, z * 0.3)]);
  ctx.lineWidth = Math.max(4, z * 0.6); ctx.strokeStyle = worldOf(b.i).look.sleepers; ctx.stroke(); ctx.setLineDash([]);
  for (const o of [-0.13, 0.13]) {
    ctx.beginPath(); ctx.moveTo(sx - dx * back + nx * o * u, sy - dy * back + ny * o * u); ctx.lineTo(sx + dx * front + nx * o * u, sy + dy * front + ny * o * u);
    ctx.lineWidth = Math.max(1, z * 0.06); ctx.strokeStyle = '#59616a'; ctx.stroke();
  }
  const buffer = (px, py) => {                      // a buffer stop: a red beam across the end of the track
    ctx.beginPath(); ctx.moveTo(px - nx * u * 0.24, py - ny * u * 0.24); ctx.lineTo(px + nx * u * 0.24, py + ny * u * 0.24);
    ctx.lineWidth = Math.max(2, u * 0.12); ctx.strokeStyle = '#2a1f1a'; ctx.stroke();
    ctx.lineWidth = Math.max(1, u * 0.07); ctx.strokeStyle = '#c9553a'; ctx.stroke();
  };
  buffer(sx - dx * back, sy - dy * back);
  if (!L) buffer(sx + dx * front, sy + dy * front);
  // the hall beside the track, on the side away from the viewer (up the screen), and a truck parked by it
  // the truck stands beside the hall: toward the track's buffer end, or (by an upright track) on the hall's far side
  const tdir = Math.abs(dx) > 0.35 ? -Math.sign(dx) : Math.sign(px) || 1;
  const tx = hx + tdir * u * 0.95, ty = hy + u * 0.12;
  const veh = turningSkin('truck', worldAt(b.i));                // (on the Moon a crawler waits there)
  const truck = () => drawAngled(veh, tx, ty, u * 0.7, tdir < 0 ? Math.PI : 0) || drawTurnedSprite('truck', tx, ty, u * 0.7, 0, tdir < 0);
  if (ty < hy) truck();
  drawTurnedSprite(pictureFor('station', worldAt(b.i), 'map'), hx, hy - u * 0.2, u * 1.3);
  if (ty >= hy) truck();
}
function drawSprite(name, wx, wy, sizePx, alpha = 1) {
  const ras = RAS[name];
  if (!ras) return;
  const img = sizePx * dpr <= 44 ? ras[1] : ras[0];
  const [sx, sy] = toScreen(wx, wy), r = sizePx / 2 + 40;
  if (sx < -r || sy < -r || sx > cw + r || sy > ch + r) return;   // (off screen)
  if (alpha !== 1) ctx.globalAlpha = alpha;
  const smooth = ctx.imageSmoothingEnabled;
  if (PIXEL_ART.has(name)) ctx.imageSmoothingEnabled = sizePx * dpr < img.width;   // pixel art: hard edges when enlarged
  ctx.drawImage(img, sx - sizePx / 2, sy - sizePx / 2, sizePx, sizePx);
  ctx.imageSmoothingEnabled = smooth;
  if (alpha !== 1) ctx.globalAlpha = 1;
}

// a sprite at a screen point, turned to `ang` (sprites face right) or mirrored left-right
function drawTurnedSprite(name, sx, sy, size, ang = 0, mirror = false) {
  const ras = RAS[name];
  if (!ras) return;
  const img = size * dpr <= 44 ? ras[1] : ras[0], smooth = ctx.imageSmoothingEnabled;
  if (PIXEL_ART.has(name)) ctx.imageSmoothingEnabled = size * dpr < img.width;
  ctx.save(); ctx.translate(sx, sy); ctx.rotate(ang); if (mirror) ctx.scale(-1, 1);
  ctx.drawImage(img, -size / 2, -size / 2, size, size);
  ctx.restore();
  ctx.imageSmoothingEnabled = smooth;
}
// Defences whose top turns to face what they shoot at (an item with a `top`: see items.js). The base stays put; the top
// (drawn pointing right) turns towards b.aim, which is set each time it fires, and kicks back on a shot (a turret rattles
// for as long as it keeps firing).
// the top's angle in the world, turned a little further towards its target since the last frame
// (picture-only state: it isn't saved, so a loaded game starts every top at rest)
function defenceAngle(b) {
  const P = ITEMS[b.type].top, t = game.time;
  if (b.topA == null) { b.topA = P.rest; b.topT = t; }
  const dt = clamp(t - b.topT, 0, 0.25);
  b.topT = t;
  if (b.aim) {
    const [cx, cy] = tileCenter(b.i), dx = b.aim[0] - cx, dy = b.aim[1] - cy;
    if (dx * dx + dy * dy > 0.01) {
      const want = Math.atan2(dy, dx), d = Math.atan2(Math.sin(want - b.topA), Math.cos(want - b.topA));
      b.topA += clamp(d, -P.turn * dt, P.turn * dt);
    }
  }
  return b.topA;
}
// each level of turret: where its barrels' ends are (tiles ahead of its middle, and to each side), its shots' colour, and its glow
const TURRET_GUNS = [{ tip: 0.52, side: [0], shot: '255,236,150' }, { tip: 0.72, side: [-0.14, 0.14], shot: '255,226,140', glow: '255,170,50' },
  { tip: 0.86, side: [-0.29, -0.1, 0.1, 0.29], shot: '255,106,53', glow: '255,70,30' }];
function drawDefence(b, z) {
  const P = ITEMS[b.type].top, w = worldAt(b.i), l = pictureLevel(b);
  const pick = place => { const n = pictureFor(b.type, w, place, RAS, l); return RAS[n] ? n : pictureFor(b.type, w, place); };   // (a level's picture not in yet: the first one)
  const base = pick('map'), top = pick('top');
  const [x, y] = tileCenter(b.i), size = z * buildingTiles(b), a = defenceAngle(b) + cam.rot;
  const glow = b.type === 'turret' && TURRET_GUNS[l].glow;
  if (glow) {                                      // a soft glow under it that breathes, and flares while it fires
    const [gx, gy] = toScreen(x, y), hot = b.fire != null && game.time - b.fire < 0.6;
    const pulse = 0.55 + 0.45 * Math.sin(performance.now() / 320), R = size * (hot ? 1 : 0.8);
    const grd = ctx.createRadialGradient(gx, gy, size * 0.1, gx, gy, R);
    grd.addColorStop(0, `rgba(${glow},${(hot ? 0.8 : 0.5) * pulse})`); grd.addColorStop(1, `rgba(${glow},0)`);
    ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(gx, gy, R, 0, Math.PI * 2); ctx.fill();
  }
  drawSprite(base, x, y, size);
  const since = game.time - (b.fire == null ? -9 : b.fire);
  let kick = 0;
  if (P.burst) { if (since < 0.15) kick = (game.time * 16) % 1 < 0.5 ? 1 : 0.35; }
  else if (since < 0.3) kick = (1 - since / 0.3) ** 2;
  const [sx, sy] = toScreen(x, y), back = kick * P.kick * size;
  drawTurnedSprite(top, sx - Math.cos(a) * back, sy - Math.sin(a) * back, size, a);
}

// The houses around a settlement are drawn, not built: more of them (and bigger ones) as it grows.
// Always the same spots for the same settlement, skipping water, deposits and real buildings.
// (Only a few are worked out again at a time: every town at once is a hitch on a phone. The others keep the houses they had
// until their turn, a moment later: see sprawlAhead.)
const sprawlTurn = { at: -1e9, left: 0 };
function sprawlOf(b) {
  const lvl = settlementLevel(b), big = !!bigCity(b, lvl), g = grownCity(b, lvl);   // (a Moonopolis: a wider, denser ring of domes)
  const n = Math.min(big ? 70 : g ? g.n : lvl >= 4 ? 36 : 26, Math.floor(settlementCap(b) / 8));
  if (b._n === n && b._lvl === lvl && b._g === (g?.n || 0)) return b.sprawl;   // (_g: its picture's growth, once that picture has loaded)
  if (b.sprawl && b._lvl === lvl && b._g === (g?.n || 0)) {
    const now = performance.now();
    if (now - sprawlTurn.at > 12) { sprawlTurn.at = now; sprawlTurn.left = 8; }
    if (sprawlTurn.left-- <= 0) return b.sprawl;
  }
  const side = sideOf(b.i), cx = b.i % W, cy = (b.i / W) | 0, out = [], used = new Set([b.i]), S = g?.tiles >= 4 ? g.tiles : 0;
  // a city reaches far enough to meet its neighbours: a spot goes to the city it lies deeper inside, each by its own
  // reach (so a giant's houses don't stop halfway to a village), and every city keeps the 3 tiles round itself
  const near = [];
  if (g) for (const o of game.buildings) {
    if (o === b || o.type !== 'settlement') continue;
    const x = o.i % W, y = (o.i / W) | 0;
    if (Math.abs(x - cx) > 25 || Math.abs(y - cy) > 25) continue;
    const reach = grownCity(o, settlementLevel(o))?.reach || 5;
    if (Math.hypot(x - cx, y - cy) >= g.reach + reach) continue;
    near.push({ x, y, reach });
    if (b._lvl !== lvl) o._n = -1;                 // (this one has just grown: they look at their edge again)
  }
  for (let k = 0; k < (big ? 180 : g ? 1100 : 90) && out.length < n; k++) {
    const a = hash2(b.i % 9973, k, 71) * Math.PI * 2, rad = 1.7 + hash2(b.i % 9973, k, 72) * (1.2 + Math.sqrt(k) * 0.55) * (big ? 1.3 : 1);
    if (g && rad > g.reach) continue;
    const x = Math.round(cx + Math.cos(a) * rad), y = Math.round(cy + Math.sin(a) * rad);
    if (!inb(x, y)) continue;
    if (big && Math.abs(x - cx) <= 4 && y - cy >= -6 && y - cy <= 1) continue;   // under its own great domes
    if (S && Math.abs(x - cx) < S * 0.42 && y - cy >= -S * 0.75 && y <= cy) continue;   // behind its tall centre, hidden by it
    const t = idx(x, y), d = Math.hypot(x - cx, y - cy);
    if (used.has(t) || !isLand(t) || sideOf(t) !== side || building[t] || depositOf[t] >= 0) continue;
    if (near.some(o => { const e = Math.hypot(o.x - x, o.y - y); return e < 3.2 || (d >= 3.2 && e / o.reach < d / g.reach); })) continue;
    used.add(t);
    const v = hash2(x, y, 73);
    let type = g && grownHouse(lvl, d / g.reach + (v - 0.5) * 0.12, x, y);
    if (S && y > cy && y - cy < 3 && Math.abs(x - cx) < S * 0.45 && type !== 'house') type = 'house2';   // (low houses at its foot, so its front shows)
    out.push({ x, y, type: g ? type : lvl >= 3 && rad < (big ? 6.5 : lvl >= 4 ? 4.6 : 3.2) ? 'house3' : lvl >= 2 && rad < (big ? 8.2 : 3.8) ? 'house2' : 'house', v });
  }
  out.sort((p, q) => p.y - q.y);
  out.lvl = g ? lvl : 0;
  // zoomed far out, the ground its tall middle covers is built up too, narrower to the top like the middle itself (up close it stands in front of it)
  out.under = [];
  if (S) for (let y = cy - Math.floor(S * 0.6); y <= cy; y++) for (let x = cx - Math.floor(S * 0.4); x <= cx + S * 0.4; x++) {
    if (Math.abs(x - cx) <= S * (0.4 - (cy - y) / S * 0.5) && inb(x, y) && isLand(idx(x, y)) && !near.some(o => Math.hypot(o.x - x, o.y - y) < 3.2)) out.under.push({ x, y, type: 'house3', v: hash2(x, y, 73) });
  }
  b._n = b._shown = n; b._lvl = lvl; b._g = g?.n || 0; b.sprawl = out;
  return out;
}
const OWN_HEX = '#2f7de1';
// The looks each kind of house comes in (sprites/house*.png), and where a look's chimney is (sprite pixels,
// 32x32) for its smoke. A house keeps its look: it's picked from its spot.
// On the Moon the houses are dust-covered domes, glass domes from Metropolis up, with no chimneys (CHIMNEY has none of them)
const HOUSE_SETS = {
  home: { house: ['house', 'houseB', 'houseC', 'houseD'], house2: ['house2', 'house2B', 'house2C'], house3: ['house3', 'house3B', 'house3C'], house4: ['house4', 'house4B'] },
  moon: { house: ['moonHouse', 'moonHouseB', 'moonHouseC'], house2: ['moonHouse2', 'moonHouse2B'], house3: ['moonHouse3', 'moonHouse3B'] },
};
const CHIMNEY = { house: [20, 10], houseC: [11, 11], house2: [20, 7] };
const lookOf = h => { const L = HOUSE_SETS[housesAt(h)][h.type]; return L[Math.min(L.length - 1, Math.floor((h.v || 0) * L.length))]; };
// The Moonopolis at work: lit windows in its towers (each on its own slow beat; short of power, only its share of
// them light, and they stutter), a red beacon on top of the great dome and a glint of light sweeping over the glass.
// Spots are in the sprite's own 64x64 pixels. Drawing only.
const MOONOPOLIS_WIN = (() => { const o = [], g = (x0, y0, c, r, dx, dy) => { for (let j = 0; j < r; j++) for (let i = 0; i < c; i++) o.push([x0 + i * dx, y0 + j * dy]); };
  g(23, 42, 2, 5, 2, 3); g(29, 35, 3, 7, 2, 3); g(37, 40, 2, 5, 2, 3); g(42, 48, 2, 3, 1, 3); g(11, 53, 2, 2, 4, 3); g(47, 53, 2, 2, 4, 3); return o; })();
function drawMoonopolisLights(b, wx, wy, S) {
  const k = S / 64;
  if (k * dpr < 0.8) return;                       // too far out to see a window
  const [cx, cy] = toScreen(wx, wy), X = ax => cx + (ax - 32) * k, Y = ay => cy + (ay - 32) * k, t = game.time;
  const c = countryAt(b.i), p = owner[b.i] ? poweredShare(c) * hpShare(b) : 1, w = Math.max(1, k);
  ctx.fillStyle = '#ffd866';
  MOONOPOLIS_WIN.forEach(([ax, ay], i) => {
    const r = hash2(ax, ay, 3);
    if (r > p || Math.sin(t * (0.4 + r * 0.9) + r * 40) < -0.55) return;
    if (p < 0.995 && hash2(i, Math.floor(t * 9), 5) < 0.12) return;   // short of power: the lights stutter
    ctx.fillRect(X(ax), Y(ay), w, w);
  });
  if (p > 0.05 && Math.sin(t * 3.2) > 0.4) {      // the beacon
    ctx.fillStyle = 'rgba(255,90,70,0.35)'; ctx.fillRect(X(31), Y(30), w * 3, w * 3);
    ctx.fillStyle = '#e0453a'; ctx.fillRect(X(32), Y(31), w, w);
  }
  ctx.fillStyle = 'rgba(220,240,250,0.55)';        // the glint: a thin band rolling across the great dome
  for (let ay = 33; ay < 60; ay++) {
    const dy = (60 - ay - 0.5) / 28, hw = 21 * Math.sqrt(Math.max(0, 1 - dy * dy)), per = 126;
    const ax = Math.floor(((t * 16 - (60 - ay) * 0.7) % per + per) % per);
    if (ax >= 32 - hw && ax < 32 + hw - 1) ctx.fillRect(X(ax), Y(ay), w * 2, w);
  }
}
function drawSettlementDetail(b, z) {
  const x = b.i % W, y = (b.i / W) | 0, lvl = settlementLevel(b), size = z * 1.3, houses = sprawlOf(b);
  // front-on, so back rows first: the houses behind the centre, the centre, then the houses in front of it
  const house = h => { const look = lookOf(h); const t = h.type === 'house4'; drawSprite(RAS[look] ? look : h.type, h.x + 0.5, h.y + (t ? 0.43 : 0.5), t ? z * 1.46 : size); };   // (a glass tower: its picture is 36 px)
  for (const h of houses) if (h.y <= y) house(h);
  const S = citySpriteSize(b, lvl, z), lift = citySpriteLift(b, lvl);
  drawSprite(settleSprite(b, lvl), x + 0.5, y + 0.3 - lift, S);
  const lit = bigCity(b, lvl)?.lights;
  if (lit && RAS[lit]) drawMoonopolisLights(b, x + 0.5, y + 0.3 - lift, S);
  for (const h of houses) if (h.y > y) house(h);
  // chimney smoke: a few soft puffs rising and drifting off, each house on its own beat
  const px = Math.max(1.5, size / 32 * 1.6);
  for (const h of houses) {
    const c = CHIMNEY[lookOf(h)];
    if (!c || hash2(h.x, h.y, 74) > 0.6) continue;  // not every chimney is lit
    const [sx, sy] = toScreen(h.x + 0.5, h.y + 0.5), cx = sx + (c[0] / 32 - 0.5) * size, cy = sy + (c[1] / 32 - 0.5) * size;
    for (let k = 0; k < 3; k++) {
      const f = (game.time * 0.45 + h.v * 7 + k / 3) % 1, s = px * (1 + f * 1.6);
      ctx.fillStyle = `rgba(226,228,230,${0.75 * (1 - f)})`;
      ctx.fillRect(cx + Math.sin(f * 4 + h.v * 9) * px + f * size * 0.18 - s / 2, cy - f * size * 0.5 - s / 2, s, s);
    }
  }
}
// A city's ruins, close up: its broken centre, as big as the city was, the wrecks of its houses round it (a few are
// gone altogether) and a thin wisp of smoke still rising. Drawing only.
function drawRuinDetail(b, z) {
  const x = b.i % W, y0 = (b.i / W) | 0, lvl = settlementLevel(b), size = z * 1.3, S = citySpriteSize(b, lvl, z), houses = sprawlOf(b);
  const y = y0 - citySpriteLift(b, lvl) * 0.6;     // (a Moonopolis's broken domes stand where they stood; its smoke rises from them)
  const house = h => { const look = hash2(h.x, h.y, 76) < 0.8 && ruinHouseLook(h); if (look) drawSprite(look, h.x + 0.5, h.y + 0.5, size); };
  for (const h of houses) if (h.y <= y0) house(h);
  drawSprite(ruinSprite(b, lvl), x + 0.5, y0 + 0.3 - citySpriteLift(b, lvl), S);
  for (const h of houses) if (h.y > y0) house(h);
  const [sx, sy] = toScreen(x + 0.5, y + 0.3), px = Math.max(1.5, S / 32 * 1.3), v = hash2(x, y, 77);
  for (let k = 0; k < 4; k++) {
    const f = (game.time * 0.2 + k / 4 + v) % 1, s = px * (1 + f * 2.2);
    ctx.fillStyle = `rgba(104,98,92,${0.5 * (1 - f) * Math.min(1, f * 6)})`;
    ctx.fillRect(sx + Math.sin(f * 3 + v * 9) * px * 1.5 + f * S * 0.15 - s / 2, sy - S * 0.12 - f * S * 0.55 - s / 2, s, s);
  }
}
// A wood burner's chimney always puffs thick, steady smoke (however much power is used). Puffs rise, swell, darken to grey and drift off.
// The helium-3 extractor's kiln at work: its coils and hot end pulse with light, heat shimmers up off it, and the
// radiators behind glow with the waste heat. Dark when it has no power. Drawing only.
// how many tiles across a building's sprite is drawn on the map (the placing preview uses the same, so you see its real size)
const spriteTiles = type => ITEMS[type].size || 1.25;
const buildingTiles = b => spriteTiles(b.type) * (b.type === 'turret' && turLv(b).size || 1);   // (a stronger turret is bigger)
function drawKiln(b, z) {
  const e = effortOf(b);
  if (e <= 0.01) return;
  const S = z * spriteTiles('extractor'), p = S / 64, [sx, sy] = toScreen(b.i % W + 0.5, ((b.i / W) | 0) + 0.5);
  const ox = sx - S / 2, oy = sy - S / 2, t = game.time, v = hash2(b.i % 9973, 5, 93);
  const pulse = 0.75 + 0.25 * Math.sin(t * 3.1 + v * 6);
  ctx.globalCompositeOperation = 'lighter';
  const glow = (x, y, rx, ry, col, a) => {
    const g = ctx.createRadialGradient(ox + x * p, oy + y * p, 0, ox + x * p, oy + y * p, rx * p);
    g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(1, `rgba(${col},0)`);
    ctx.fillStyle = g; ctx.save(); ctx.translate(ox + x * p, oy + y * p); ctx.scale(1, ry / rx); ctx.translate(-(ox + x * p), -(oy + y * p));
    ctx.beginPath(); ctx.arc(ox + x * p, oy + y * p, rx * p, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  };
  glow(34, 43, 20, 8, '255,120,50', 0.35 * e * pulse);          // the kiln's coils
  glow(47, 43, 7, 6, '255,220,150', 0.55 * e * pulse);           // its white-hot end
  glow(29, 36, 16, 6, '255,90,50', 0.18 * e);                    // the radiators' feet
  ctx.globalCompositeOperation = 'source-over';
  for (let k = 0; k < 6; k++) {                                  // heat shimmering up off the drum
    const f = (t * 0.6 + k / 6 + v) % 1, x = 24 + (k * 37 % 24) + Math.sin(f * 6 + k) * 1.5, y = 38 - f * 16, s = (1 + f * 2) * p;
    ctx.fillStyle = `rgba(255,200,150,${0.3 * e * (1 - f)})`;
    ctx.fillRect(ox + x * p - s / 2, oy + y * p - s / 2, s, s);
  }
}
function drawBurnerSmoke(b, size) {
  const load = 1;                                  // always a full, steady plume, whatever the power use (the owner's call)
  const x = b.i % W, y = (b.i / W) | 0, v = hash2(x, y, 75);
  const [sx, sy] = toScreen(x + 0.5, y + 0.5);
  const cx = sx + (19.5 / 32 - 0.5) * size, cy = sy + (2 / 32 - 0.5) * size;   // the chimney's mouth on the sprite
  // Dirty wood smoke: sooty black out of the chimney, thinning to a brown-grey smear that hangs over the plant.
  // Each puff is a lump of a few squares, so it reads as billowing smoke, not a row of dots.
  const px = Math.max(2, size / 32 * 2.6), n = 5 + Math.round(load * 6), a0 = 0.7 + 0.25 * load;
  for (let k = 0; k < n; k++) {
    const f = (game.time * 0.36 + v * 5 + k / n) % 1, s = px * (1.1 + f * 3.8);
    const r = Math.round(28 + f * 92), g = Math.round(26 + f * 84), bl = Math.round(24 + f * 74);   // soot to dirty haze
    const a = a0 * Math.pow(1 - f, 0.6) * Math.min(1, f * 8);
    const wob = Math.sin(f * 5 + v * 11 + k) * px * 1.1;
    const x = cx + wob + f * f * size * 0.7, y = cy - f * size * 1.15;
    ctx.fillStyle = `rgba(${r},${g},${bl},${a})`;
    ctx.fillRect(x - s / 2, y - s / 2, s, s);
    ctx.fillStyle = `rgba(${r},${g},${bl},${a * 0.7})`;           // the lumps that make it billow
    ctx.fillRect(x - s * 0.95, y - s * 0.1, s * 0.6, s * 0.6);
    ctx.fillRect(x + s * 0.3, y - s * 0.75, s * 0.55, s * 0.55);
  }
  if (load > 0.3) {                                // a working plant leaves a dirty smudge hanging over it
    ctx.fillStyle = `rgba(60,52,44,${0.12 * load})`;
    ctx.beginPath(); ctx.ellipse(cx + size * 0.45, cy - size * 1.05, size * 0.75, size * 0.28, 0, 0, Math.PI * 2); ctx.fill();
  }
}
// ---------- the charcoal power plant: its smoke trail, the soot round it and the kiln doors' glow ----------
// Drawing only: none of this is saved, and none of it changes the game. The picture (sprites/charcoal.png, drawn by
// tools/charcoal_sprite.py) is 112 pixels, 25.6 to a tile, centred on the plant's tile. Its five stacks' mouths and
// five kiln doors, in those pixels:
const CHARCOAL = { px: 1 / 25.6, mouths: [[28, 11], [42, 5], [56, 0], [70, 6], [84, 12]], doors: [26, 40, 54, 68, 82] };
// how hard a charcoal plant is working, 0 to 1 (one on nobody's land just always runs)
function charcoalLoad(b) {
  if (!owner[b.i]) return 1;
  const c = game.countries[countryOf[b.i]], m = c && c.mw, cap = c && c.pw ? c.pw.charcoals * CFG.power.charcoalWood : 0;
  return m && cap ? Math.min(1, (m.burnC || 0) / cap) : 0;
}
// Soot: a dark round patch on the ground round the plant that builds up over CFG.charcoalSmoke.soot seconds of work and
// clears as slowly once it stops. Five layers of specks that come in one after another, over a grey film. How black
// each plant's is lives here, on this screen only (a reload starts it clean).
const SOOT = { pic: null, lv: new Map() };
function sootPic() {
  if (SOOT.pic) return SOOT.pic;
  const Q = 8, Wt = 5, Ht = 3.5, mk = () => { const c = document.createElement('canvas'); c.width = Wt * Q; c.height = Ht * Q; return c; };
  const cx = Wt * Q / 2, cy = Ht * Q / 2, wash = mk(), g0 = wash.getContext('2d');
  const gr = g0.createRadialGradient(0, 0, 0, 0, 0, 1);
  gr.addColorStop(0, 'rgba(40,34,29,0.42)'); gr.addColorStop(0.65, 'rgba(40,34,29,0.2)'); gr.addColorStop(1, 'rgba(40,34,29,0)');
  g0.fillStyle = gr; g0.translate(cx, cy); g0.scale(cx, cy); g0.beginPath(); g0.arc(0, 0, 1, 0, Math.PI * 2); g0.fill();
  const layers = [mk(), mk(), mk(), mk(), mk()], gs = layers.map(c => c.getContext('2d'));
  for (let k = 0; k < 3000; k++) {
    const x = hash2(k, 1, 301) * Wt * Q, y = hash2(k, 2, 301) * Ht * Q, d = Math.hypot((x - cx) / cx, (y - cy) / cy);
    if (d > 1 || hash2(k, 3, 301) > (1 - d) * 1.3) continue;
    const g = gs[Math.min(4, Math.floor(hash2(k, 4, 301) * 5))];
    g.fillStyle = hash2(k, 5, 301) < 0.3 ? 'rgba(20,18,16,0.85)' : 'rgba(52,45,38,0.75)';
    const sz = hash2(k, 6, 301) < 0.2 ? 2 : 1;
    g.fillRect(Math.round(x), Math.round(y), sz, sz);
  }
  return (SOOT.pic = { wash, layers, w: Wt, h: Ht });
}
function sootLevel(b) {
  const S = CFG.charcoalSmoke, was = SOOT.lv.get(b.i) || { lv: 0, t: game.time }, dt = Math.max(0, game.time - was.t);
  const lv = clamp(was.lv + (charcoalLoad(b) > 0.05 ? dt : -dt) / S.soot, 0, 1);
  SOOT.lv.set(b.i, { lv, t: game.time });
  return lv;
}
function drawCharcoalSoot(b, z) {
  const lv = sootLevel(b), far = clamp((z - 1.5) / 2, 0, 1);
  if (lv <= 0.005 || far <= 0) return;
  const P = sootPic(), [sx, sy] = toScreen(b.i % W + 0.5, ((b.i / W) | 0) + 0.5);
  const x = sx - P.w * z / 2, y = sy + 0.95 * z - P.h * z / 2, smooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = z < 8;
  ctx.globalAlpha = far * lv; ctx.drawImage(P.wash, x, y, P.w * z, P.h * z);
  P.layers.forEach((L, k) => { const a = clamp(lv * 5 - k, 0, 1); if (a > 0) { ctx.globalAlpha = far * a; ctx.drawImage(L, x, y, P.w * z, P.h * z); } });
  ctx.globalAlpha = 1; ctx.imageSmoothingEnabled = smooth;
}
// the kiln doors flicker with the fire inside, brighter the harder it works
function drawCharcoalGlow(b, z) {
  const load = charcoalLoad(b);
  if (load <= 0.01) return;
  const p = z * CHARCOAL.px, [sx, sy] = toScreen(b.i % W + 0.5, ((b.i / W) | 0) + 0.5), t = game.time;
  ctx.globalCompositeOperation = 'lighter';
  CHARCOAL.doors.forEach((x, k) => {
    const f = 0.65 + 0.35 * Math.sin(t * 7 + k * 1.7) * Math.sin(t * 3.1 + k);
    ctx.fillStyle = `rgba(255,120,40,${0.45 * f * (0.4 + 0.6 * load)})`;
    ctx.fillRect(sx + (x - 1 - 56) * p, sy + (81 - 56) * p, 7 * p, 14 * p);
  });
  ctx.globalCompositeOperation = 'source-over';
}
// The smoke: out of the five stacks steeply (about the wood burner's angle), bending over to run level high above the
// land, CFG.charcoalSmoke.length tiles downwind, where it fades away. Close up the puffs are the burners' chunky pixel
// squares; higher up the trail, and everywhere as you zoom out, they melt into soft round puffs, lit on their sunny
// side, so far out it is one soft dark streak. It fades out where the far icons do.
let smokeBlobs = null;
function charcoalBlobs() {
  if (smokeBlobs) return smokeBlobs;
  smokeBlobs = [];
  for (let i = 0; i < 6; i++) {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), f = i / 5;
    const r = Math.round(16 + f * 112), gg = Math.round(14 + f * 104), bl = Math.round(12 + f * 94);
    const col = (k, a) => `rgba(${Math.min(255, Math.round(r * k + (k > 1 ? 40 : 0)))},${Math.min(255, Math.round(gg * k + (k > 1 ? 38 : 0)))},${Math.min(255, Math.round(bl * k + (k > 1 ? 34 : 0)))},${a})`;
    const base = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    base.addColorStop(0, col(1, 1)); base.addColorStop(0.55, col(1, 0.6)); base.addColorStop(1, col(1, 0));
    g.fillStyle = base; g.fillRect(0, 0, 64, 64);
    g.globalCompositeOperation = 'source-atop';      // lit top right, shaded underneath
    const hi = g.createRadialGradient(42, 20, 0, 42, 20, 26); hi.addColorStop(0, col(1.6, 0.7)); hi.addColorStop(1, col(1.6, 0));
    g.fillStyle = hi; g.fillRect(0, 0, 64, 64);
    const lo = g.createRadialGradient(24, 44, 0, 24, 44, 26); lo.addColorStop(0, col(0.45, 0.55)); lo.addColorStop(1, col(0.45, 0));
    g.fillStyle = lo; g.fillRect(0, 0, 64, 64);
    smokeBlobs.push(c);
  }
  return smokeBlobs;
}
function drawCharcoalPlume(b, z) {
  const load = charcoalLoad(b), farFade = clamp((z - 1.6) / 2, 0, 1);
  if (load <= 0.01 || farFade <= 0) return;
  const S = CFG.charcoalSmoke, R = S.length * (0.55 + 0.45 * load), H = R * S.rise, [sx, sy] = toScreen(b.i % W + 0.5, ((b.i / W) | 0) + 0.5);
  if (sx < -(R + 8) * z || sx > cw + 6 * z || sy < -6 * z || sy > ch + (H + 8) * z) return;   // (all of it off screen)
  const v0 = hash2(b.i % 9973, 7, 41);
  if (z >= PLUME_NEAR) return plumePuffs(ctx, sx, sy, z, load, v0, farFade, cw, ch);
  const P = plumePic(z, load, v0), k = z / P.z;
  ctx.globalAlpha = farFade; ctx.drawImage(P.c, sx - P.left * k, sy - P.top * k, P.w * k, P.h * k); ctx.globalAlpha = 1;
}
// Zoomed out there can be a hundred plants on the screen, and a trail is hundreds of puffs: so there the plants share a few
// moving pictures of one (by how hard they work, and three moments of it, so neighbours don't puff alike), each painted
// again about 10 times a second, which at this size looks the same.
const PLUME_NEAR = 5, PLUMES = new Map();
function plumePic(z, load, v0) {
  const S = CFG.charcoalSmoke, L = Math.max(1, Math.round(load * 4)) / 4, v = Math.floor(v0 * 3), now = performance.now();
  const at = Math.min(PLUME_NEAR, Math.pow(1.3, Math.ceil(Math.log(z) / Math.log(1.3)))), key = L + ':' + v;   // (painted for the next of a few zooms up, so zooming doesn't repaint it each frame)
  let P = PLUMES.get(key);
  if (!P) PLUMES.set(key, P = { c: document.createElement('canvas'), z: 0, due: 0 });
  if (P.z === at && P.dpr === dpr && now < P.due) return P;
  const R = S.length * (0.55 + 0.45 * L), left = 8 * at, top = (R * S.rise + 9) * at, w = left + (R + 9) * at, h = top + 8 * at, cwPx = Math.ceil(w * dpr), chPx = Math.ceil(h * dpr);
  if (P.c.width !== cwPx || P.c.height !== chPx) { P.c.width = cwPx; P.c.height = chPx; }
  const g = P.c.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cwPx, chPx); g.setTransform(dpr, 0, 0, dpr, 0, 0);
  plumePuffs(g, left, top, at, L, v / 3, 1, w, h);
  Object.assign(P, { z: at, dpr, left, top, w, h, due: now + 85 + 30 * hash2(v, L * 4, 5) });   // (not all in the same frame)
  return P;
}
// one trail's puffs, round a plant at (sx, sy), on a canvas cw x ch (these names are its own here, not the screen's)
function plumePuffs(ctx, sx, sy, z, load, v0, farFade, cw, ch) {
  const S = CFG.charcoalSmoke, R = S.length * (0.55 + 0.45 * load), H = R * S.rise, life = Math.max(4, S.life * S.length / 10), n = Math.round(20 + S.length * 1.5);
  const t = game.time, step = z < 4 ? 3 : z < 8 ? 2 : 1, blobs = charcoalBlobs(), unit = Math.max(1, z / 12);
  const pixW = clamp((z - 5) / 9, 0, 1), q = v => Math.round(v / unit) * unit;
  CHARCOAL.mouths.forEach(([mx, my], m) => {
    const X0 = sx + (mx - 56) * CHARCOAL.px * z, Y0 = sy + (my - 56) * CHARCOAL.px * z;
    for (let j = 0; j < n; j += step) {
      const u = (t / life + hash2(m, 3, 77) + v0 + j / n) % 1, f = Math.pow(u, 1.35), g = Math.pow(f, 1.15);
      const sway = Math.sin(t * 0.09 + f * 7 + m * 0.2) * 0.35 * f + Math.sin(f * 11 + j * 1.7 + m) * 0.1 * (0.3 + 2 * f);
      const x = X0 + R * g * z, y = Y0 + (-H * (1 - Math.pow(1 - g, 4)) + sway) * z;
      const size = (0.16 + (0.09 * S.length - 0.16) * Math.pow(f, 0.85)) * (0.8 + 0.4 * hash2(j, m, 9)) * (1 + (step - 1) * 0.35), D = size * z;
      if (x < -3 * D || x > cw + 3 * D || y < -3 * D || y > ch + 3 * D) continue;
      const ss = clamp((f - 0.55) / 0.45, 0, 1);
      const a = 0.8 * Math.min(1, f * 14) * (1 - 0.45 * f) * (1 - ss * ss * (3 - 2 * ss)) * (0.75 + 0.5 * hash2(j, m, 4)) * farFade * (0.35 + 0.65 * load) * (step > 1 ? 1.15 : 1);
      if (a < 0.008) continue;
      const fs = Math.pow(f, 0.6), shade = Math.min(5, Math.floor(fs * 6)), wp = pixW * (1 - clamp((f - 0.2) / 0.35, 0, 1));
      if (wp < 1) {
        ctx.globalAlpha = Math.min(1, a * (1 - wp) * 0.75);
        ctx.drawImage(blobs[shade], x - D * 1.3, y - D * 1.3, D * 2.6, D * 2.6);
      }
      if (wp > 0) {                                  // the chunky pixel puffs, like the burners'
        const r = Math.round(16 + fs * 112), gg = Math.round(14 + fs * 104), bl = Math.round(12 + fs * 94), s = Math.max(unit, q(D)), hs = q(s * 0.5) || unit;
        ctx.globalAlpha = Math.min(1, a * wp); ctx.fillStyle = `rgb(${r},${gg},${bl})`;
        ctx.fillRect(q(x - s / 2), q(y - s / 2), s, s);
        ctx.globalAlpha = Math.min(1, a * wp * 0.75);
        ctx.fillRect(q(x - s * 0.95), q(y - s * 0.1), q(s * 0.6) || unit, q(s * 0.6) || unit);
        ctx.fillRect(q(x + s * 0.3), q(y - s * 0.8), q(s * 0.55) || unit, q(s * 0.55) || unit);
        ctx.globalAlpha = Math.min(1, a * wp * 0.55); ctx.fillStyle = `rgb(${Math.min(255, r + 60)},${Math.min(255, gg + 56)},${Math.min(255, bl + 50)})`;
        ctx.fillRect(q(x), q(y - s / 2), hs, hs);
      }
    }
  });
  ctx.globalAlpha = 1;
}
// every charcoal plant's smoke (and, below the detail zoom, its soot), over everything on the ground. A plant off screen
// still draws its trail if any of it reaches the screen.
function drawCharcoalSmoke(z) {
  if (z < 1.6) return;
  for (const b of game.buildings) {
    if (b.type !== 'charcoal' || worldOf(b.i) !== HOME) continue;
    if (z < CFG.detailZoom) drawCharcoalSoot(b, z);
    drawCharcoalPlume(b, z);
  }
}
// ---------- the nuclear plant: a landmark, drawn by code in its own sprite pixels ----------
// Like a city, it stands on one tile but looks far bigger. On a concrete pad set back from the shore: two cooling
// towers, a turbine hall with big wall fans, the reactor dome and a striped vent stack. The plant's own tile holds
// the pump house, which pipes sea water in (blue) and warm water back out (orange). The harder it works, the more
// steam rolls off the towers, the faster the fans spin and the water runs, and the brighter the reactor's band
// glows. Idle, it stands still and quiet. Drawing only: none of this is saved, and none of it changes the game.
const NUKE = { W: 172, H: 90, ox: 86, oy: 80, px: 1.5 / 32, dry: 0.64 };   // body canvas, its ground centre in it, tiles per body pixel (dry: that much smaller on a world without a sea, so its pixels are as fine as the houses')
// the nuclear sign: three blades round a dot, on a yellow disc of radius r. R: paints a box, (cx, cy): its middle pixel
function nukeSign(R, cx, cy, r, yellow = '#f5c93c', dark = '#23291b') {
  for (let y = -r - 1; y <= r + 1; y++) for (let x = -r - 1; x <= r + 1; x++) {
    const d = Math.hypot(x, y), a = (Math.atan2(y, x) * 180 / Math.PI + 360) % 120;
    if (d > r + 1.3) continue;
    R(cx + x, cy + y, 1, 1, d > r + 0.35 || d < r * 0.17 + 0.2 || d > r * 0.4 && d < r * 0.88 && Math.abs(a - 90) < 31 ? dark : yellow);
  }
}
// The steel crate of uranium on the left of the plant (on the side away from the sea), on a strip of concrete of its own. The
// nuclear sign on its front glows green while the plant works, brighter the harder it does; idle, it is dull. (x, y): the sign's middle
const CRATE = { x: -67, y: -8, r: 6 };
function paintNukeCrate(R) {
  for (let y = -10; y <= 7; y++) R(-83 - (y + 10) * 0.15, y, 40, 1, y >= 5 ? '#454b52' : y === -10 ? '#a3aab1' : '#7c838a');
  for (let x = -76; x <= -48; x += 9) R(x, 4, 4, 1, '#c9a43a');
  const l = -80, w = 26, T = -17, B = 2, EDGE = '#2b3038';
  R(l + 2, B, w + 2, 2, 'rgba(16,20,26,0.35)');
  for (let k = 0; k <= 5; k++) { R(l + k * 0.7, T - k, w - k * 1.4, 1, EDGE); if (k < 5) R(l + k * 0.7 + 1, T - k, w - k * 1.4 - 2, 1, k === 4 ? '#dfe4e8' : '#aeb7bf'); }   // its lid, at a slant
  R(l, T, w, B - T, EDGE); R(l + 1, T + 1, w - 2, B - T - 2, '#8d97a1');
  for (let x = l + 6; x < l + w - 5; x += 3) R(x, T + 3, 1, B - T - 6, '#7a848e');                             // pressed ribs
  R(l + 1, T + 1, w - 2, 2, '#c3cad1'); R(l + 1, B - 3, w - 2, 2, '#66707a');
  R(l + 1, T + 1, 3, B - T - 2, '#c3cad1'); R(l + 4, T + 3, 1, B - T - 6, EDGE); R(l + w - 4, T + 1, 3, B - T - 2, '#66707a'); R(l + w - 5, T + 3, 1, B - T - 6, EDGE);
  for (const x of [l + 2, l + w - 3]) for (const y of [T + 2, B - 3]) R(x, y, 1, 1, EDGE);                      // bolts
  nukeSign(R, CRATE.x, CRATE.y, CRATE.r, '#1d242a', '#4c5a4a');
}
let crateSigns = null;                             // the sign lit: [its blades, its light]
function crateGlow(a) {
  if (!crateSigns) {
    const mk = n => { const c = document.createElement('canvas'); c.width = c.height = n; return [c, c.getContext('2d')]; }, [s, g] = mk(17), [h, q] = mk(48);
    nukeSign((x, y, w, h, col) => { if (col) { g.fillStyle = col; g.fillRect(x, y, w, h); } }, 8, 8, CRATE.r, '', '#a8ff6a');
    const L = q.createRadialGradient(24, 24, 2, 24, 24, 24); L.addColorStop(0, 'rgba(140,255,90,0.75)'); L.addColorStop(0.45, 'rgba(120,240,70,0.3)'); L.addColorStop(1, 'rgba(120,240,70,0)');
    q.fillStyle = L; q.fillRect(0, 0, 48, 48);
    crateSigns = [s, h];
  }
  const a0 = ctx.globalAlpha;
  ctx.globalAlpha = a0 * a; ctx.drawImage(crateSigns[0], CRATE.x - 8, CRATE.y - 8);
  ctx.globalAlpha = a0 * a * 0.8; ctx.drawImage(crateSigns[1], CRATE.x - 16.5, CRATE.y - 16.5, 34, 34);
  ctx.globalAlpha = a0;
}
let nukeBody = null;
function paintNukeBody() {
  const c = document.createElement('canvas'); c.width = NUKE.W; c.height = NUKE.H;
  const g = c.getContext('2d');
  const R = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(Math.round(x) + NUKE.ox, Math.round(y) + NUKE.oy, Math.round(w), Math.round(h)); };
  const span = (l, r, y, col) => { l = Math.round(l); r = Math.round(r); if (r > l) R(l, y, r - l, 1, col); };
  // one scanline across a round shape: dark edges, lit on the left, shaded on the right
  const row = (cx, y, hw, cols) => {
    const l = Math.round(cx - hw), r = Math.round(cx + hw), w = r - l;
    if (w <= 0) return;
    R(l, y, w, 1, cols[3]);
    if (w <= 2) return;
    R(l + 1, y, w - 2, 1, cols[1]);
    R(l + 1, y, Math.max(1, Math.round((w - 2) * 0.28)), 1, cols[0]);
    const b = Math.max(1, Math.round((w - 2) * 0.3)); R(r - 1 - b, y, b, 1, cols[2]);
  };
  const oval = (cx, cy, rx, ry, col) => {
    for (let dy = -ry; dy <= ry; dy++) { const hw = rx * Math.sqrt(Math.max(0, 1 - (dy / (ry + 0.5)) ** 2)); span(cx - hw, cx + hw, cy + dy, col); }
  };
  const SHADOW = 'rgba(16,20,26,0.32)';
  paintNukeCrate(R);
  // the concrete pad, seen at a slant: a lit back edge, a dark front edge, painted lines
  for (let y = -16; y <= 7; y++) { const hw = 44 + (y + 16) * 0.35; span(-hw, hw, y, y >= 5 ? '#454b52' : y === -16 ? '#a3aab1' : '#7c838a'); }
  for (let x = -40; x <= 36; x += 9) R(x, 2, 4, 1, '#c9a43a');
  // a cooling tower: a waisted shell, open legs at its foot, weathered bands and a dark mouth up top
  const tower = (cx, by, h, wb, wt, ww) => {
    const hwAt = t => t < 0.72 ? ww + (wb - ww) * ((0.72 - t) / 0.72) ** 2 : ww + (wt - ww) * ((t - 0.72) / 0.28) ** 2;
    oval(cx + 7, by, wb + 3, 3, SHADOW);
    for (let r = 0; r <= h; r++) row(cx, by - r, hwAt(r / h), ['#f1f3f5', '#d5dade', '#9ba4ad', '#59626b']);
    for (const t of [0.8, 0.86]) row(cx, by - Math.round(h * t), hwAt(t), ['#d3d8dd', '#b7bec5', '#868f98', '#59626b']);
    span(cx - wb, cx + wb, by - 2, '#3a4047'); span(cx - wb, cx + wb, by - 1, '#3a4047'); span(cx - wb, cx + wb, by, '#3a4047');
    for (let x = cx - wb + 2; x < cx + wb - 2; x += 4) R(x, by - 2, 2, 3, '#8a939c');
    oval(cx, by - h, wt, 2, '#59626b'); oval(cx, by - h, wt - 1.5, 1, '#262b31');
  };
  tower(-8, -6, 50, 15, 10, 9);                    // the back tower
  // the vent stack, red and white, behind the reactor
  R(42, -3, 8, 3, '#5f666d');
  for (let y = -66; y < -2; y++) { const red = Math.floor(-y / 6) % 2 === 0; R(44, y, 4, 1, red ? '#c8453a' : '#e9ecef'); R(47, y, 1, 1, red ? '#8e2c24' : '#a9b0b7'); }
  R(43, -68, 6, 2, '#3b424a');
  tower(-32, 2, 54, 16, 11, 10);                   // the front tower
  // the turbine hall: a long shed with a row of lit windows and two big fans in its wall
  oval(4, 5, 19, 2, SHADOW);
  R(-16, -11, 30, 16, '#3a4450'); R(-15, -10, 28, 15, '#7d8b9a'); R(-15, -10, 28, 2, '#97a5b3'); R(9, -10, 4, 15, '#64717f');
  for (let x = -13; x < 8; x += 4) R(x, -7, 2, 2, '#ffd977');
  R(-17, -13, 32, 3, '#4c5664'); R(-17, -13, 32, 1, '#6a7584');
  for (const fx of [-9, 1]) { oval(fx, 0, 4, 4, '#5a6573'); oval(fx, 0, 3, 3, '#1d232a'); }
  R(13, -6, 3, 3, '#59626b');                      // the steam line from the reactor
  // the reactor: a round building under a dome, a glowing band round it (lit in the animation), a door
  oval(34, 5, 17, 3, SHADOW);
  for (let y = 0; y <= 18; y++) row(28, 5 - y, 14, ['#eef1f4', '#c9cfd5', '#929ba4', '#545d66']);
  for (let dy = 1; dy <= 12; dy++) row(28, -13 - dy, 14 * Math.sqrt(Math.max(0, 1 - (dy / 12.5) ** 2)), ['#ffffff', '#e2e7eb', '#aab3bb', '#545d66']);
  R(15, -8, 27, 2, '#2c5b63');
  R(25, 0, 6, 5, '#353c44'); R(26, 1, 4, 4, '#4a525b');
  oval(28, -4, 1, 1, '#f2c14e');
  return c;
}
// ---------- the Moon's nuclear plant ----------
// (Any world without a sea has this one.) No sea to cool it, so it stands anywhere: a giant green crate of uranium with the
// nuclear sign on its front, its foot sunk in a low bank of dust, and an RTG poking out of a hatch in its lid: a metal
// can with long fins all round it that shed the heat into space. At work the fins glow, dull red at a trickle up to
// yellow-hot at full load, and green light leaks from the hatch and the lid; idle, they are cold and pale. It is huge: a door, a
// ladder and lit windows give its size away, and the dust lies fine and flat round it. The paint has weathered towards the
// colour of that world. Same body canvas as the home plant, its pixels finer (NUKE.dry).
const moonNukeBody = {};                           // by world: its dust has that world's tint (`look.dustTint`)
const moonNukeOf = w => moonNukeBody[w.key] || (moonNukeBody[w.key] = paintMoonNukeBody(w.look.dustTint));
// The RTG, in body pixels: the can's top and foot, its radius and the fins' reach, seen from the side and a little above.
// `fins`: back to front, each from x0 to x1; n: how far it stands towards you (-1..1); c: which way across. `ends`: a fin's top
// and foot at column x, and how far out along it that is (0..1). `cells`: the bits of fin that heat up, [x, y, w, h, how far
// from the heat 0..1, its beat], only where they show.
const MOON_RTG = (() => {
  const T = -72, B = -35, rC = 7, rF = 20, slant = 0.26;
  const fins = [0, 180, 45, 135, 90].map(deg => {
    const a = deg * Math.PI / 180, front = deg === 90, c = front ? 0 : Math.cos(a), n = Math.sin(a), x = front ? [-1, 1] : [rC * c, rF * c];
    return { c, n: deg % 180 ? n : 0, x0: Math.round(Math.min(...x)), x1: Math.round(Math.max(...x)) };
  });
  const ends = (f, x) => {
    const u = f.c ? clamp((x + 0.5 - rC * f.c) / ((rF - rC) * f.c), 0, 1) : 0.5, o = f.n * (f.c ? rC + (rF - rC) * u : rF) * slant, cut = f.c && u > 0.86 ? 1 : 0;
    return [Math.round(T + 5 + o + cut), Math.round(B - 3 + o - cut), u];
  };
  const cells = [];
  let run = null;
  const flush = () => {
    if (!run) return;
    const n = Math.max(3, Math.round((run.b - run.t) / 5)), h = (run.b - run.t) / n;
    for (let r = 0; r < n; r++) {
      const y0 = Math.round(run.t + r * h), y1 = Math.round(run.t + (r + 1) * h);
      cells.push([run.x, y0, run.w, y1 - y0, run.far + run.u * 0.72 + Math.abs(r - (n - 1) / 2) / n * 0.15, run.u * 2]);
    }
    run = null;
  };
  for (let x = -rF; x < rF; x++) {
    const f = fins.filter(q => x >= q.x0 && x < q.x1).pop();
    if (!f || !f.n && Math.abs(x + 0.5) < rC || f.c && x === (f.c > 0 ? f.x1 - 1 : f.x0)) { flush(); continue; }   // (the can, or a fin's rim: they stay cold)
    const [t, b, u] = ends(f, x), key = [fins.indexOf(f), Math.floor(u * 5), t, b].join();
    if (run && run.key === key) { run.w++; continue; }
    flush();
    run = { key, x, w: 1, t, b, u, far: !f.c ? -0.3 : !f.n ? 0.36 : f.c < 0 ? 0 : 0.14 };
  }
  flush();
  return { T, B, rC, rF, slant, fins, ends, cells,
    heat: ['#ffd873', '#ffc258', '#ffab42', '#ff9433', '#fb7f2b', '#f06d27', '#e25e25', '#d25324', '#c04a24', '#ac4224', '#983b24'] };   // the hottest first
})();
function paintMoonNukeBody(tint = [1, 1, 1]) {
  const c = document.createElement('canvas'); c.width = NUKE.W; c.height = NUKE.H;
  const g = c.getContext('2d');
  const dust = col => {                            // the warm greys are dust (as in tools/aries_sprites.py)
    const q = col[0] === '#' && [1, 3, 5].map(k => parseInt(col.slice(k, k + 2), 16));
    return q && q[0] >= q[1] && q[1] >= q[2] && q[0] - q[2] >= 4 && q[0] - q[2] <= 30 ? `rgb(${q.map((v, k) => v * tint[k])})` : col;
  };
  const R = (x, y, w, h, col) => { g.fillStyle = dust(col); g.fillRect(Math.round(x) + NUKE.ox, Math.round(y) + NUKE.oy, Math.round(w), Math.round(h)); };
  const span = (l, r, y, col) => { l = Math.round(l); r = Math.round(r); if (r > l) R(l, y, r - l, 1, col); };
  const oval = (cx, cy, rx, ry, col) => {
    for (let dy = -ry; dy <= ry; dy++) { const hw = rx * Math.sqrt(Math.max(0, 1 - (dy / (ry + 0.5)) ** 2)); span(cx - hw, cx + hw, cy + dy, col); }
  };
  // the crate's army green, sun-bleached, and rubbed with this world's dust
  const worn = (col, k = 0.62) => { const q = [1, 3, 5].map(j => parseInt(col.slice(j, j + 2), 16)), m = (q[0] + q[1] + q[2]) / 3; return `rgb(${q.map((v, j) => Math.round((v + (m - v) * 0.4) * (1 + (tint[j] - 1) * k)))})`; };
  const LIT = worn('#a9b292'), MID = worn('#7f8a6a'), SHADE = worn('#59624a'), EDGE = '#262a22', LID = worn('#919c7a');
  // the ground it stands on: a thin skirt of dust, thinning out into the plain with no edge to it
  for (let k = 0; k < 900; k++) {
    const a = hash2(k, 1, 7) * 6.283, d = Math.pow(hash2(k, 2, 7), 0.7), x = Math.cos(a) * d * 54, y = 2 + Math.sin(a) * d * 9;
    g.globalAlpha = 0.6 * (1 - d) ** 0.8; R(x, y, hash2(k, 3, 7) < 0.3 ? 2 : 1, 1, ['#b3ada2', '#a8a297', '#8a857c'][k % 3]);
  }
  g.globalAlpha = 1;
  // the crate, from x -29 to 29: its lid seen at a slant, its front of planks in a heavy frame with bolted corners
  const x0 = -29, x1 = 29, top = -28, bot = 6, deep = 10, w = x1 - x0, h = bot - top;
  oval(5, bot, w / 2 + 4, 3, 'rgba(16,20,26,0.32)');
  for (let k = 0; k <= deep; k++) {
    const s = k * 0.7;
    span(x0 + s, x1 - s, top - k, EDGE);
    if (k < deep) span(x0 + s + 1, x1 - s - 1, top - k, k === deep - 1 ? LIT : LID);
  }
  R(x0, top, w, h, EDGE); R(x0 + 1, top + 1, w - 2, h - 2, MID);
  for (let x = x0 + 12; x < x1 - 4; x += 8) { R(x, top + 4, 1, h - 8, EDGE); R(x + 1, top + 4, 1, h - 8, LIT); }
  for (const [y, col] of [[top + 1, LIT], [bot - 5, MID]]) { R(x0 + 1, y, w - 2, 4, col); R(x0 + 1, y + 3, w - 2, 1, SHADE); }
  R(x0 + 1, top + 4, w - 2, 1, EDGE); R(x0 + 1, bot - 6, w - 2, 1, EDGE);
  for (const left of [true, false]) {
    const x = left ? x0 + 1 : x1 - 6;
    R(x, top + 1, 5, h - 2, left ? LIT : SHADE); R(left ? x + 5 : x - 1, top + 5, 1, h - 10, EDGE);
    for (const y of [top + 2, bot - 4]) R(x + 1, y, 2, 2, EDGE);
  }
  for (let k = 2; k < deep; k += 3) R(x0 + k * 0.7 + 2, top - k, w - 1.4 * k - 4, 1, SHADE);
  // the hatch, and the RTG in it: the back fins, the can with its cap, then the fins towards you
  oval(0, -33, 12, 3, EDGE); oval(0, -34, 10, 2, '#11151a');
  const { T, B, rC, slant, fins, ends } = MOON_RTG, RIM = '#262b32';
  const can = () => {
    for (let x = -rC; x < rC; x++) {
      const k = (x + 0.5) / rC, y = Math.sqrt(1 - k * k) * rC * slant;
      R(x, T - y, 1, B - T + 2 * y + 1, RIM);
      if (x > -rC && x < rC - 1) R(x, T - y + 1, 1, B - T + 2 * y - 1, k < -0.35 ? '#5b646e' : k > 0.4 ? '#2f363e' : '#454d57');
    }
    oval(0, T, rC - 1, 2, '#5b646e'); oval(0, T, rC / 2, 1, '#2f363e'); R(-1, T - 4, 2, 4, RIM); R(-2, T - 5, 4, 2, '#454d57');
  };
  for (const [j, f] of fins.entries()) {
    if (j === 2) can();
    const col = f.c < 0 ? (f.n ? '#f4f6f7' : '#d3d9dd') : f.n ? '#d3d9dd' : '#a4adb5';
    for (let x = f.x0; x < f.x1; x++) {
      const [t, b] = ends(f, x), rim = f.c && x === (f.c > 0 ? f.x1 - 1 : f.x0);
      R(x, t - 1, 1, b - t + 2, RIM);
      R(x, t, 1, b - t, rim ? (f.c < 0 ? '#f4f6f7' : '#a4adb5') : !f.c && x < 0 ? '#f4f6f7' : col);
    }
    const [t, b] = ends(f, f.c < 0 ? f.x0 : f.x1 - 1);
    R(f.c < 0 ? f.x0 - 1 : f.x1, t + 1, 1, b - t - 2, RIM);
    if (!f.c) R(f.x0 - 1, t + 1, 1, b - t - 2, RIM);
  }
  // the nuclear sign, a painted plate
  nukeSign(R, 0, -14, 6, worn('#e8bf48', 0.35), EDGE);
  // what gives its size away: a door in a lit frame, a ladder to the lid, rows of small windows
  R(-22, -2, 5, 7, EDGE); R(-21, -1, 3, 6, '#ffd98a'); R(-21, 1, 3, 4, '#5b5136');
  for (let y = top - 1; y < 4; y += 2) R(17, y, 3, 1, '#c9ccc8'); R(16, top - 2, 1, 32, EDGE); R(20, top - 2, 1, 32, EDGE);
  for (const x of [-21, -17, -13, 10, 23]) for (const y of [-19, -13]) if (x < 20 || y > -19) R(x, y, 2, 1, hash2(x, y, 5) < 0.75 ? '#ffd98a' : '#4a4d3c');
  for (let x = x0 + 9; x < x1 - 8; x += 4) if (Math.abs(x) > 12) R(x, top - 11, 1, 3, EDGE); R(x0 + 8, top - 11, 12, 1, EDGE); R(x1 - 20, top - 11, 12, 1, EDGE);   // a rail along the back of the lid
  // the dust banked against its foot: low, fine, lit from the left, thinning to nothing at its ends
  for (let x = -45; x < 45; x++) {
    const far = Math.abs(x + 2), over = Math.max(0, far - 28) / 16, h = (far < 28 ? 2.5 + 3 * (far / 28) ** 3 : 5.5 * Math.max(0, 1 - over) ** 1.6) + hash2(x, 3, 5) * 1.2;
    for (let j = 0; j < h; j++) {
      g.globalAlpha = far < 28 ? 1 : clamp(1.1 - over, 0, 1);
      R(x, 6 - j, 1, 1, j > h - 1.6 ? '#c9c4ba' : hash2(x, j, 9) < 0.2 ? '#8a857c' : x < 4 ? '#b3ada2' : '#a19b90');
    }
  }
  g.globalAlpha = 1;
  return c;
}
function drawMoonNuclear(b, z, k) {
  const body = moonNukeOf(worldOf(b.i)), G = nukeGeom(b, z), p = G.p * k, { bx, by } = G;
  const load = nukeLoad(b), t = game.time, v = hash2(b.i % 9973, 3, 91), on = load > 0.01;
  const R = (x, y, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(x, y, w, h); };
  const smooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = p < 1;
  ctx.save(); ctx.translate(bx, by); ctx.scale(p, p);
  ctx.drawImage(body, -NUKE.ox, -NUKE.oy);
  ctx.imageSmoothingEnabled = smooth;
  if (on) {
    // the fins: hottest at the can, further out along them and brighter the harder it works, the heat rippling outward
    const reach = 0.3 + 0.9 * load, a0 = ctx.globalAlpha, cooler = load > 0.6 ? 0 : 3;
    for (const [x, y, w, h, far, beat] of MOON_RTG.cells) {
      const q = Math.max(0, far / reach);
      if (q > 1) continue;
      ctx.globalAlpha = a0 * (0.35 + 0.6 * load) * (1 - q * q * 0.8) * (0.84 + 0.16 * Math.sin(t * 3 - far * 12 + beat + v * 6));
      R(x, y, w, h, MOON_RTG.heat[Math.min(7, q * 8 | 0) + cooler]);
    }
    ctx.globalAlpha = a0;
    // the uranium's green light, round the hatch and under the lid
    const a = (0.4 + 0.6 * load) * (0.8 + 0.2 * Math.sin(t * 2.2 + v * 6));
    R(-10, -34, 20, 1, `rgba(120,240,70,${a})`); for (const x of [-23, 7]) R(x, -24, 16, 1, `rgba(120,240,70,${a})`);
    ctx.fillStyle = `rgba(140,255,90,${0.13 * a})`;
    for (const s of [1, 0.72]) { ctx.beginPath(); ctx.ellipse(0, -33, 17 * s, 5 * s, 0, 0, Math.PI * 2); ctx.fill(); }
  }
  if ((t * 0.9 + v) % 1 < 0.5) {                         // the lamp on its corner
    ctx.fillStyle = 'rgba(255,74,58,0.3)'; ctx.beginPath(); ctx.arc(24, -24, 3, 0, Math.PI * 2); ctx.fill();
    R(23, -25, 2, 2, '#ff4a3a');
  } else R(23, -25, 2, 2, '#5a1a14');
  ctx.restore();
}
// ---------- the fusion plant ----------
// A steel ring standing upright on a cradle of two legs over a control hall, on a wide pad. Three laser units
// clamped on the ring fire red beams into the middle, where a little sun burns. At work the sun breathes (swelling
// and brightening once a second or so, harder the more it makes), flares lick off its rim, the lasers pulse each on
// its own beat, lights chase round the ring, and its light spills onto the pad. Idle, the sun shrinks to a dull
// ember and the lasers go dark. Same body canvas and pixel size as the nuclear plant. Drawing only.
const FUS = { cy: -40, rOut: 33, rIn: 25, tip: 20, emit: [-90, 30, 150] };   // tip: how near the middle the emitters' nozzles reach   // the ring's centre (body pixels), radii, laser spots (degrees)
let fusionBody = null;
function paintFusionBody() {
  const c = document.createElement('canvas'); c.width = NUKE.W; c.height = NUKE.H;
  const g = c.getContext('2d');
  const R = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(Math.round(x) + NUKE.ox, Math.round(y) + NUKE.oy, Math.round(w), Math.round(h)); };
  // the platform: a broad graphite base, a white plinth stepped up on it, cyan light strips along their fronts
  g.fillStyle = 'rgba(16,20,26,0.32)'; g.beginPath(); g.ellipse(NUKE.ox + 3, NUKE.oy + 6, 52, 3, 0, 0, Math.PI * 2); g.fill();
  for (let y = -14; y < 8; y++) { const hw = 54 + (y + 14) * 0.15; R(-hw, y, hw * 2, 1, y >= 5 ? '#262c35' : y === -14 ? '#6b7684' : '#3e4652'); }
  R(-54, 4, 108, 1, '#2a6f96');
  for (let y = -12; y < 3; y++) { const hw = 40 + (y + 12) * 0.1; R(-hw, y, hw * 2, 1, y >= 0 ? '#9aa4ad' : y === -12 ? '#ffffff' : '#d9dde2'); }
  R(-40, 0, 80, 1, '#2a6f96');
  for (let x = -36; x < 38; x += 12) R(x, -11, 1, 11, '#b3bac2');                 // plinth panel seams
  // the wings: white modular halls either side, a dark glass band of windows, capacitor banks on their roofs
  for (const side of [-1, 1]) {
    const x0 = side < 0 ? -52 : 30, x1 = x0 + 22;
    R(x0, -24, 22, 14, '#1d2228'); R(x0 + 1, -23, 20, 13, '#e2e7eb'); R(x0 + 1, -23, 20, 1, '#ffffff');
    R(side < 0 ? x0 + 1 : x1 - 4, -23, 3, 13, '#aab3bb');                           // its shaded end
    R(x0 + 2, -19, 18, 4, '#173848'); for (let x = x0 + 3; x < x1 - 2; x += 3) R(x, -19, 1, 4, '#2b4f63');
    R(x0 + 2, -19, 18, 1, '#3f7f9c');
    for (let k = 0; k < 3; k++) {                                                    // capacitor drums
      const cx = x0 + 4 + k * 6;
      R(cx - 1, -33, 5, 9, '#1d2228'); R(cx, -32, 3, 8, '#c9d0d6'); R(cx, -32, 1, 8, '#eef1f4');
      R(cx, -30, 3, 1, '#2a6f96'); R(cx, -27, 3, 1, '#2a6f96');
    }
  }
  // the cradle: two sleek graphite arms rising from the plinth to hold the ring's lower flanks, a cyan seam in each
  for (const side of [-1, 1]) for (let i = 0; i <= 26; i++) {
    const f = i / 26, x = side * (30 - f * 9 - Math.sin(f * Math.PI) * 3), y = -11 - f * 16, w = 5 - f * 1.5;
    R(x - w / 2, y, w, 2, '#1d2228'); R(x - w / 2 + 1, y, w - 2, 2, side < 0 ? '#6b7684' : '#454e5b');
    R(Math.round(x), y, 1, 2, '#2a6f96');
  }
  // the pedestal under the ring: a tapered column with the power conduit running up its face into the ring
  for (let y = -12; y < 0; y++) { const hw = 7 - (y + 12) * -0.12; R(-hw, y, hw * 2 + 1, 1, '#1d2228'); R(-hw + 1, y, hw * 2 - 1, 1, y < -10 ? '#ffffff' : '#c9cfd5'); }
  R(0, -12, 1, 12, '#2a6f96');
  // the entrance: glass doors in the plinth's face, lit
  R(-5, -6, 4, 6, '#1d2228'); R(-4, -5, 2, 5, '#7fd3ee'); R(2, -6, 4, 6, '#1d2228'); R(3, -5, 2, 5, '#7fd3ee');
  // the ring: a magnet ring. A glowing containment track round its inner face (lit live), white armour panels
  // lit from the top left with dark seams between them, twelve gold superconducting coils wrapped round it, and a
  // graphite outer rim with vents
  const { cy, rOut, rIn } = FUS;
  for (let y = -rOut; y <= rOut; y++) for (let x = -rOut; x <= rOut; x++) {
    const d = Math.hypot(x, y);
    if (d < rIn || d > rOut) continue;
    const a = Math.atan2(y, x), light = -(x + y) / (d * 1.414), k = light > 0.55 ? 0 : light > -0.1 ? 1 : light > -0.6 ? 2 : 3;
    const u = ((a + Math.PI) / (Math.PI * 2) * 12) % 1;               // where it is between two coils, 0..1
    const tu = ((a + Math.PI) / (Math.PI * 2) * 36) % 1;               // and between two armour seams
    let col;
    if (d > rOut - 1 || d < rIn + 0.6) col = '#1d2228';                                        // outline
    else if (d < rIn + 1.8) col = '#173848';                                                    // the containment track
    else if (d < rIn + 2.6 || (d > rOut - 3 && d < rOut - 2.2)) col = '#2b3038';               // trim lines
    else if (d >= rOut - 2.2) col = tu < 0.12 ? '#1d2228' : ['#6b7684', '#4c5560', '#3a4250', '#2b3038'][k];   // graphite rim, vents
    else if (u < 0.22) col = ['#f7dd8a', '#f2c14e', '#c98f2a', '#8a6420'][k];                // a coil
    else if (u < 0.26 || u > 0.97) col = '#2b3038';                                              // the coil's edges
    else if (tu < 0.08) col = ['#a9b3bf', '#8a95a3', '#6b7684', '#4c5560'][k];                // armour seams
    else col = ['#ffffff', '#e2e7eb', '#aab3bb', '#7f8892'][k];                                 // armour
    R(x, cy + y, 1, 1, col);
  }
  // the three laser emitters: sleek graphite pods set through the ring, pointing at the middle. Finned heat sinks out
  // the back, a gold clamp collar where they pass the ring, panel seams, and a dark focusing nozzle at the tip
  // (its lens, charge ring and status light are drawn live in drawFusion)
  for (const deg of FUS.emit) {
    const a = deg * Math.PI / 180, dx = Math.cos(a), dy = Math.sin(a);
    const lightSide = Math.sign(dy - dx) || 1;     // which flank faces the light (top left)
    const r0 = FUS.tip, r1 = rOut + 9;
    for (let py = -rOut - 12; py <= rOut + 12; py++) for (let px = -rOut - 12; px <= rOut + 12; px++) {
      const r = px * dx + py * dy, w = -px * dy + py * dx;   // along the pod (out from the middle) and across it
      if (r < r0 || r > r1) continue;
      const hw = r < rIn + 1 ? 1.1 + (r - r0) * 0.45 : r <= rOut + 4 ? 3.3 : 4.4;
      if (Math.abs(w) > hw) continue;
      let col;
      if (Math.abs(w) > hw - 0.9) col = '#1d2228';                                   // its outline
      else if (r < rIn - 1) col = '#2b3038';                                           // the nozzle
      else if (r > rOut + 4) col = Math.floor(r) % 2 ? '#3a4450' : '#7c8796';         // heat-sink fins
      else if (r >= rOut - 0.5 && r <= rOut + 1.5) col = w * lightSide < 0 ? '#f2c14e' : '#c98f2a';   // clamp collar
      else if (Math.abs(w) < 0.6) col = '#6a1c1c';                                     // the energy channel down its spine
      else if (Math.abs(r - (rIn + 5)) < 0.5 || Math.abs(r - (rOut - 3)) < 0.5) col = '#8a95a3';      // panel seams
      else col = w * lightSide < -1 ? '#6b7684' : w * lightSide > 1 ? '#2a3039' : '#454e5b';       // graphite armour
      R(px, cy + py, 1, 1, col);
    }
  }
  return c;
}
function fusionGeom(b, z) {
  const [tx, ty] = toScreen(b.i % W + 0.5, ((b.i / W) | 0) + 0.5), p = z * NUKE.px;
  return { tx, ty, p, bx: tx, by: ty + 6 * p };
}
function onFusion(b, z, x, y) {
  const G = fusionGeom(b, z), p = G.p;
  return Math.hypot(x - G.bx, y - (G.by + FUS.cy * p)) < (FUS.rOut + 5) * p || Math.abs(x - G.bx) < 52 * p && y > G.by - 12 * p && y < G.by + 8 * p;
}
function fusionLoad(b) {
  if (!owner[b.i]) return 1;
  const c = game.countries[countryOf[b.i]];
  return c && c.mw && c.pw && c.pw.fusions ? clamp((c.mw.fusion || 0) / (c.pw.fusions * CFG.buildings.fusion.gen), 0, 1) : 0;
}
function drawFusion(b, z, k) {
  if (!fusionBody) fusionBody = paintFusionBody();
  const G = fusionGeom(b, z), p = G.p * k, { bx, by } = G;
  const load = fusionLoad(b), t = game.time, v = hash2(b.i % 9973, 4, 94), on = load > 0.01;
  const R = (x, y, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(x, y, w, h); };
  const disc = (cx, cy, r, col) => {               // a filled circle in whole body pixels: stays crisp and round
    ctx.fillStyle = col;
    for (let dy = -Math.round(r); dy <= Math.round(r); dy++) { const hw = Math.round(Math.sqrt(Math.max(0, r * r - dy * dy))); ctx.fillRect(cx - hw, cy + dy, hw * 2 + 1, 1); }
  };
  const glow = (cx, cy, r, col, a) => {
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(1, `rgba(${col},0)`);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  };
  const smooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = p < 1;
  ctx.save(); ctx.translate(bx, by); ctx.scale(p, p);
  ctx.drawImage(fusionBody, -NUKE.ox, -NUKE.oy);
  ctx.imageSmoothingEnabled = smooth;
  const cy = FUS.cy, pulse = on ? 0.5 + 0.5 * Math.sin(t * Math.PI * 2 / (1.6 - 0.6 * load) + v * 6) : 0;
  ctx.globalCompositeOperation = 'lighter';
  if (on) {
    // the containment track glows cyan, breathing with the sun, and three bright pulses race round it
    ctx.lineWidth = 1;
    ctx.strokeStyle = `rgba(90,220,255,${0.35 + 0.35 * pulse})`;
    ctx.beginPath(); ctx.arc(0.5, cy + 0.5, FUS.rIn + 1.2, 0, Math.PI * 2); ctx.stroke();
    const spin = t * (1.5 + 3 * load);
    for (let q = 0; q < 3; q++) for (let k2 = 0; k2 < 10; k2++) {
      const a = spin + q * Math.PI * 2 / 3 - k2 * 0.05;
      ctx.fillStyle = `rgba(200,250,255,${0.9 * (1 - k2 / 10)})`;
      ctx.fillRect(Math.round(Math.cos(a) * (FUS.rIn + 1.2)), Math.round(cy + Math.sin(a) * (FUS.rIn + 1.2)), 1, 1);
    }
    // the coils hum: each glows amber in turn
    for (let q = 0; q < 12; q++) {
      const a = (q + 0.11) / 12 * Math.PI * 2 - Math.PI, hum = 0.5 + 0.5 * Math.sin(t * 4 - q * 0.9);
      const rr = (FUS.rIn + FUS.rOut) / 2;
      ctx.fillStyle = `rgba(255,190,80,${(0.08 + 0.22 * hum) * (0.3 + 0.7 * load)})`;
      ctx.beginPath(); ctx.arc(0.5 + Math.cos(a) * rr, cy + 0.5 + Math.sin(a) * rr, 2, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (on) {
    // the sun's light on the pad under the ring
    ctx.save(); ctx.translate(0, -2); ctx.scale(1, 0.25); glow(0, 0, 40, '255,170,90', (0.12 + 0.12 * pulse) * load); ctx.restore();
    glow(0, cy, FUS.rIn - 1, '255,180,90', (0.3 + 0.3 * pulse) * (0.4 + 0.6 * load));
  }
  // the lasers: a red beam with a white-hot middle, each pulsing on its own beat
  FUS.emit.forEach((deg, j) => {
    const a = deg * Math.PI / 180, dx = Math.cos(a), dy = Math.sin(a), lx = dx * (FUS.tip - 0.5), ly = cy + dy * (FUS.tip - 0.5);
    const beat = Math.sin(t * 9 + j * 2.1 + v * 4), fire = on && beat > -0.3, pw = fire ? 0.95 : on ? 0.25 : 0;
    ctx.globalCompositeOperation = 'source-over';
    // status light on the heat sink: blue while it runs, slow red blink when idle
    const sx = dx * (FUS.rOut + 6), sy = cy + dy * (FUS.rOut + 6);
    R(Math.round(sx) - 0.5, Math.round(sy) - 0.5, 1, 1, on ? ((t * 2 + j) % 1 < 0.7 ? '#7fe3ff' : '#2a6f96') : ((t * 0.8 + j) % 1 < 0.3 ? '#ff4a3a' : '#5a1a14'));
    // the energy channel down the pod's spine: pulses of red light running in toward the nozzle
    if (on) {
      ctx.globalCompositeOperation = 'lighter';
      for (let r = FUS.tip + 1; r <= FUS.rOut + 4; r++) {
        const f = ((FUS.rOut + 4 - r) / 14 - t * 2.2 - j * 0.33) % 1, a2 = (0.25 + 0.75 * Math.pow(1 - ((f + 1) % 1), 3)) * (fire ? 1 : 0.5);
        ctx.fillStyle = `rgba(255,70,50,${a2})`;
        ctx.fillRect(Math.round(dx * r) - 0.5 + 0.5, Math.round(cy + dy * r) - 0.5 + 0.5, 1, 1);
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    // the lens: dull red at rest, white-hot while it fires
    R(lx - 1, ly - 1, 2, 2, fire ? '#fff0ea' : on ? '#ff5a4a' : '#4a1a1a');
    if (on) {                                      // charge ring: red sparks circling the nozzle, closing in before each shot
      ctx.globalCompositeOperation = 'lighter';
      const charge = (beat + 1) / 2;
      for (let q = 0; q < 6; q++) {
        const b2 = q / 6 * Math.PI * 2 + t * 7, rr = 3.2 - charge * 1.6;
        const across = Math.cos(b2) * rr, along = 1.5 + Math.sin(b2) * 0.9;      // a ring round the nozzle's axis
        const px = lx + dx * along - dy * across, py = ly + dy * along + dx * across;
        ctx.fillStyle = `rgba(255,90,70,${0.35 + 0.55 * charge})`; ctx.fillRect(px - 0.5, py - 0.5, 1, 1);
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    if (!pw) return;
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.strokeStyle = `rgba(255,40,40,${0.35 * pw})`; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(0, cy); ctx.stroke();
    ctx.strokeStyle = `rgba(255,60,50,${0.8 * pw})`; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = `rgba(255,230,220,${pw})`; ctx.lineWidth = 0.8; ctx.stroke();
    ctx.lineCap = 'butt';
  });
  // the sun: round, every layer on the centre, breathing with the pulse
  if (on) glow(0, cy, 13 + 3 * pulse + 2 * load, '255,140,50', 0.9);
  ctx.globalCompositeOperation = 'source-over';
  if (on) {
    for (let j = 0; j < 16; j++) {                 // flares, straight out from the centre
      const a = j / 16 * Math.PI * 2 + t * 0.4, L = 2 + hash2(j, Math.floor(t * 8), 95) * 4 + pulse * 3;
      for (let i = 0; i < L; i++) {
        const q = 9 + pulse + i;
        ctx.fillStyle = `rgba(255,${200 - i * 12},80,${Math.max(0, 0.9 - i * 0.13)})`;
        ctx.fillRect(Math.round(Math.cos(a) * q), Math.round(cy + Math.sin(a) * q), 1, 1);
      }
    }
    const r0 = 7 + 2 * load + 1.5 * pulse;
    disc(0, cy, r0 + 1, '#ffb347'); disc(0, cy, r0, '#ffd27a'); disc(0, cy, r0 - 2, '#fff1c2'); disc(0, cy, Math.max(2, r0 - 5), '#ffffff');
    for (let j = 0; j < 4; j++) {                  // boiling spots on its face
      const a = hash2(j, Math.floor(t * 6), 96) * 6.28, r = hash2(j, Math.floor(t * 6), 97) * (r0 - 3);
      R(Math.round(Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), 1, 1, '#ffe08a');
    }
  } else {                                         // idle: a dull ember held in the ring
    disc(0, cy, 3, '#7a3a1a'); disc(0, cy, 1.5, '#b85a2a');
  }
  // the facility: light strips run along the platform, power climbs the conduit into the ring, the capacitor
  // drums charge in turn, and beacons blink on the corners
  ctx.globalCompositeOperation = 'lighter';
  if (on) {
    for (const [y, hw] of [[4, 54], [0, 40]]) for (let x = -hw; x < hw; x += 2) {
      const f = ((x + hw) / (hw * 2) - t * 0.5) % 1, a = 0.25 + 0.6 * Math.pow(1 - ((f + 1) % 1), 6);
      ctx.fillStyle = `rgba(90,220,255,${a})`; ctx.fillRect(x, y, 2, 1);
    }
    for (let y = -12; y < 0; y++) {
      const f = ((-y) / 12 + t * 1.6) % 1;
      ctx.fillStyle = `rgba(120,235,255,${0.3 + 0.7 * Math.pow(f, 4)})`; ctx.fillRect(0, y, 1, 1);
    }
    for (const x0 of [-52, 30]) for (let k = 0; k < 3; k++) {
      const lvl = (t * 0.7 + k * 0.33 + (x0 < 0 ? 0 : 0.5)) % 1;
      ctx.fillStyle = `rgba(90,220,255,${0.35 + 0.5 * lvl})`;
      ctx.fillRect(x0 + 4 + k * 6, -30, 3, 1); if (lvl > 0.5) ctx.fillRect(x0 + 4 + k * 6, -27, 3, 1);
    }
    ctx.fillStyle = 'rgba(90,200,240,0.18)'; ctx.fillRect(-50, -19, 18, 4); ctx.fillRect(32, -19, 18, 4);   // lit windows
  }
  ctx.globalCompositeOperation = 'source-over';
  for (const [lx, ph] of [[-52, 0], [53, 0.5]]) {  // beacons on the platform's corners
    const lit = (t * 0.9 + v + ph) % 1 < 0.5;
    R(lx - 1, -16, 2, 2, lit ? (on ? '#7fe3ff' : '#ff4a3a') : (on ? '#1d4f66' : '#5a1a14'));
  }
  ctx.restore();
}
const nukeSea = new WeakMap();   // per plant: which way the open sea is, and the nearest water tile
function nukeSeaOf(b) {
  let s = nukeSea.get(b);
  if (!s) nukeSea.set(b, s = seaFrom(b.i));
  return s;
}
function seaFrom(i) {                              // (worked out from the map as it is now: the rules use this one, see bigBoxes)
  const x = i % W, y = (i / W) | 0;
  let vx = 0, vy = 0, best = 1e9, wx = x + 1, wy = y;
  for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
    if ((!dx && !dy) || !inb(x + dx, y + dy) || biome[idx(x + dx, y + dy)] !== OCEAN) continue;
    const d = Math.hypot(dx, dy); vx += dx / (d * d); vy += dy / (d * d);
    if (d < best) { best = d; wx = x + dx; wy = y + dy; }
  }
  const L = Math.hypot(vx, vy);
  return L ? { vx: vx / L, vy: vy / L, wx, wy } : { vx: 1, vy: 0, wx, wy };
}
// how hard it's working, 0..1 (one on nobody's land just always runs)
function nukeLoad(b) {
  if (!owner[b.i]) return 1;
  const c = game.countries[countryOf[b.i]];
  return c && c.mw && c.pw && c.pw.nukes ? clamp((c.mw.nuke || 0) / (c.pw.nukes * CFG.buildings.nuclear.gen), 0, 1) : 0;
}
// where it all goes on screen: the plant's tile (pump house), the sea's way, the mirror, body pixel size, and the
// body's ground centre, placed so the reactor's front sits a little inland of the pump house (further when the sea
// is up the screen, so the dome doesn't hide the pump house)
const drySide = i => worldOf(i).sheet.ground.sea === false;   // no sea on this world: the plant stands anywhere, and looks it
function nukeGeom(b, z) {
  if (drySide(b.i)) {
    const [tx, ty] = toScreen(b.i % W + 0.5, ((b.i / W) | 0) + 0.5), p = z * NUKE.px * NUKE.dry;
    return { tx, ty, dx: 0, dy: 1, flip: 1, p, bx: tx, by: ty + 6 * p };
  }
  const S = nukeSeaOf(b), x = b.i % W + 0.5, y = ((b.i / W) | 0) + 0.5;
  const [tx, ty] = toScreen(x, y), [ax, ay] = toScreen(x + S.vx, y + S.vy);
  const L = Math.hypot(ax - tx, ay - ty) || 1, dx = (ax - tx) / L, dy = (ay - ty) / L;
  const flip = dx < -0.2 ? -1 : 1, p = z * NUKE.px, gap = (0.7 + 0.9 * Math.max(0, -dy)) * z;
  return { S, tx, ty, dx, dy, flip, p, bx: tx - dx * gap - 38 * flip * p, by: ty - dy * gap - 4 * p };
}
// is screen point (x, y) on the plant as drawn?
function onNuke(b, z, x, y) {
  const G = nukeGeom(b, z), p = G.p;
  if (drySide(b.i)) { const dx = Math.abs(x - G.bx), dy = (y - G.by) / p; return dy < 9 && dy > (dx < 21 * p ? -78 : -39) && dx < 34 * p; }   // (the crate, and the RTG on top)
  const u = (x - G.bx) * G.flip / p, v = (y - G.by) / p;   // (in its own pixels: the crate stands on the left)
  return u > -84 && u < 48 && v > (u < -50 ? -24 : -62) && v < 8 || Math.hypot(x - G.tx, y - G.ty) < Math.max(8, 8 * p);
}
function drawNuclear(b, z, k) {
  if (drySide(b.i)) return drawMoonNuclear(b, z, k);
  if (!nukeBody) nukeBody = paintNukeBody();
  const G = nukeGeom(b, z), { S, tx, ty, dx, dy, flip, bx, by } = G, p = G.p * k;
  const load = nukeLoad(b), t = game.time, v = hash2(b.i % 9973, 3, 91), on = load > 0.01;
  const [mx, my] = toScreen(S.wx + 0.5, S.wy + 0.5);   // the pipe mouth, out in the water
  const R = (x, y, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(x, y, w, h); };
  const body = () => {
    const smooth = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = p < 1;
    ctx.save(); ctx.translate(bx, by); ctx.scale(p * flip, p);
    ctx.drawImage(nukeBody, -NUKE.ox, -NUKE.oy);
    if (on) crateGlow((0.55 + 0.45 * load) * (0.88 + 0.12 * Math.sin(t * 1.6 + v * 6)));   // (a slow, soft breath)
    ctx.imageSmoothingEnabled = smooth;
    // the reactor's band: a cold teal at rest, a bright pulsing glow at work
    if (on) {
      const a = (0.35 + 0.6 * load) * (0.75 + 0.25 * Math.sin(t * 2.6 + v * 6));
      ctx.fillStyle = `rgba(111,243,255,${0.16 * a})`;
      ctx.beginPath(); ctx.ellipse(28, -7, 19, 6, 0, 0, Math.PI * 2); ctx.fill();
      R(15, -8, 27, 2, `rgba(140,248,255,${a})`);
    }
    // the wall fans, spinning with the turbines
    const spin = t * (0.6 + 9 * load) + v * 6;
    for (const [fx, ph] of [[-9, 0], [1, 1.1]]) {
      for (let j = 0; j < 3; j++) {
        const a = (on ? spin : v * 6) + ph + j * Math.PI * 2 / 3;
        for (let s = 1; s <= 3; s++) R(fx + Math.cos(a) * s - 0.6, Math.sin(a) * s - 0.6, 1.2, 1.2, '#aab3bb');
      }
      R(fx - 0.5, -0.5, 1, 1, '#e2e7eb');
    }
    // warning lamps on the dome and the stack, blinking out of step
    for (const [lx, ly, ph] of [[28, -26, 0], [45.5, -69, 0.5]]) {
      if ((t * 0.9 + v + ph) % 1 < 0.5) {
        ctx.fillStyle = 'rgba(255,74,58,0.3)'; ctx.beginPath(); ctx.arc(lx, ly, 3, 0, Math.PI * 2); ctx.fill();
        R(lx - 1, ly - 1, 2, 2, '#ff4a3a');
      } else R(lx - 1, ly - 1, 2, 2, '#5a1a14');
    }
    ctx.restore();
  };
  // two pipes from the reactor to the pump house and on into the sea: cold water in, warm water out
  const pipes = () => {
    const sx = bx + 41 * flip * p, sy = by + 3 * p, pts = [[sx, sy], [tx, ty], [mx, my]];
    for (const [off, col, dir] of [[-1.6, '#7fd6ff', 1], [1.6, '#ffb36b', -1]]) {
      const nx = -dy * off * p, ny = dx * off * p;
      ctx.beginPath();
      pts.forEach(([px, py], j) => j ? ctx.lineTo(px + nx, py + ny) : ctx.moveTo(px + nx, py + ny));
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.lineWidth = 3.2 * p; ctx.strokeStyle = '#2b3038'; ctx.stroke();
      ctx.lineWidth = 2 * p; ctx.strokeStyle = '#8d96a0'; ctx.stroke();
      if (on) {
        ctx.setLineDash([1.6 * p, 3.4 * p]); ctx.lineDashOffset = dir * t * 10 * p * (0.3 + load);
        ctx.lineWidth = 1.1 * p; ctx.strokeStyle = col; ctx.stroke();
        ctx.setLineDash([]); ctx.lineDashOffset = 0;
      }
      ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
    }
  };
  // at the mouth: an intake grate, ripples rolling out, pale streaks of warm water drifting off to sea
  const water = () => {
    ctx.save(); ctx.translate(mx, my); ctx.scale(p, p);
    if (on) {
      for (let j = 0; j < 3; j++) {
        const f = (t * 0.5 + j / 3 + v) % 1, r = 3 + f * 12;
        ctx.strokeStyle = `rgba(210,238,255,${0.5 * (1 - f) * (0.4 + 0.6 * load)})`; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.55, 0, 0, Math.PI * 2); ctx.stroke();
      }
      for (let j = 0; j < 7; j++) {
        const f = (t * 0.3 + j / 7 + v * 3) % 1, d = 4 + f * 24, side = (hash2(j, 7, 92) - 0.5) * 12 * (0.3 + f), s = 1.5 + f * 2.5;
        R(dx * d - dy * side - s / 2, dy * d + dx * side - s * 0.3, s, s * 0.6, `rgba(190,240,255,${0.55 * (1 - f) * load})`);
      }
    }
    R(-3, -2, 6, 4, '#1d232a'); R(-2, -1, 1, 2, '#6b747d'); R(0, -1, 1, 2, '#6b747d'); R(2, -1, 1, 2, '#6b747d');
    ctx.restore();
  };
  const pump = () => {
    ctx.save(); ctx.translate(tx, ty); ctx.scale(p, p);
    R(-7, -6, 14, 10, '#2b3038'); R(-6, -5, 12, 8, '#b8c0c8'); R(-6, -5, 12, 2, '#d5dade');
    R(-7, -8, 14, 3, '#2f6fa8'); R(-7, -8, 14, 1, '#5b9bd0'); R(-2, -1, 4, 4, '#353c44');
    ctx.restore();
  };
  // steam off the towers: fat white billows that swell, grey and drift off downwind. A cloud hangs over a busy plant.
  const steam = () => {
    if (!on) return;
    ctx.save(); ctx.translate(bx, by); ctx.scale(p, p);
    const n = 5 + Math.round(load * 8), a0 = 0.45 + 0.45 * load;
    if (load > 0.4) {
      ctx.fillStyle = `rgba(232,236,240,${0.16 * load})`;
      ctx.beginPath(); ctx.ellipse(-6 * flip + 22, -96, 38, 11, 0, 0, Math.PI * 2); ctx.fill();
    }
    for (const [cx0, top, w0, sd] of [[-8, -56, 9, 1], [-32, -52, 10, 2]]) {
      const cx = cx0 * flip;
      for (let j = 0; j < n; j++) {
        const f = (t * 0.16 + v * 5 + sd * 0.37 + j / n) % 1, s = w0 * (1.1 + f * 2.2) * (0.6 + 0.4 * load);
        const px = cx + Math.sin(f * 4 + j * 1.7 + sd) * 2.5 + f * f * 34, py = top - 2 - f * 46;
        const a = a0 * Math.pow(1 - f, 0.9) * Math.min(1, f * 7), sh = Math.round(246 - f * 44);
        ctx.fillStyle = `rgba(${sh},${sh + 2},${sh + 6},${a})`;
        ctx.fillRect(px - s / 2, py - s / 2, s, s * 0.8);
        ctx.fillStyle = `rgba(${sh},${sh + 2},${sh + 6},${a * 0.75})`;
        ctx.fillRect(px - s * 0.95, py - s * 0.05, s * 0.6, s * 0.55);
        ctx.fillRect(px + s * 0.25, py - s * 0.7, s * 0.6, s * 0.55);
      }
    }
    for (let j = 0; j < 3; j++) {                  // the turbine hall's roof vents breathe a little too
      const f = (t * 0.4 + v * 2 + j / 3) % 1, s = 2 + f * 4;
      ctx.fillStyle = `rgba(240,242,245,${0.5 * (1 - f) * load})`;
      ctx.fillRect(4 * flip + Math.sin(f * 5 + j) - s / 2 + f * 6, -15 - f * 14 - s / 2, s, s);
    }
    ctx.restore();
  };
  if (dy < -0.3) { water(); pipes(); pump(); body(); }   // the sea behind the plant (up the screen): pipes first
  else { body(); water(); pipes(); pump(); }
  steam();
}
// Mining rigs and ice drills at work, drawn over their sprite in its own 32x32 pixels: a steel hammer block hauled
// up the derrick and dropped onto the drill string. Each blow jolts the machine, throws sparks and a ring of dust
// off the base and kicks chunks out onto the pile, while a diesel stack on the side puffs sooty exhaust and
// coughs a fat cloud on every stroke. The lamp up top blinks while it runs, and glows red when it has no power.
const DRILL_ANIM = {
  rig:   { top: 6, bot: 18, base: 24, lamp: [14, 2, 4, 3], on: '#ffe066', off: '#9a7414', stack: [4, 15, 9], period: 0.85 },
  drill: { top: 5, bot: 15, base: 19, lamp: [14, 1, 4, 3], on: '#8fe0ff', off: '#2a6f96', stack: [25, 9, 10], period: 1.0 },
};
const CHIP = { forest: ['#a0683e', '#d9a066'], stone: ['#9aa1a8', '#d6dade'], iron: ['#b4613d', '#ef9a6a'], ice: ['#d8eef8', '#ffffff'] };
function drillEffort(b) {
  if (b.type === 'rig') return effortOf(b);
  const c = owner[b.i] ? game.countries[countryOf[b.i]] : null;   // an ice drill runs while its network fills a pad
  const net = c && pipeNetOf(b.i);
  return !c ? 1 : net && net.flow > 0 ? (c.sat ?? 1) : 0;
}
// where the hammer is in its stroke: 0..1 up the derrick, and how far past the blow we are (-1: not just after one)
function drillStroke(b) {
  const A = DRILL_ANIM[b.type], e = drillEffort(b);
  if (e <= 0) return { e, lift: 0, after: -1 };
  const q = (game.time / (A.period / Math.max(0.35, e)) + hash2(b.i % 9973, 5, 81)) % 1;
  const lift = q < 0.72 ? Math.sin(q / 0.72 * Math.PI / 2) : q < 0.8 ? 1 - (q - 0.72) / 0.08 : 0;   // haul up slow, drop fast
  return { e, lift, after: q >= 0.8 ? (q - 0.8) / 0.2 : -1 };
}
// the jolt when the hammer lands, in tiles (the sprite is drawn this far lower)
const drillJolt = b => { const s = DRILL_ANIM[b.type] && drillStroke(b); return s && s.after >= 0 && s.after < 0.12 ? 0.035 : 0; };   // about one sprite pixel
function drawDrill(b, z) {
  const A = DRILL_ANIM[b.type], x = b.i % W, y = (b.i / W) | 0, size = z * 1.25, p = size / 32, v = hash2(x, y, 82);
  const { e, lift, after } = drillStroke(b), [sx, sy] = toScreen(x + 0.5, y + 0.5);
  const kind = b.type === 'drill' ? 'ice' : b.work ? ['iron', 'stone', 'forest'].reduce((m, k) => b.work[k] > (b.work[m] || 0) ? k : m, 'iron') : 'stone';
  const [chipD, chipL] = CHIP[kind];
  ctx.save();
  ctx.translate(sx - size / 2, sy - size / 2 + drillJolt(b, z) * z); ctx.scale(p, p);   // now in sprite pixels
  const R = (x2, y2, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x2, y2, w, h); };
  // exhaust stack
  const [kx, ky, kh] = A.stack;
  R(kx - 0.5, ky - 0.5, 3, kh + 1, '#1c2028'); R(kx, ky, 2, kh, '#4a515c'); R(kx, ky, 1, kh, '#6b7480'); R(kx - 0.5, ky - 1, 3, 1.2, '#2b3038');
  // hammer block, riding the drill string
  const hy = A.bot - (A.bot - A.top) * lift;
  R(13, hy - 0.5, 6, 4, '#1c2028'); R(13.5, hy, 5, 3, '#8d96a0'); R(13.5, hy, 5, 1, '#c9ced6'); R(17.5, hy, 1, 3, '#5f6b7d');
  // lamp: blinking amber/blue while it works, red when it's stopped for want of power
  const [lx, ly, lw, lh] = A.lamp, c = owner[b.i] ? game.countries[countryOf[b.i]] : null;
  const noPower = c && satOf(b, c) < 0.05, blink = Math.floor(game.time * 2.2 + v * 4) % 2 === 0;
  const lamp = noPower ? (blink ? '#ff5a4a' : '#7a1f18') : e > 0 && blink ? A.on : A.off;
  if (e > 0 && blink || noPower && blink) {
    ctx.fillStyle = noPower ? 'rgba(255,90,74,0.28)' : A.on + '44';
    ctx.beginPath(); ctx.arc(lx + lw / 2, ly + lh / 2, 4.5, 0, Math.PI * 2); ctx.fill();
  }
  R(lx, ly, lw, lh, lamp);
  if (after >= 0) {
    const cx = 16, cy = A.base, k = after;
    if (k < 0.3) {                                               // sparks off the blow
      ctx.globalAlpha = 1 - k / 0.3;
      for (let j = 0; j < 6; j++) {
        const a = -Math.PI * (0.1 + 0.8 * hash2(j, Math.floor(game.time * 3), 83)), r = 2 + k * 14;
        R(cx + Math.cos(a) * r - 0.5, cy - 1 + Math.sin(a) * r * 0.7 - 0.5, 1, 1, j % 2 ? '#ffd166' : '#fff4c2');
      }
    }
    ctx.globalAlpha = 1;
    for (let j = 0; j < 8; j++) {                                // a ring of dust rolling out along the ground
      const side = j % 2 ? 1 : -1, r = 3 + k * (10 + (j >> 1) * 2.5), s = 2 + k * 4;
      ctx.fillStyle = `rgba(150,128,100,${0.6 * (1 - k)})`;
      ctx.fillRect(cx + side * r - s / 2, cy + 1 - k * 3 - (j >> 1) * 0.8 - s / 2, s, s);
    }
    for (let j = 0; j < 3; j++) {                                // chunks hopping out onto the pile
      const tx = b.type === 'rig' ? 25.5 : j % 2 ? 29.5 : 2, ty = b.type === 'rig' ? 20.5 : A.base + 6;
      const sx2 = cx + (tx - cx) * k, sy2 = cy - 1 + (ty - cy + 1) * k - Math.sin(k * Math.PI) * (6 + j * 2);
      R(sx2 - 0.75 + j * 0.6, sy2 - 0.75, 1.5, 1.5, j === 1 ? chipL : chipD);
    }
  }
  ctx.restore();
  // exhaust: sooty diesel puffs, thicker with load, and a fat cough right after each blow
  if (e <= 0) return;
  const ox = sx - size / 2 + (kx + 1) * p, oy = sy - size / 2 + (ky - 1) * p, u = Math.max(1.5, p * 1.6), n = 4 + Math.round(e * 4);
  for (let k = 0; k < n; k++) {
    const f = (game.time * 0.5 + v * 3 + k / n) % 1, s = u * (1 + f * 3.4);
    const r = Math.round(30 + f * 85), g = Math.round(28 + f * 78), bl = Math.round(26 + f * 70);
    const a = (0.65 + 0.3 * e) * Math.pow(1 - f, 0.6) * Math.min(1, f * 8);
    const px2 = ox + Math.sin(f * 6 + v * 9 + k) * u + f * f * size * 0.5, py2 = oy - f * size * 0.9;
    ctx.fillStyle = `rgba(${r},${g},${bl},${a})`; ctx.fillRect(px2 - s / 2, py2 - s / 2, s, s);
    ctx.fillStyle = `rgba(${r},${g},${bl},${a * 0.65})`; ctx.fillRect(px2 - s * 0.9, py2 - s * 0.1, s * 0.55, s * 0.55);
  }
  if (after >= 0 && after < 0.7) {                               // the cough
    const k = after / 0.7, s = u * (2.2 + k * 4);
    ctx.fillStyle = `rgba(24,22,20,${0.75 * (1 - k)})`;
    ctx.fillRect(ox - s / 2 + k * u * 2, oy - k * size * 0.3 - s / 2, s, s);
    ctx.fillRect(ox - s * 0.9 + k * u * 2, oy - k * size * 0.3 - s * 0.1, s * 0.6, s * 0.6);
  }
}
// Zoomed out, a settlement is drawn as what it is: a cluster of little coloured blocks, one per house, in the same
// spots as its houses up close. Red roofs for houses, blue for apartments, pale grey for city blocks, and a bright
// block at the centre. A hamlet is a few specks; a city is a patch you can't miss. No icons to cover the map.
// roof and wall colour for each look, as its sprite
const PIXEL = {
  house: ['#d9694a', '#e8d3a8'], houseB: ['#6f97c4', '#a0683e'], houseC: ['#a8744e', '#d9c7a0'], houseD: ['#e0a93a', '#e8d3a8'],
  house2: ['#6f97c4', '#f0e2c0'], house2B: ['#a8744e', '#f0d9a8'], house2C: ['#d9694a', '#cfe3ff'],
  house4: ['#4a9a9c', '#33737b'], house4B: ['#6a78ad', '#39426b'],
  house3: ['#a3b4c6', '#5f6b7d'], house3B: ['#c2d0de', '#3f4857'], house3C: ['#679a5e', '#a0543c'],
  moonHouse: ['#d8d4cb', '#86817a'], moonHouseB: ['#d8d4cb', '#86817a'], moonHouseC: ['#d8d4cb', '#86817a'],
  moonHouse2: ['#d8d4cb', '#9a958b'], moonHouse2B: ['#d8d4cb', '#86817a'], moonHouse3: ['#7fb0cb', '#44708c'], moonHouse3B: ['#7fb0cb', '#44708c'],
};
// The other worlds' are the Moon's in their own dust (`dusty` in world-sheets.js; its glass ones are the same everywhere)
for (const w in WORLDS) {
  const { dusty } = WORLDS[w].look, n = k => `${w}House${k}`, all = { house: [n(''), n('B'), n('C')], house2: [n('2'), n('2B')] };
  if (!dusty) continue;
  for (const type in all) for (const k of all[type]) { SHAPES[k] = SHAPES[type]; PIXEL[k] = [dusty.house[0], dusty.house[k === n('2') ? 2 : 1]]; }
  SHAPES[`${w}RuinHouse`] = SHAPES.ruin;
  HOUSE_SETS[w] = { ...all, house3: HOUSE_SETS.moon.house3 };
  RUIN_HOUSES[w] = { house: `${w}RuinHouse`, house2: `${w}RuinHouse`, house3: `${w}RuinHouse` };
  SVG[`${w}Nuke`] = SVG.nuke.replace('#4f5a44', dusty.plate[0]).replace('#1d2318', dusty.plate[1]);
}
const RUIN_PX = ['#4a433d', '#7a7068'];            // a wrecked house far out: dark rubble over a grey wall stub
