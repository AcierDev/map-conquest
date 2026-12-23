'use strict';
// node tools/check/ai-defense.js — controlled borders on a real seeded world.
const { World } = require('./world.js');

async function checkDefense() {
  const w = await new World({ url: '?seed=3&ai=2&aiskill=5', seed: 3 }).start();
  w.call(() => {
    const check = (ok, reason) => { if (!ok) throw new Error(reason); };
    const home = activeCountry(), [a, b] = game.bots, C = myCountries(a.pid)[0], D = myCountries(b.pid)[0];
    const town = botBuilt(C, 'settlement')[0], at = (x, y = 0) => town.i + x + W * y;
    for (let y = -6; y <= 6; y++) for (let x = -6; x <= 6; x++) {
      const i = at(x, y);
      biome[i] = GRASS;
      if (!owner[i]) claim(i, C.id);
    }
    C.prod.stone = 3;
    game.peaks[a.pid] = 900;
    const build = fighting => botFortify(a, C, [town], fighting, 0);
    C.res.stone = 50;
    build(false);
    check(!wallTiles.size, 'Started an unaffordable ring');
    C.res.stone = 800;
    game.time += 20;
    build(false);
    check(wallTiles.size >= 16 && C.res.stone === 800 - wallTiles.size * CFG.wall.stone, 'Missing defensive ring or incorrect price');
    const inner = new Set([town.i]);
    for (const i of inner) for (const [dx, dy] of DIRS4) {
      const j = i + dx + dy * W;
      if (wallAt[j]) continue;
      check(tileDist(j, town.i % W, Math.floor(town.i / W)) <= 8, 'A ground unit could escape through the ring');
      inner.add(j);
    }
    const breach = [...wallTiles][0];
    wallOff(breach);
    game.time += 100;
    build(true);
    check(!wallAt[breach], 'Instantly rebuilt a wartime breach');
    build(false);
    check(wallAt[breach], 'Did not restore the defenses at peace');

    // An AI with room in its stores can develop a real collector through both stages.
    game.peaks[a.pid] = CFG.industry.intensive.peak;
    const cabin = botBuilt(C, 'cabin')[0];
    check(cabin?.work?.forest > 0, 'Fixture needs a working cabin');
    for (const r of ['wood', 'stone', 'iron']) { C.res[r] = 800; C.store[r] = 1600; }
    botIndustry(a, C, 0, () => true);
    check(cabin.industry === 'efficient', 'Did not invest in efficient logging');
    botIndustry(a, C, 0, () => true);
    check(cabin.industry === 'intensive', 'Did not expand a well staffed cabin');

    // Give two separate defenders a shared border with the same larger country.
    const edge = c => {
      const i = [...frontier].find(t => !owner[t] && DIRS4.some(([dx, dy]) => countryAt(t + dx + W * dy) === c));
      check(i != null && claim(i, home.id), 'Could not establish a border');
      return i;
    };
    const first = edge(C), second = edge(D), leader = game.players[ME];
    home.people = 1000;
    check(botStrike([C], ME, 40)?.i === first, 'Missed a real shared front');
    wallPut(first);
    check(!botStrike([C], ME, 40), 'Sent a ground attack into a sealed border');
    wallOff(first);
    const captured = (i, former) => {
      placeBuilding(i, 'ruin');
      const ruin = buildingAt(i);
      ruin.lootFrom = 'p' + former;
      takeSpoils(ruin, 'p' + ME, true, {});
    };
    captured(first, a.pid);
    captured(first, a.pid);
    check(leader.conquests.length === 1, 'Counted the same city twice');
    captured(second, b.pid);
    botCoalition(ME, leader);
    check(!a.warn && !b.warn, 'Ignored starting grace period');
    game.time = 700;
    game.settings.aiaggro = 1;
    botCoalition(ME, leader);
    check(!a.warn && !b.warn, 'Ignored peaceful aggression setting');
    game.settings.aiaggro = 3;
    botCoalition(ME, leader);
    check(a.warn?.why === 'coalition' && b.warn?.at === a.warn.at && b.warn?.k === ME, 'Failed to coordinate warnings');
    check(inTruce('p' + a.pid, 'p' + b.pid), 'Allies failed to make peace');
    const warnings = [], noop = () => {};
    cardRivalRows({ rival: 'p' + a.pid }, { row: noop, hero: noop, button: noop, note: noop, warn: msg => warnings.push(msg) });
    check(warnings.includes('Coalition attack in ' + WAR.warnSec + ' s'), 'Missing coalition countdown on rival card');
    botWar(a, [C]);
    check(!warWith('p' + ME, a.pid), 'Attacked before warning elapsed');
    makeTruce('p' + b.pid, 'p' + ME);
    game.time += WAR.warnSec + 1;
    botWar(a, [C]); botWar(b, [D]);
    check(warWith('p' + ME, a.pid) && !warWith('p' + ME, b.pid), 'Coalition ignored truce or failed to act');
    check(game.pushes.some(p => p.foe === 'p' + ME && p.country === C.id), 'No ground attack after warning');

    // A siege targets the intervening wall. Firing must deduct ammunition and observe a later truce.
    const silo = at(1), enemyCity = at(30), obstacle = at(20);
    for (const i of [enemyCity, obstacle]) {
      biome[i] = GRASS;
      check(claim(i, home.id), 'Unable to seed siege target');
    }
    placeBuilding(silo, 'silo');
    placeBuilding(enemyCity, 'settlement');
    wallPut(obstacle);
    botIdx = null;
    C.res.wood = C.res.iron = 500;
    const fire = () => botSiege(a, [C], new Set([ME]));
    fire();
    const missile = game.missiles.at(-1);
    check(missile && idx(Math.floor(missile.x1), Math.floor(missile.y1)) === obstacle, 'Did not target the enemy wall');
    check(C.res.iron === 500 - CFG.weapons.missile.cost.base.iron, 'Silo did not pay for its missile');
    makeTruce('p' + a.pid, 'p' + ME);
    game.time += 60;
    fire();
    check(game.missiles.at(-1) === missile, 'Silo fired during a truce');
  });
  w.check();
  console.log('AI defenses, border targeting, coalition warnings, grace periods, truces and siege fire passed.');
}
checkDefense().catch(e => { console.error(e); process.exitCode = 1; });
