'use strict';
// node tools/check/industry.js
const { World } = require('./world.js');
async function checkIndustry() {
  const w = await new World({ url: '?seed=17&ai=0' }).start();
  w.call(() => {
    const check = (ok, why) => { if (!ok) throw new Error(why); };
    const close = (a, b) => Math.abs(a - b) < 1e-6;
    const c = activeCountry(), find = type => game.buildings.find(b => b.type === type && countryAt(b.i) === c);
    const cabin = find('cabin'), town = find('settlement');
    const change = (b, choice, pid = ME) => applyCommand(pid, { t: 'industry', i: b.i, choice });
    const fund = n => { c.res.wood = c.res.stone = c.res.iron = n; };
    const place = type => {
      const i = owner.findIndex((v, j) => v === ME + 1 && countryAt(j) === c && !building[j] && !canBuild(j, type));
      check(i >= 0, 'Missing location for ' + type);
      applyCommand(ME, { t: 'build', type, i });
      return buildingAt(i);
    };
    fund(1500);
    game.peaks ||= []; game.peaks[ME] = 700;
    change(cabin, 'efficient');
    check(!cabin.industry, 'Bypassed unlock');
    game.peaks[ME] = 4000;
    change(cabin, 'intensive'); change(cabin, 'efficient', ME + 1);
    check(!cabin.industry, 'Skipped level or foreign upgrade');
    const base = outputOf(cabin).wood, workers = c.pw.workers;
    change(cabin, 'efficient'); change(cabin, 'efficient');
    check(c.res.wood === 1380 && close(outputOf(cabin).wood, base * 1.5), 'First shift yield or price');
    change(cabin, 'intensive');
    check(c.pw.workers === workers + 25 && close(outputOf(cabin).wood, base * 2.5), 'Industrial mill');
    change(cabin, 'efficient'); change(cabin, 'intensive');
    check(c.res.wood === 1060 && keptState(cabin).expanded, 'Shift charged twice or missing from save');
    const camp = find('camp') || place('camp');
    applyCommand(ME, { t: 'build', i: camp.i, type: 'rig' });
    change(camp, 'efficient'); change(camp, 'intensive');
    check(c.pw.rigMW === 16, 'Deep drilling power');
    const shop = place('workshop'), plant = place('burner');
    check(shop?.type === 'workshop', 'Cannot build workshop');
    fund(600);
    const order = order => applyCommand(ME, { t: 'order', i: shop.i, order });
    order('parts'); order('__proto__');
    c.sat = 1;
    runWorkshops(c, 4);
    check(c.parts === 1 && c.res.wood === 588 && c.res.stone === 594 && c.res.iron === 595, 'Recipe');
    order('kits'); runWorkshops(c, 1);
    check(c.parts === 0 && c.kits === 1 && c.res.wood === 588, 'Stored parts not used');
    order('tools'); runWorkshops(c, 1);
    check(c.tooling === 1 && close(outputOf(cabin).wood, base * 2.5 * 1.35), 'Cutting tools');
    fund(100); runWorkshops(c, 1);
    check(!c.tooling && c.res.wood === 100, 'Workshop drained reserves');
    const before = c.pw.need;
    order('paused');
    check(c.pw.need === before - 6 && keptState(shop).order === 'paused', 'Idle power');
    order('kits');
    simTick(0.05); check(c.rsat > 0 && c.sat === 0, 'Rig priority');
    applyCommand(ME, { t: 'grid', i: plant.i, on: true });
    simTick(0.05); check(c.sat === 1 && c.rsat < 1, 'Machine priority');
    c.cap = 1200; c.people = 600; fund(200);
    check(suppliedGrowth(c, 10, 1) === 10 && close(c.res.wood, 197.3), 'Settlement recipe');
    c.res.stone = 100;
    check(suppliedGrowth(c, 10, 1) === 4 && close(c.res.wood, 197.3), 'Free recovery');
    fund(200); applyCommand(ME, { t: 'stockpile', i: town.i, on: true });
    check(suppliedGrowth(c, 10, 1) === 4 && c.res.wood === 200, 'Stockpile policy');
    town.up = 3; fund(300);
    applyCommand(ME, { t: 'district', i: town.i, choice: 'trade' });
    order('paused'); c.parts = 13; c.kits = 7;
    saveGame();
    for (const b of [shop, camp, town, cabin, plant]) { inspect(b); updateInspect(); compactCard(b); }
  });
  w.check();
  const key = w.run('SAVE_KEY'), save = w.page.store.get(key);
  const loaded = await new World({ storage: { [key]: save }, touch: true }).start();
  loaded.call(() => {
    const c = activeCountry(), find = type => game.buildings.find(b => b.type === type && countryAt(b.i) === c);
    if (!c.machinesFirst || !c.stockpile || c.kits !== 7 || c.parts !== 13 ||
        find('workshop')?.order !== 'paused' || !find('rig')?.expanded ||
        find('cabin')?.industry !== 'intensive' || find('settlement')?.district !== 'trade')
      throw new Error('Lost industry or district state after loading');
  });
  loaded.check();
  console.log('Save/load, industry, supply reserves, resource rates and power priorities passed.');
}
checkIndustry().catch(e => { console.error(e); process.exitCode = 1; });
