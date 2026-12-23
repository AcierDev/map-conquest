'use strict';
// node tools/check/walls.js — exercise the live planner and build command on a controlled patch of land.
const { World } = require('./world.js');

async function checkWalls() {
  const w = await new World().start();
  w.call(() => {
    const check = (ok, reason) => { if (!ok) throw new Error(reason); };
    const C = activeCountry(), at = (x, y = 0) => idx(100 + x, 100 + y);
    for (let y = -20; y <= 20; y++) for (let x = -20; x <= 80; x++) {
      const i = at(x, y);
      biome[i] = GRASS; building[i] = 0; owner[i] = PID + 1; countryOf[i] = C.id;
      wallOff(i);
    }
    game.buildings = game.buildings.filter(b => b.type !== 'dock');
    const a = at(-16), c = at(16);
    check(wallPlan(a, c).tiles.every((i, k) => i === a + k), 'A clear line bent');
    building[at(-10)] = BLD_CODE.camp;
    building[at(-5)] = BLD_CODE.charcoal;
    game.buildings.push({ type: 'dock', i: at(5) });
    building[at(5)] = BLD_CODE.dock;
    owner[at(13)] = PID + 2;
    wallPut(a);
    game.tool = 'wall';
    const p = spanPlan(a, c);
    check(!p.why && p.routed && !p.bad.size && p.tiles[0] === a && p.tiles.at(-1) === c, 'Failed to detour');
    check(p.tiles.every(i => !wallBlock(i)), 'Hit an obstacle');
    check(p.tiles.every((i, k) => !k || DIRS8.some(([dx, dy]) => i === p.tiles[k - 1] + dx + dy * W)), 'Gap in wall');
    check(JSON.stringify(p.tiles) === JSON.stringify(wallPlan(c, a).tiles.reverse()), 'Direction changed detour');
    check(p.cost.stone === (p.tiles.length - 1) * CFG.wall.stone, 'Charged again for existing wall');
    check(wallPlan(a, at(5)).why, 'Invalid endpoint accepted');
    check(wallPlan(at(0, 12), at(CFG.wall.maxLen, 12)).why, 'Length limit ignored');
    if (!game.peaks) game.peaks = [];
    game.peaks[PID] = 100000;
    C.res.stone = p.cost.stone - 1;
    buildWall(a, c);
    check(C.res.stone === p.cost.stone - 1 && p.fresh.every(i => !wallAt[i]), 'Unaffordable wall partly built');
    C.res.stone++;
    buildWall(a, c);
    check(C.res.stone === 0 && p.tiles.every(i => wallAt[i]), 'Preview and build differ');
    const sea = at(0, 10);
    biome[sea] = OCEAN; owner[sea] = 0; building[sea - 1] = BLD_CODE.camp;
    const coast = wallPlan(sea - 5, sea + 5);
    check(!coast.why && coast.routed && !coast.tiles.includes(sea), 'Failed at a blocked shore');
    for (let y = -20; y <= 20; y++) owner[at(12, y)] = 0;
    const cut = wallPlan(a, c);
    check(cut.why && cut.bad.has(at(12)), 'Crossed an impassable border');
  });
  w.check();
}
checkWalls().catch(e => { console.error(e); process.exitCode = 1; });
