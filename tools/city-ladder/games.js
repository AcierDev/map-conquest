// Computer-only games, to compare how countries build their cities in two versions of the game: 12 computer players, no pictures.
//   CHECK_ROOT=<folder of the other version> node --experimental-vm-modules --no-warnings tools/city-ladder/games.js <seed> <minutes> [skill, 0: a mix]
// One line of JSON: every 5 minutes each player's cities by level and people; and when each player first had each level.
const { World } = require('../check/world.js');
const seed = +process.argv[2], mins = +process.argv[3], skill = +(process.argv[4] || 5);
(async () => {
  const problems = [], w = new World({ url: `?seed=${seed}&ai=12&aiskill=${skill}`, seed, allow: /:hover/ }); await w.start();
  // `hold`: per player, minutes its best city waited for power, minutes it did with the goods in hand, the longest wait in one go,
  // the level it waited at longest, and whether it ever had uranium or a nuclear plant
  const out = [], first = {}, hold = {}, t0 = Date.now();
  for (let s = 10; s <= mins * 60; s += 10) {
    w.run('for (let k = 0; k < 200; k++) simTick(0.05)');
    const now = w.call(() => {
      const P = {};
      for (const c of game.countries) if (c.alive && c.player >= BOT_FIRST) { const p = P[c.player] || (P[c.player] = { p: c.player, skill: game.bots.find(b => b.pid === c.player)?.skill, people: 0, tiles: 0, wars: 0, lv: [], stock: [0, 0, 0], made: [0, 0, 0], lit: 0, big: 0 }); p.people += c.people; p.tiles += c.tiles; ['wood', 'stone', 'iron'].forEach((r, k) => { p.stock[k] += Math.round(c.res[r] || 0); p.made[k] += +((c.prod || {})[r] || 0).toFixed(1); }); p.lit = Math.max(p.lit, +poweredShare(c).toFixed(2)); }
      for (const b of game.buildings) { const p = b.type === 'settlement' && owner[b.i] && P[owner[b.i] - 1]; if (p) { p.lv.push(levelName(b.up || 1, b.i)); p.big = Math.max(p.big, Math.round(b.pop || 0)); } }
      for (const k in P) P[k].people = Math.round(P[k].people);
      return Object.values(P);
    });
    for (const q of w.call(() => {
      const L = [];
      for (const c of game.countries) if (c.alive && c.player >= BOT_FIRST && !game.countries.some(o => o.alive && o.player === c.player && o.people > c.people)) {   // (each player's biggest country)
        let b = null; for (const o of game.buildings) if (o.type === 'settlement' && countryAt(o.i) === c && cityLevel(o) < 16 && (!b || cityLevel(o) > cityLevel(b))) b = o;
        const st = b && upgradeStep(cityLevel(b), b.i);
        L.push([c.player, !!(st && st.power), !!(st && st.power && !missingFor(st.cost, c)), b ? cityName(b) : '', (c.prod || {}).uranium > 0, c.pw.nukes, c.pw.charcoals]);
      }
      return L;
    })) { const h = hold[q[0]] || (hold[q[0]] = { wait: 0, held: 0, run: 0, long: 0, at: '', u: 0, nuke: 0, char: 0 }); if (q[1]) { h.wait += 1 / 6; h.run += 1 / 6; if (h.run > h.long) { h.long = h.run; h.at = q[3]; } } else h.run = 0; if (q[2]) h.held += 1 / 6; if (q[4]) h.u = 1; h.nuke = Math.max(h.nuke, q[5]); h.char = Math.max(h.char, q[6]); }
    for (const p of now) for (const n of new Set(p.lv)) (first[n] || (first[n] = {}))[p.p] ??= +(s / 60).toFixed(1);
    if (s % 300 === 0) out.push({ m: s / 60, players: now, bombs: w.call(() => (game.nuked || []).length) });
    problems.push(...w.problems.splice(0));
  }
  console.log(JSON.stringify({ seed, mins, skill, took: Math.round((Date.now() - t0) / 1000), first, hold, out, problems: [...new Set(problems)].slice(0, 8) })); process.exit();
})().catch(e => { console.error(String(e.stack).slice(0, 800)); process.exit(1); });
