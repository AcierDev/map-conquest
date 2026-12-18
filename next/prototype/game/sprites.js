'use strict';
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
  settle1: SETTLE_ART[0], settle2: SETTLE_ART[1], settle3: SETTLE_ART[2], settle4: SETTLE_ART[3], settlement: SETTLE_ART[1],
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
  // the same three defences split in two: a fixed base, and a top drawn pointing right that turns to aim (see DEFENCE_TOPS)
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

SHAPES.portHouse = SHAPES.port;                   // the harbour house a port is drawn with on the map (see drawPort)
SHAPES.stationHouse = SHAPES.station;             // the station hall drawn beside its track on the map (see drawRailStation)
SHAPES.padDeck = SHAPES.pad;                      // the pad without its rocket (see drawRockets)
// Moon colonies have their own looks: habitats under heaps of moon dust (tools/moon_town_sprites.py). Until the PNGs
// load they fall back to the home ones.
for (const n of [1, 2, 3, 4]) SHAPES['moonSettle' + n] = SHAPES['settle' + n];
Object.assign(SHAPES, { moonHouse: SHAPES.house, moonHouseB: SHAPES.house, moonHouseC: SHAPES.house, moonHouse2: SHAPES.house2,
  moonHouse2B: SHAPES.house2, moonHouse3: SHAPES.house3, moonHouse3B: SHAPES.house3, moonRig: SHAPES.rig });
// On the Moon the station is a crawler hangar, and the build bar and menu show Moon pictures (tools/moon_town_sprites.py):
// moon<Type> for each building that can go up there. Until their PNGs load, the home pictures stand in.
const MOON_CARD = { settlement: 'moonSettlement', station: 'moonStation', truck: 'moonTruck', rig: 'moonRig', solar: 'moonSolar',
  nuclear: 'moonNuclear', fusion: 'moonFusion', mortar: 'moonMortar', turret: 'moonTurret', airdef: 'moonAirdef', silo: 'moonSilo',
  nuke: 'moonNuke', drill: 'moonDrill' };
for (const [t, m] of Object.entries(MOON_CARD)) if (!SHAPES[m]) SHAPES[m] = SHAPES[t];
SHAPES.moonStationHouse = SHAPES.station;
// the nuclear silo's Moon card: its plate in grey regolith instead of olive (drawn, no PNG)
SVG.moonNuke = SVG.nuke.replace('#4f5a44', '#8a857c').replace('#1d2318', '#3f3c38');
// and what can't go up there at all: the cards stay, dimmed, saying why
const NOT_ON_MOON = { cabin: 'No trees', camp: 'Build a mining rig', burner: 'No air, no wood', port: 'No sea', boat: 'No sea', bridge: 'No sea' };
const MOON_SKIN = { rig: 'moonRig' };
const skinOf = (type, i) => onMoon(i) && RAS[MOON_SKIN[type]] ? MOON_SKIN[type] : type;
// a settlement's centre at level l (0-based): a village to a capital, home or Moon look
const settleSprite = (b, l) => (onMoon(b.i) && RAS.moonSettle1 ? 'moonSettle' : 'settle') + (Math.min(l, 3) + 1);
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
function loadPixelSprites() {
  const stamp = Date.now();   // skip the browser cache, so a re-saved PNG shows on the next reload
  fetch('sprites/sprites.json?t=' + stamp)
    .then(r => r.ok ? r.json() : []).catch(() => [])
    .then(names => Promise.all(names.map(name => new Promise(done => {
      if (!SHAPES[name]) { console.warn(`sprites.json: "${name}" is not a sprite name`); return done(); }
      const img = new Image();
      img.onload = () => { applyPixelSprite(name, img); done(); };
      img.onerror = () => { console.warn(`sprites/${name}.png did not load; keeping the drawn ${name}`); done(); };
      img.src = `sprites/${name}.png?t=${stamp}`;
    }))))
    .then(() => {
      if (!PIXEL_ART.size) return;
      iconFill();
      try { renderBuildBar(); if (menuOpen) renderBuildMenu(); } catch (e) { /* the HUD isn't built yet; it will use the PNGs when it is */ }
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
const AIMED_BY = { silo: 'missile', nuke: 'nuke' };   // the buildings you aim yourself, and what they fire
const DEP_SPRITE = { forest: 'tree', stone: 'rock', iron: 'ore' };
const DEP_RES = { forest: 'wood', stone: 'stone', iron: 'iron', uranium: 'uranium', helium: 'helium' };
const DEP_TYPES = ['forest', 'stone', 'iron', 'uranium', 'helium'];
const DEP_COLOR = { forest: '#3f7a35', stone: '#a7adb3', iron: '#a8654a', uranium: '#7dff5a', helium: '#d6dcea' };
const BLD_CODE = { settlement: 1, station: 3, port: 4, burner: 6, rig: 7, solar: 8, cabin: 9, camp: 10, silo: 11, mortar: 12, airdef: 13, turret: 14, drill: 15, pad: 16, nuclear: 17, nuke: 18, extractor: 19, fusion: 20, dock: 21 };
const BLD_COLOR = { settlement: '#de6d4c', station: '#8f979f', port: '#a67c52',
  burner: '#8a5a44', rig: '#e0a93a', solar: '#1d3e78', cabin: '#a0683e', camp: '#c9a66b', silo: '#6c7480', mortar: '#8f7a52', airdef: '#4f7f8c', turret: '#6f7a4a', drill: '#7fb8d8', pad: '#c9ced3', nuclear: '#cfd6dc', nuke: '#4a5a3a', extractor: '#d6dcea', fusion: '#ffb347', dock: '#ff8a2a' };
const buildingAt = i => (building[i] ? game.buildings.find(b => b.i === i) : null);
// the steps from `have` (or clear land) up to `type`, or null if `have` isn't below `type` on its ladder
const MOON_RIG_ON = ['stone', 'iron', 'uranium'];   // what a rig built straight on Moon rock can stand on
// what a new rig can stand on, here and on the Moon: rock (stone, iron, uranium). Rigs don't fell trees.
const rigOn = () => MOON_RIG_ON;
function ladderSteps(type, have) {
  const steps = [];
  for (let t = type; t;) {
    if (t === have) return steps;
    steps.unshift(t);
    const f = CFG.buildings[t].from;
    if (Array.isArray(f)) return f.includes(have) ? steps : null;   // a branching ladder: only as an upgrade
    t = f;
  }
  return have ? null : steps;
}
const RES_ICON = { wood: 'log', stone: 'rock', iron: 'ore', fuel: 'fuel', uranium: 'uranium', helium: 'helium' };

