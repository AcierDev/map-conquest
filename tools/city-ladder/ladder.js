// The proposed 16-level Earth city ladder and its sums. Used by city-ladder.html (build-page.js puts it in the page)
// and by node: `node tools/city-ladder/ladder.js` prints the checks. NOT in the game yet.
const LADDER = (() => {
  // homes without power, homes with full power, price (wood, stone, iron), hit points, protected zone, storage, missiles it takes, people a MW serves (12.5 today for every city)
  const rows = [
    ['Village',      120,    120, [100, 100, 0],      60,  5, 1,  1, 12.5],
    ['Township',     170,    190, [40, 40, 0],        80,  5, 1.5, 1, 12.5],
    ['Town',         240,    290, [50, 50, 0],       100,  6, 2,  2, 12.5],
    ['Borough',      340,    540, [70, 70, 0],       130,  7, 3,  2, 12.5],
    ['City',         480,    960, [70, 90, 20],      160,  8, 4,  3, 12.5],
    ['Grand City',   680,   1500, [85, 115, 40],     200,  9, 6,  3, 13],
    ['Metropolis',   960,   2400, [110, 140, 70],    240, 10, 8,  4, 13.5],
    ['Supercity',    1360,  3700, [150, 180, 100],   290, 11, 11, 4, 14],
    ['Megacity',     1920,  5760, [195, 230, 135],   340, 12, 16, 5, 15],
    ['Hypercity',    2750,  8800, [270, 320, 190],   390, 13, 20, 5, 16],
    ['Ultracity',    4000, 13400, [380, 440, 270],   440, 13, 26, 6, 17],
    ['Megalopolis',  5900, 20700, [540, 625, 385],   480, 14, 32, 6, 18],
    ['Titanopolis',  9000, 31500, [830, 950, 590],   600, 15, 40, 7, 19.5],
    ['Gigalopolis', 14000, 49000, [1250, 1430, 890], 700, 16, 50, 8, 21],
    ['Teralopolis', 22500, 79000, [1990, 2270, 1420], 850, 17, 64, 9, 23],
    ['Ecumenopolis', 37500, 131000, [3280, 3750, 2340], 1000, 18, 80, 10, 25],
  ].map(([name, base, full, cost, hp, zone, store, hits, perMW], k) => ({ lvl: k + 1, name, base, full, cost, price: cost[0] + cost[1] + cost[2], hp, zone, store, hits, perMW, mw: Math.round((full - base) / perMW) }));
  const today = [['Village', 120, 120, [100, 100, 0], 1], ['Town', 240, 288, [100, 100, 0], 2], ['City', 480, 960, [0, 300, 80], 4], ['Metropolis', 960, 2400, [0, 450, 150], 8],
    ['Megacity', 1920, 5760, [0, 850, 350], 16], ['Megalopolis', 3840, 13440, [0, 1700, 700], 32]]
    .map(([name, base, full, cost, store], k) => ({ lvl: k + 1, name, base, full, cost, store, price: cost[0] + cost[1] + cost[2], mw: (full - base) / 12.5 }));
  // power plants: what a MW costs to build, in goods (items.js)
  const plants = [['wood burner', 100, 8], ['charcoal plant', 1300, 300], ['nuclear plant', 2100, 2400]].map(([name, cost, mw]) => ({ name, cost, mw, perMW: cost / mw }));
  // each level against a second city built from nothing up to the level below it (`per`: goods a MW costs, 0 leaves power out)
  const compare = (L, per = 0) => {
    let cum = L[0].price;
    return L.slice(1).map((b, i) => {
      const a = L[i], next = b.price + (b.mw - a.mw) * per, second = cum + a.mw * per;
      const gain = per ? b.full - a.full : b.base - a.base, homes = per ? a.full : a.base;
      cum += b.price;
      return { from: a.name, name: b.name, price: b.price, gain, perHome: next / gain, second: cum - b.price, secondHomes: homes, secondPer: second / homes, biggest: Math.max(...L.slice(0, i + 1).map(x => x.price)) };
    });
  };
  const total = (L, n = L.length) => L.slice(0, n).reduce((s, x) => s + x.price, 0);
  // homes after spending G goods: one city as far as it goes and then the next, or every city only up to level `stop`
  const homesFor = (L, G, stop = L.length) => { let h = 0; for (;;) { let q = 0; while (q < stop && G >= L[q].price) { G -= L[q].price; q++; } if (q) h += L[q - 1].base; if (q < stop) return h; } };
  // the best order to buy up to three cities in, counting the time spent saving up: the most homes, on average, by the time `G` goods are spent
  const bestOrder = (L, G) => {
    const N = L.length, C = [0], H = [0]; L.forEach((x, k) => { C.push(C[k] + x.price); H.push(x.base); });
    const V = new Map([['0,0,0', [0, null]]]); let best = [-1, ''];
    for (let a = 0; a <= N; a++) for (let b = 0; b <= a; b++) for (let c = 0; c <= b; c++) {
      const spent = C[a] + C[b] + C[c]; if (spent > G) continue;
      let v = a + b + c ? [-1, null] : [0, null];
      for (const [p, q, r] of [[a - 1, b, c], [a, b - 1, c], [a, b, c - 1]]) {
        if (r < 0 || q < r || p < q) continue;
        const w = V.get([p, q, r].join()), val = w[0] + (H[p] + H[q] + H[r]) * (spent - C[p] - C[q] - C[r]);
        if (val > v[0]) v = [val, [p, q, r].join()];
      }
      V.set([a, b, c].join(), v);
      const end = v[0] + (H[a] + H[b] + H[c]) * (G - spent);
      if (end > best[0]) best = [end, [a, b, c].join()];
    }
    const path = []; for (let s = best[1]; s; s = V.get(s)[1]) path.unshift(s);
    return { avg: best[0] / G, path };
  };
  return { rows, today, plants, compare, total, homesFor, bestOrder };
})();
if (typeof module !== 'undefined') module.exports = LADDER;
if (typeof require !== 'undefined' && require.main === module) {
  const { rows, today, plants, compare, total, homesFor, bestOrder } = LADDER, f = x => x.toFixed(2);
  let ok = true; const no = t => { ok = false; console.log('  FAILS', t); };
  for (const [n, L] of [['today', today], ['proposed', rows]]) {
    console.log('\n' + n, 'total', total(L));
    for (const c of compare(L)) console.log(' ', c.name.padEnd(13), String(c.price).padStart(5), '+' + c.gain, f(c.perHome), '| second', c.second, f(c.secondPer), '| next/biggest step', f(c.price / c.biggest));
    for (const p of plants) console.log('  with power from a', p.name, compare(L, p.perMW).map(c => f(c.perHome) + '/' + f(c.secondPer)).join(' '));
    for (const G of [2000, 5000, 10000, 20000, 40000, 80000]) { const b = bestOrder(L, G); console.log('  best order for', G, 'goods:', b.path.slice(-1)[0], 'second city starts at', b.path.find(s => s.split(',')[1] === '1') || 'never', '| homes: one city', homesFor(L, G), 'many Megacities', homesFor(L, G, n === 'today' ? 5 : 9)); }
  }
  let last = 1.6667, each = [1, 1, 1];
  for (let k = 1; k < 16; k++) {
    const a = rows[k - 1], b = rows[k], per = b.price / (b.base - a.base);
    if (per >= last) no(`${b.name}: goods a home rise ${f(last)} -> ${f(per)}`); last = per;
    b.cost.forEach((x, r) => { const q = x / (b.base - a.base); if (r < 2 && q > each[r]) no(`${b.name}: ${['wood', 'stone', 'iron'][r]} a home ${f(each[r])} -> ${f(q)}`); each[r] = q; });
    const st = r => [100, 100, 1300][r] + [300, 300, 100][r] * a.store;
    b.cost.forEach((x, r) => { if (x > st(r) * 0.6) no(`${b.name}: needs ${x} of a store of ${st(r)}`); });
    if (b.base / a.base < rows[Math.max(1, k - 1)].base / rows[Math.max(0, k - 2)].base - 0.03) no(`${b.name}: step smaller than the last`);
    console.log(b.name.padEnd(13), 'x' + f(b.base / a.base), 'power x' + f(b.full / b.base), 'MW', b.mw, 'price/store', b.cost.map((x, r) => Math.round(x / st(r) * 100) + '%').join(' '), 'goods/home', b.cost.map(x => (x / (b.base - a.base)).toFixed(3)).join(' '));
  }
  console.log(ok ? 'all checks pass' : 'SOME CHECKS FAIL');
}
