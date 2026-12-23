'use strict';
// node tools/check/districts.js — exercise the economy, local effects and refits in a real seeded world.
const { World } = require('./world.js');
async function checkDistricts() {
  const w = await new World({ url: '?seed=17&ai=3' }).start();
  w.call(() => {
    const check = (ok, why) => { if (!ok) throw new Error(why); };
    const near = (a, b) => Math.abs(a - b) < 1e-6;
    const C = activeCountry(), town = allCities().find(b => countryAt(b.i) === C);
    const choose = (choice, pid = ME) => applyCommand(pid, { t: 'district', i: town.i, choice });
    town.up = 1;
    C.res.wood = C.res.iron = C.res.stone = 1000;
    choose('industry');
    check(!town.district, 'Village fitted a district');
    town.up = 3;
    choose('industry', ME + 1); choose('__proto__'); choose(['industry']);
    check(!town.district, 'Invalid command accepted');
    C.res.wood = 0;
    choose('trade');
    check(!town.district && C.res.stone === 1000, 'Underfunded district partly built');
    C.res.wood = 1000;
    recomputeBuildings();
    const site = game.buildings.find(b => b.type === 'cabin' && countryAt(b.i) === C && districtNear(town, b));
    check(site && site.work.forest, 'No working cabin near this town');
    const base = C.pw.colDep.forest, store = C.pw.cityStore;
    const boosted = game.buildings.filter(b => b.type === 'cabin' && countryAt(b.i) === C && districtNear(town, b))
      .reduce((n, b) => n + b.work.forest * industryYield(b), 0);
    choose('industry'); choose('industry');
    check(town.district === 'industry' && keptState(town).district === 'industry', 'District missing from saved state');
    check(C.res.wood === 910 && C.res.iron === 970 && C.res.stone === 935, 'Duplicate charged');
    check(site.districtBoost && near(C.pw.colDep.forest, base + boosted * 0.3), 'Production missing from totals');
    recomputeBuildings();
    check(near(C.pw.colDep.forest, base + boosted * 0.3), 'Recount changed production');
    town.hitAt = game.time;
    choose('trade');
    check(town.district === 'industry', 'Changed district under fire');
    game.time += CFG.underFire + 1;
    choose('trade');
    check(!site.districtBoost && near(C.pw.colDep.forest, base), 'Replaced district still boosts production');
    check(near(C.pw.cityStore, store + 1.5) && districtCargo(C, 100) === 135, 'Trade failed');
    choose('fortress');
    check(near(C.pw.cityStore, store) && districtCargo(C, 100) === 100 && C.res.wood === 730, 'Refit retained trade or missed cost');
    check(near(cityDefense(town), 1 + CFG.cityHp.defense + 0.4), 'No defense bonus');
    town.harm = 0.6;
    choose('trade');
    check(town.district === 'fortress' && near(cityDefense(town), 1 + (CFG.cityHp.defense + 0.4) * 0.4), 'Damage ignored');
    occupyCity(town);
    check(!town.district, 'Capture kept district');
    town.harm = 0; delete town.hitAt;
    botDistrict({ pid: ME }, C, [town], 0);
    check(town.district, 'Bot could not specialize');
  });
  w.check();
}
checkDistricts().catch(e => { console.error(e); process.exitCode = 1; });
