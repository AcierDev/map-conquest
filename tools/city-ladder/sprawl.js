// How a city's houses spread as it grows, level by level (the game's own sprawlOf, with three changes, marked NEW).
const SPRAWL = (() => {
  const LOOKS = [   // each level's picture, how many tiles across, its houses and how far out they go
    ['settle1', 2.5, 14, 3.2], ['township', 2.6, 18, 3.7], ['settle2', 2.85, 22, 4.3], ['borough', 3.2, 28, 4.9], ['settle3', 3.2, 34, 5.6], ['grandCity', 4, 42, 6.2],
    ['cityMetro', 4.4, 50, 6.8], ['supercity', 5, 61, 7.5], ['cityMega', 5.6, 72, 8.2], ['hypercity', 6.2, 82, 8.8], ['ultracity', 6.8, 92, 9.3], ['cityMegalo', 7.2, 102, 9.8],
    ['titanopolis', 8, 114, 10.4], ['gigalopolis', 8.8, 126, 11], ['teralopolis', 9.7, 138, 11.6], ['ecumenopolis', 10.6, 150, 12.2],
  ].map(([pic, tiles, n, reach]) => ({ pic, tiles, n, reach }));
  function hash2(x, y, s) {
    let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 982451653);
    h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }
  const pick = (a, v) => a[Math.min(a.length - 1, Math.floor(v * a.length))];
  const SETS = { cottage: ['house', 'houseB', 'houseC', 'houseD'], town: ['house2', 'house2B', 'house2C'], block: ['house3', 'house3B', 'house3C'], tower: ['house4', 'house4B'] };
  // NEW: what stands d of the way out (0 middle, 1 edge). Blocks come in from City up and push the cottages outward as it
  // grows; glass towers come in from Megalopolis up
  function kind(lvl, d) {
    const tower = lvl >= 12 ? 0.3 + (lvl - 12) * 0.075 : 0, block = lvl >= 6 ? 0.36 + (lvl - 6) * 0.045 : 0, town = lvl >= 4 ? Math.min(0.94, 0.42 + (lvl - 4) * 0.05) : 0;
    return d < tower ? 'tower' : d < block ? 'block' : d < town ? 'town' : 'cottage';
  }
  // the houses of city c = { x, y, lvl, id } among `all` cities
  function houses(c, all = [c]) {
    const L = LOOKS[c.lvl - 1], out = [], used = new Set([c.x + ',' + c.y]), S = c.lvl >= 6 ? L.tiles : 0;
    const near = all.filter(o => o !== c && Math.hypot(o.x - c.x, o.y - c.y) < L.reach + LOOKS[o.lvl - 1].reach);
    for (let k = 0; k < 1100 && out.length < L.n; k++) {
      const a = hash2(c.id, k, 71) * Math.PI * 2, rad = 1.7 + hash2(c.id, k, 72) * (1.2 + Math.sqrt(k) * 0.55);
      if (rad > L.reach) continue;
      const x = Math.round(c.x + Math.cos(a) * rad), y = Math.round(c.y + Math.sin(a) * rad), key = x + ',' + y, d = Math.hypot(x - c.x, y - c.y);
      if (used.has(key)) continue;
      if (S && Math.abs(x - c.x) < S * 0.42 && y - c.y >= -S * 0.75 && y <= c.y) continue;         // hidden behind its own tall middle
      // NEW: a spot goes to the city it lies deeper inside, by each one's own reach, and every city always keeps the 3 tiles
      // round itself. (Today it is simply the nearest city's, so a giant would stop halfway to a village.)
      if (near.some(o => { const e = Math.hypot(x - o.x, y - o.y); return e < 3.2 || e / LOOKS[o.lvl - 1].reach < d / L.reach; })) continue;
      used.add(key);
      const v = hash2(x, y, 73);
      let what = kind(c.lvl, d / L.reach + (v - 0.5) * 0.12);
      if (what === 'tower' && hash2(x, y, 78) < 0.5) what = 'block';                               // glass towers stand here and there, not in a wall
      if (S && y > c.y && y - c.y < 3 && Math.abs(x - c.x) < S * 0.45 && what !== 'cottage') what = 'town';   // low houses at its foot, so its front shows
      out.push({ x, y, d: d / L.reach, v, kind: what });
    }
    for (const h of out) h.pic = pick(SETS[h.kind], h.v);
    return out;
  }
  // zoomed far out a house is one square of the map: concrete in the middle, brick at the edge, as today.
  // NEW: from Megalopolis up the middle is dark glass with lit windows, so a giant shows from far away
  const far = (lvl, h) => {
    const d = h.d + (h.v - 0.5) * 0.25;
    if (lvl >= 12 && d < 0.3 + (lvl - 12) * 0.075) return h.v * 7 % 1 < 0.22 + (lvl - 12) * 0.05 ? '#ffd866' : '#2f3a66';
    return ['#4a5260', '#6b7180', '#9a7c68', '#c4977a'][Math.max(0, Math.min(3, Math.floor(d * 4)))];
  };
  // NEW: far out, the ground its tall middle covers is built up too (today it stays a gap, which on a giant looks like a hole)
  const under = c => { const S = LOOKS[c.lvl - 1].tiles, out = []; if (c.lvl < 6) return out; for (let y = -Math.floor(S * 0.6); y <= 0; y++) for (let x = -Math.floor(S * 0.4); x <= S * 0.4; x++) out.push({ x: c.x + x, y: c.y + y, d: Math.abs(x) / S * 0.6, v: hash2(x + c.x, y + c.y, 73) }); return out; };
  return { LOOKS, SETS, houses, under, far, hash2, lift: L => L.tiles >= 4 ? L.tiles * 0.41 - 1 : 0 };
})();
if (typeof module !== 'undefined') module.exports = SPRAWL;
