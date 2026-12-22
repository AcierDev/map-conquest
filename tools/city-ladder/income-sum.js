// Boils income.js's worlds down to what the page needs: goods made a second, every half minute.
//   node tools/city-ladder/income-sum.js world1.json world2.json ... > tools/city-ladder/income.json
const fs = require('fs'), W = process.argv.slice(2).map(f => JSON.parse(fs.readFileSync(f, 'utf8')));
const N = W[0].out.length, tot = c => c.wood + c.stone + c.iron, r1 = v => Math.round(v * 10) / 10;
const cum = W.map(w => { const t = {}; for (const f of w.out) for (const c of f.c) t[c.p] = (t[c.p] || 0) + tot(c); return Object.entries(t).sort((a, b) => b[1] - a[1]).map(([p]) => +p); });
const strong = cum.map(l => l[0]), mid = cum.map(l => l.slice(4, 8));   // each world's strongest, and its middle four
const avg = (k, pick) => { let s = { wood: 0, stone: 0, iron: 0 }, n = 0; W.forEach((w, i) => { for (const c of w.out[k].c) if (pick(i, c.p)) { n++; for (const r in s) s[r] += c[r]; } }); return n ? { wood: r1(s.wood / n), stone: r1(s.stone / n), iron: r1(s.iron / n) } : s; };
const cost = [0, 200, 400, 780, 1380, 2580, 4980], end = [];
W.forEach((w, i) => { for (const c of w.out[N - 1].c) { const made = 30 * w.out.reduce((a, f) => a + (f.c.filter(x => x.p === c.p).map(tot)[0] || 0), 0);
  end.push({ world: w.seed, made: Math.round(made), cities: [...c.lv].reduce((a, x) => a + cost[+x], 0), n: c.lv.length, top: [...c.lv].filter(x => x === '6').length, people: c.people }); } });
const series = pick => Array.from({ length: N }, (_, k) => avg(k, pick));
console.log(JSON.stringify({ step: 0.5, strong: series((i, p) => p === strong[i]), middle: series((i, p) => mid[i].includes(p)), end }));
