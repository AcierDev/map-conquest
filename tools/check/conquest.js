'use strict';
// node tools/check/conquest.js — use real countries, deposits and city cards from a seeded map.
const { World } = require('./world.js');

async function checkConquest() {
  const w = await new World({ url: '?seed=17&ai=3' }).start();
  w.call(() => {
    const check = (ok, reason) => { if (!ok) throw new Error(reason); };
    const near = (a, b) => Math.abs(a - b) < 1e-6;
    const home = activeCountry(), opponents = game.countries.filter(c => c.alive && c.player !== ME);
    const city = c => allCities().find(b => countryAt(b.i) === c);
    const [foe, other] = opponents, town = city(foe);
    const base = city(home), i = idx(120, 120);
    check(fieldLoss(base.i + 12, [base], 0) === 0 && near(fieldLoss(base.i + 22, [base], 0.5), 0.15), 'Supply range or partial attrition changed');
    check(fieldLoss(i, [], 0) === 1 && fieldLoss(i, [], 1) === 0, 'Long-range supply loss should cap at double cost');
    // Single distant enemy tile on a border. Make peaceful and hostile pushes with the same troops.
    for (const t of [i - 1, i, i + 1]) { biome[t] = GRASS; owner[t] = 0; countryOf[t] = -1; }
    claim(i - 1, home.id); claim(i, foe.id);
    home.people = 400 + home.pw.workers; home.kits = 0.5;
    startPush(121, 120, 25);
    check(game.pushes.at(-1).calm && home.kits === 0.5, 'Peaceful expansion consumed kits');
    haltPushes();
    startPush(120, 120, 25);
    const attack = game.pushes.at(-1);
    check(attack.start === 100 && attack.supplied === 0.5 && !home.kits, 'Partial supply was not charged proportionally');
    stepPush(attack, 0.1);
    check(owner[i] === ME + 1 && near(attack.budget, 100 - 1.5 * tileCost(i)), 'Actual advance did not pay for unsupplied troops');
    haltPushes();
    // The same front now meets a city's defenders. A distant, unequipped army spends twice
    // as many people per attack, without doing twice as much damage.
    claim(i + 1, foe.id); placeBuilding(i + 1, 'settlement');
    const post = buildingAt(i + 1); post.pop = 100;
    startPush(121, 120, 25);
    const next = game.pushes.at(-1);
    stepPush(next, 0.1);
    check(post.pop < 100 && near(next.start - next.budget, (100 - post.pop) * 3), 'Battle skipped defense or supply costs');
    haltPushes(); removeBuilding(post.i);
    placeBuilding(i + 1, 'workshop');
    check(claim(i + 1, home.id, true) && !buildingAt(i + 1), 'Captured workshop kept producing');
    town.pop = foe.people = 100; town.up = 3;
    const lost = fightCity(town, 75, false, ME);
    check(near(lost, 75) && near(town.pop, 50) && near(foe.people, 50), 'A healthy city should stop 1.5 attackers per resident');
    town.harm = 0.5;
    check(near(fightCity(town, 100, false, ME), 62.5) && town.pop === 0, 'Damaged defenders overcharged the push');
    const before = home.res.wood;
    foe.res.wood = 400;
    check(claim(town.i, home.id, true), 'Could not take city');
    stepRuins(); stepRuins();
    check(game.players[ME].conquests.filter(q => q.i === town.i).length === 1, 'Coalition should count each conquest once');
    check(near(cityHp(town), 0.35) && town.up === 3 && underFire(town), 'Capture should retain level and delay repairs');
    check(foe.res.wood === 0 && near(home.res.wood - before, 100), 'Stock payout should apply salvage exactly once');
    const fix = () => applyCommand(ME, { t: 'repair', i: town.i });
    fix();
    check(near(cityHp(town), 0.35), 'Cannot repair under fire');
    game.time += CFG.underFire + 1;
    regrowCities(1);
    check(cityHp(town) > 0.35, 'City should mend automatically after combat');
    const cost = cityRepairCost(town);
    inspect(town);
    check($('inspect').querySelector('[data-act="repair"]'), 'Missing repair action on the city card');
    inspect(null);
    home.res.wood = 0; home.res.stone = 500;
    fix();
    check(town.harm && home.res.stone === 500, 'Insufficient funds should not spend materials');
    home.res.wood = 500;
    applyCommand(foe.player, { t: 'repair', i: town.i });
    check(town.harm && home.res.wood === 500, 'Enemy cannot order repairs');
    fix(); fix();
    check(town.harm === 0 && home.res.wood === 500 - cost.wood && home.res.stone === 500 - cost.stone, 'Repair should charge exactly once');
    const ruin = city(other), iron = home.res.iron;
    other.res.iron = 80;
    razeGoods(ruin, other); ruinCity(ruin); ruin.lootFrom = holderOf(ruin.i);
    claim(ruin.i, home.id, true); stepRuins(); stepRuins();
    check(ruin.type === 'settlement' && near(cityHp(ruin), 0.35) && near(home.res.iron - iron, 20), 'Ruins should follow the same capture and salvage rules');
    const mine = game.buildings.find(b => b.type === 'camp' && owner[b.i] && !isMine(b.i));
    const dep = depositOf[mine.i];
    check(claim(mine.i, home.id, true) && !buildingAt(mine.i) && dep >= 0 && depositOf[mine.i] === dep, 'Capture should strip equipment but preserve ore');
    const cabin = game.buildings.find(b => b.type === 'cabin' && isMine(b.i));
    cabin.lord = holderOf(cabin.i); owner[cabin.i] = 0; countryOf[cabin.i] = -1;
    check(claim(cabin.i, home.id) && buildingAt(cabin.i) === cabin, 'Reconnecting your own site lost equipment');
    cabin.lord = holderOf(cabin.i); owner[cabin.i] = 0; countryOf[cabin.i] = -1;
    check(claim(cabin.i, other.id) && !buildingAt(cabin.i), 'A cut-off site should be stripped when taken by an enemy');
  });
  w.check();
}
checkConquest().catch(e => { console.error(e); process.exitCode = 1; });
