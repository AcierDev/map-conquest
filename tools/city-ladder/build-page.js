// Puts city-ladder.html together: the page, the numbers, the houses and every picture in one file.
//   node tools/city-ladder/build-page.js
const fs = require('fs'), path = require('path'), D = __dirname, R = path.join(D, '..', '..');
const S = require('./sprawl.js'), names = new Set([...S.LOOKS.map(l => l.pic), ...Object.values(S.SETS).flat(), 'treeA', 'treeB', 'treeC']), pics = {};
for (const n of names) { const f = [path.join(D, 'sprites', n + '.png'), path.join(R, 'prototype', 'sprites', n + '.png')].find(f => fs.existsSync(f)); pics[n] = 'data:image/png;base64,' + fs.readFileSync(f).toString('base64'); }
const read = f => fs.readFileSync(path.join(D, f), 'utf8');
const put = { LADDER: read('ladder.js'), SPRAWL: read('sprawl.js'), INCOME: 'const INCOME = ' + read('income.json').trim() + ';', PICS: 'const PICS = ' + JSON.stringify(pics) + ';', PAGE: read('page.js') };
const out = read('page.html').replace(/\/\*(LADDER|SPRAWL|INCOME|PICS|PAGE)\*\//g, (_, k) => put[k]);
fs.writeFileSync(path.join(R, 'city-ladder.html'), out);
console.log('city-ladder.html', Math.round(out.length / 1024) + ' KB');
