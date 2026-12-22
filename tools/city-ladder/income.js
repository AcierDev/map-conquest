// What countries earn in today's game, unchanged: a world of 12 expert AI players run offline, no pictures.
//   node --experimental-vm-modules --no-warnings tools/city-ladder/income.js <seed> <minutes>
// One line of JSON: every half minute, each player's biggest country: goods made a second, people, stores, city levels.
const { World } = require('../check/world.js');
const seed = +process.argv[2], mins = +process.argv[3];
(async () => {
  const w = new World({ url: `?seed=${seed}&ai=12&aiskill=5`, seed, allow: /./ }); await w.start();
  const out = [];
  for (let m = 0.5; m <= mins; m += 0.5) {
    w.run('for (let k = 0; k < 600; k++) simTick(0.05)');
    out.push({ m, c: w.call(() => {
      const big = {};
      for (const c of game.countries) if (c.alive && c.player >= BOT_FIRST) { const b = big[c.player]; if (!b || c.people > b.people) big[c.player] = c; }
      return Object.values(big).map(c => ({ p: c.player, wood: +(c.prod?.wood || 0).toFixed(1), stone: +(c.prod?.stone || 0).toFixed(1), iron: +(c.prod?.iron || 0).toFixed(1),
        people: Math.round(c.people), base: Math.round(c.capBase), cap: Math.round(c.cap), full: Math.round(c.capBase + c.pw.capReal),
        plants: [c.pw.burners, c.pw.charcoals, c.pw.solar, c.pw.nukes, c.pw.fusions],
        lv: game.buildings.filter(b => b.type === 'settlement' && countryAt(b.i) === c).map(b => b.up || 1).sort((a, b) => b - a).join('') }));
    }) });
  }
  console.log(JSON.stringify({ seed, out })); process.exit();
})().catch(e => { console.error(String(e.stack).slice(0, 800)); process.exit(1); });
