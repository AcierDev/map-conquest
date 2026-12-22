// Checks the power rule in the real game, without pictures: `node --experimental-vm-modules --no-warnings tools/city-ladder/power-check.js`
// Every upgrade is refused without the power, whatever is tried, the first one needs just a burner (on the Moon three panels); and a city that loses its power empties slowly.
const { World } = require('../check/world.js');
(async () => {
  const w = new World({ url: '?seed=5&ai=0&nolobby', seed: 5, allow: /:hover|getClientRects/ }); await w.start(); w.run('for (let k = 0; k < 20; k++) simTick(0.05)');
  const run = s => w.run(`for (let k = 0; k < ${s * 20}; k++) simTick(0.05)`); let bad = 0;
  const is = (what, ok, more = '') => { if (!ok) bad++; console.log(ok ? 'ok   ' : 'WRONG', what, more); };
  const say = f => JSON.parse(w.run(`JSON.stringify((() => { ${f} })())`));
  // the opening: a Village, no power; one wood burner carries it to a Town
  w.run('var V = game.buildings.find(b => b.type === "settlement" && owner[b.i] === ME + 1), HC = countryAt(V.i), near = type => { for (let r = 1; r < 9; r++) for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) { const i = V.i + y * W + x; if (owner[i] === ME + 1 && !canBuild(i, type)) return i; } return -1; }, lvOf = b => cityLevel(b);');
  is('a new game has goods for a cabin, a camp, a burner and the first upgrade', say('return HC.res.wood >= 150 && HC.res.stone >= 150 && isUnlocked("burner")'));
  w.run('act({ t: "upgrade", i: V.i })'); is('no power: a Village stays a Village', say('return lvOf(V) === 1'), say('return powerLack(upgradeStep(1, V.i).power)'));
  w.run('act({ t: "build", i: near("burner"), type: "burner" })'); run(1);
  w.run('HC.res.wood = HC.res.stone = 200; act({ t: "upgrade", i: V.i }); act({ t: "upgrade", i: V.i }); act({ t: "upgrade", i: V.i })');
  is('one burner: a Town, and not yet a Borough', say('return lvOf(V) === 3'), say('return powerLack(upgradeStep(3, V.i).power)'));
  // flat land of one country, two Grand Cities 20 tiles apart, a Megacity, goods for anything
  w.run(`var C = myCountries(ME)[0], T = []; { let best = null;
    for (let y = 60; y < 940; y += 6) for (let x = 60; x < 760; x += 6) { let n = 0; for (let d = -30; d <= 60; d += 5) for (let e = -10; e <= 10; e += 5) if (inb(x + d, y + e) && isLand(idx(x + d, y + e)) && depositOf[idx(x + d, y + e)] < 0) n++; if (!best || n > best.n) best = { n, x, y }; }
    for (let dy = -14; dy <= 14; dy++) for (let dx = -34; dx <= 64; dx++) { const x = best.x + dx, y = best.y + dy; if (inb(x, y) && isLand(idx(x, y))) claim(idx(x, y), C.id); }
    for (const [k, up] of [[0, 6], [20, 6], [40, 9]]) { const i = idx(best.x + k, best.y); placeBuilding(i, 'settlement'); buildingAt(i).up = up; T.push(i); }
    var free = (n => () => { for (;;) { n++; const i = idx(best.x - 30 + n % 90, best.y + 11 + (n / 90 | 0)); if (owner[i] === ME + 1 && !building[i] && isLand(i)) return i; } })(-1);
    recomputeBuildings(); C.people = 3000; }
    var fill = () => { C.res.wood = C.res.stone = C.res.iron = 9000; }, lvl = k => cityLevel(buildingAt(T[k])), lack = k => { const s = upgradeStep(lvl(k), T[k]); return s.power && s.power.mw; };`);
  run(1); w.run('fill(); act({ t: "upgrade", i: T[0] })');
  is('no power: the order is refused, and no goods are taken', say('return lvl(0) === 6 && C.res.iron > 8900 && lack(0) > 0'), say('return powerLack(upgradeStep(6, T[0]).power)'));
  w.run('for (let k = 0; k < 1; k++) placeBuilding(free(), "charcoal"); recomputeBuildings(); fill(); C.res.wood = 9000'); run(1);
  is('300 MW does not even light the Megacity (320): both Grand Cities still wait', say('return lack(0) > 0 && lack(1) > 0'), say('return [lack(0), lack(1)]'));
  w.run('buildingAt(T[2]).harm = 0.8; recomputeBuildings()'); run(1);
  is('the Megacity in ruins to 20% frees no power for them', say('return lack(0) > 0'), say('return lack(0)'));
  w.run('buildingAt(T[2]).harm = 0; removeBuilding(T[2]); recomputeBuildings(); C.res.wood = 0; fill()'); run(1);
  w.run('act({ t: "upgrade", i: T[0] }); act({ t: "upgrade", i: T[1] })');
  is('with it gone, 300 MW is enough for both to become a Metropolis', say('return lvl(0) === 7 && lvl(1) === 7'));
  w.run('for (let k = 0; k < 4; k++) { fill(); act({ t: "upgrade", i: T[0] }); act({ t: "upgrade", i: T[1] }); }');
  is('orders one after the other: the power is given out once', say('return steadyPower(C).need <= steadyPower(C).can + 0.01'), say('return [lvl(0), lvl(1), steadyPower(C).need]'));
  w.run('C.res.wood = 0; C.prod.wood = 0');
  is('no wood: the plant counts for nothing', say('return steadyPower(C).can < 1 && lack(0) > 200'), say('return powerLack(upgradeStep(lvl(0), T[0]).power)'));
  // the button: how often it changes its mind while wood runs in and out
  w.run('fill()'); let flips = 0, was = null; for (let k = 0; k < 120; k++) { run(0.5); const now = say('return !!lack(0)'); if (was !== null && now !== was) flips++; was = now; }
  is('a minute of play: the button never flickers', flips <= 1, `${flips} changes`);
  // power lost: the people leave slowly
  w.run('for (const i of T) if (building[i]) { buildingAt(i).up = 16; } for (let k = 0; k < 7; k++) placeBuilding(free(), "nuclear"); recomputeBuildings(); C.res.uranium = 1e6; C.people = 500000'); run(20);
  w.run('C.res.uranium = 1e6'); run(5); const full = say('return buildingAt(T[0]).pop');
  w.run('for (const b of game.buildings.filter(b => b.type === "nuclear" || b.type === "charcoal")) removeBuilding(b.i); recomputeBuildings()'); const left = [];
  for (const s of [1, 29, 30, 60, 60, 120, 120]) { run(s); left.push(say('return Math.round(buildingAt(T[0]).pop)')); }
  is('lit and full, then dark: it keeps its level, and empties over minutes', full > 240000 && left[0] > 0.95 * full && left[2] < 0.75 * full && left[6] < 68000 && say('return lvl(0) === 16'), `${Math.round(full)} → after 1 s, 30 s, 1, 2, 3, 5, 7 min: ${left.join(', ')}`);
  is('its cities hold everyone the country has', say('return Math.abs(C.people - game.buildings.filter(b => b.type === "settlement" && countryAt(b.i) === C).reduce((a, b) => a + b.pop, 0)) < 1'));
  // the Moon: a fresh colony, solar panels only
  w.run('__game.moonColony(); var M = game.countries.filter(c => c.alive && c.player === ME && countryWorld(c) !== HOME).pop(), MV = game.buildings.find(b => b.type === "settlement" && countryAt(b.i) === M); M.res.stone = M.res.iron = 400;'); run(1);
  w.run('act({ t: "upgrade", i: MV.i })'); is('on the Moon too: no power, no upgrade', say('return lvOf(MV) === 1'), say('return powerLack(upgradeStep(1, MV.i).power)'));
  let panels = 0; while (panels < 9 && say('return !!upgradeStep(1, MV.i).power')) { w.run('V = MV; { const i = near("solar"); placeBuilding(i, "solar"); recomputeBuildings(); }'); panels++; run(0.2); }
  w.run('act({ t: "upgrade", i: MV.i })'); is('a few solar panels carry its first upgrade, and they unlock before any rocket flies', panels === 3 && say('return lvOf(MV) === 2 && CFG.buildings.solar.unlock <= CFG.buildings.pad.unlock'), panels + ' panels');
  if (w.problems.length) { bad++; console.log('WRONG problems:', [...new Set(w.problems)].slice(0, 4)); }
  console.log(bad ? bad + ' WRONG' : 'all as it should be'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(String(e.stack).slice(0, 900)); process.exit(1); });
