// Old saves and the 16 levels: loads each kept save from an older version (6 levels on Earth), then saves and loads again.
// Every city must keep its name, on every world, and must not be converted a second time.
//   node --experimental-vm-modules --no-warnings tools/city-ladder/convert-check.js
const fs = require('fs'), path = require('path'), zlib = require('zlib'), { World } = require('../check/world.js');
const KEY = 'map-factory-save-v1', DIR = path.join(__dirname, '..', 'check', 'saves'), OLD = ['', 'Village', 'Town', 'City', 'Metropolis', 'Megacity', 'Megalopolis'];
const names = w => w.call(() => game.buildings.filter(b => b.type === 'settlement' || b.type === 'ruin').map(b => [b.i, b.up || 1, cityName(b), worldAt(b.i)]));
const open = async text => { const w = new World({ url: '', seed: 1, storage: { [KEY]: text }, allow: /./ }); await w.start(); return w; };
(async () => {
  let bad = 0;
  for (const f of fs.readdirSync(DIR).filter(f => /\.json(\.gz)?$/.test(f))) {
    let text = fs.readFileSync(path.join(DIR, f)); text = (f.endsWith('.gz') ? zlib.gunzipSync(text) : text).toString('utf8');
    let sv = JSON.parse(text); if (sv[KEY]) { text = sv[KEY]; sv = JSON.parse(text); }
    const up = Object.fromEntries(sv.buildings.map(b => [b[0], (b[3] && b[3].up) || 1]));
    // give the Earth cities every old level in turn, so each is tried
    let k = 0; for (const b of sv.buildings) if (b[1] === 'settlement' && b[0] < 1e6) { b[3] = { ...(b[3] || {}), up: up[b[0]] = 1 + k++ % 6 }; }
    const a = await open(JSON.stringify(sv)), one = names(a);
    a.run('saveGame()'); const again = a.call(k => localStorage.getItem(k), KEY), b = await open(again), two = names(b);
    for (const [i, lv, name, world] of one) if (world === 'base' ? name !== OLD[up[i]] : lv !== up[i]) { bad++; console.log(f, 'tile', i, 'was', up[i], 'is now', lv, name); }
    if (JSON.stringify(one) !== JSON.stringify(two)) { bad++; console.log(f, 'changed on the second load'); }
    console.log(f, `${one.length} cities:`, [...new Set(one.map(c => `${c[3]} ${up[c[0]]} -> ${c[1]} ${c[2]}`))].join(', '), '| marked', JSON.parse(again).ladder);
  }
  console.log(bad ? `${bad} WRONG` : 'every city keeps its name, once and for all'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(String(e.stack).slice(0, 900)); process.exit(1); });
