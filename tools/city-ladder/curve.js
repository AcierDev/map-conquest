// Checks Earth's 16 city levels as they stand in prototype/config.js: one smooth curve, each upgrade a better deal than the
// one before and than a second city, and nothing that can't be saved up for. `node tools/city-ladder/curve.js`
// (ladder.js, sprawl.js and build-page.js are the sums and the page of the first version, v507.)
const src = require('fs').readFileSync(require('path').join(__dirname, '../../prototype/config.js'), 'utf8'), at = src.indexOf('levels: [') + 8;
const L = eval(src.slice(at, src.indexOf('// the other worlds', at)).replace(/,\s*$/, '')), sum = c => Object.values(c).reduce((a, b) => a + b, 0);
const PLANTS = { 'no power': 0, charcoal: 1300 / 300, nuclear: 2100 / 2400, solar: 15 / 1.5 };   // goods to build a MW
let ok = L.length === 16, cum = 200, last = Infinity;
const no = t => { ok = false; console.log('  FAILS: ' + t); };
console.log('level          people  no power   share    MW  people a MW   goods (wood/stone/iron)    x people  x goods  goods a home  cheaper than a second city: ' + Object.keys(PLANTS).join(' / '));
L.forEach((b, k) => {
  const a = L[k - 1], p = v => String(v).padStart(7);
  if (!a) return console.log(b.name.padEnd(13), p(b.housing), p(b.base), '   100%', p(0), p('').padEnd(11), p(200), '(100/100/0)');
  const cost = sum(b.cost.base), prev = k > 1 ? sum(a.cost.base) : 0, gain = b.housing - a.housing, per = cost / gain, mw = a.mw || 0;
  const better = Object.values(PLANTS).map(g => 1 - (cost + (b.mw - mw) * g) / gain / ((cum + mw * g) / a.housing));
  console.log(b.name.padEnd(13), p(b.housing), p(b.base), p(Math.round(b.base / b.housing * 100) + '%'), p(b.mw), p(((b.housing - b.base) / b.mw).toFixed(1)).padEnd(11), p(cost), `(${Object.values(b.cost.base).join('/')})`.padEnd(18), p((b.housing / a.housing).toFixed(2)), p(prev ? (cost / prev).toFixed(2) : ''), p(per.toFixed(2)), '       ', better.map(x => Math.round(x * 100) + '%').join(' / '));
  if (Math.abs(b.housing / a.housing - 1.664) > 0.03) no(`${b.name}: a jump in people`);
  if (prev && Math.abs(cost / prev - 1.476) > 0.06) no(`${b.name}: a jump in price`);
  if (per >= last) no(`${b.name}: a home costs more than on the step before`);
  if (better.some((x, n) => x < (n === 3 ? 0.05 : 0.175)))   // (all on solar panels: dear power, still the better deal)
     no(`${b.name}: hardly better than a second city`);
  if (b.base <= a.base || b.base / b.housing > a.base / a.housing) no(`${b.name}: homes without power`);
  const eff = (b.housing - b.base) / b.mw, before = mw ? (a.housing - a.base) / mw : 0;
  if (before && (eff / before < 1.055 || eff / before > 1.12)) no(`${b.name}: a jump in people a MW (${(eff / before).toFixed(3)})`);
  for (const r in b.cost.base) if (b.cost.base[r] > 0.65 * ({ wood: 100, stone: 100, iron: 1300 }[r] + { wood: 300, stone: 300, iron: 100 }[r] * a.store)) no(`${b.name}: too much ${r} to save up in one ${a.name}`);
  last = per; cum += cost;
});
console.log('all of it, from nothing:', cum, 'goods');
console.log(ok ? 'all checks pass' : 'SOME CHECKS FAIL'); process.exitCode = ok ? 0 : 1;
