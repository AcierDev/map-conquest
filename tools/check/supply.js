'use strict';
// node tools/check/supply.js — run the actual loader, carrier ticks, supply orders and save code.
const { World } = require('./world.js');

async function checkSupply() {
  const w = await new World({ url: '?seed=17&ai=0' }).start();
  w.call(() => {
    const check = (ok, why) => { if (!ok) throw new Error(why); };
    const home = activeCountry();
    const packet = { t: 'supply', id: home.id, hub: true,
      targets: { wood: 901, stone: -2, iron: 2.5, people: 80, helium: '3' },
      reserves: { uranium: 17, iron: CFG.orderMax + 5 }, request: { iron: 29, stone: 2.5 } };
    applyCommand(ME + 1, packet);
    check(!home.supplyPlan && !home.orders, 'Foreign supply plan accepted');
    applyCommand(ME, packet);
    packet.targets.wood = 100;
    const P = home.supplyPlan;
    check(P.targets.wood === 901 && Object.keys(P.targets).length === 1, 'Invalid target accepted or packet retained');
    check(P.reserves.iron === CFG.orderMax && P.reserves.uranium === 17 && P.hub, 'Invalid reserve handling');
    check(orderOf(home, 'iron') === 29 && !orderOf(home, 'stone'), 'Invalid manual shipment');
    applyCommand(ME, { t: 'supply', id: home.id, request: { iron: CFG.orderMax } });
    check(orderOf(home, 'iron') === CFG.orderMax && home.supplyPlan.hub, 'Order cap or editing an existing plan');
    applyCommand(ME, { t: 'clearOrders', c: home.id });
    check(!home.orders && home.supplyPlan.targets.wood === 901, 'Clearing shipments erased standing instructions');
    applyCommand(ME, { t: 'supply', id: home.id, request: { helium: 42 } });
    saveGame();
  });
  w.check();
  const key = w.run('SAVE_KEY'), save = w.page.store.get(key);
  if (!save) throw new Error('World did not save');
  const loaded = await new World({ storage: { [key]: save }, touch: true }).start();
  loaded.call(() => {
    const check = (ok, why) => { if (!ok) throw new Error(why); };
    const home = activeCountry(), P = home.supplyPlan;
    check(P?.hub && P.targets.wood === 901 && P.reserves.uranium === 17 && orderOf(home, 'helium') === 42, 'Save lost plan or order');
    const plan = (c, fields = {}) => applyCommand(ME, { t: 'supply', id: c.id, targets: {}, reserves: {}, hub: false, ...fields });
    const clear = c => applyCommand(ME, { t: 'clearOrders', c: c.id });
    clear(home); plan(home);
    check(!home.supplyPlan, 'Automatic supply not restored');

    // Isolated, two-tile countries. Choose real open land and let the game calculate storage and crews.
    const colony = (world, type) => {
      let i = world === HOME ? 0 : world.first;
      for (; i < N; i++) {
        if (worldOf(i) !== world || !isLand(i) || !isLand(i + 1)) continue;
        if ([i, i + 1, i - 1, i + 2, i - W, i + W, i + 1 - W, i + 1 + W].every(j => !owner[j])) break;
      }
      check(i < N, 'No room for a colony');
      const c = newCountry({ people: 120 });
      claim(i, c.id); claim(i + 1, c.id);
      placeBuilding(i, 'settlement'); placeBuilding(i + 1, type);
      return { c, i: i + 1 };
    };
    const source = colony(HOME, 'station'), dest = colony(HOME, 'station');
    const relay = colony(HOME, 'port'), earth = colony(HOME, 'pad'), moon = colony(WORLD.moon, 'pad');
    const A = source.c, B = dest.c, C = relay.c, D = earth.c, E = moon.c;
    const pad = buildingAt(earth.i);
    pad.rocket = { iron: CFG.rocket.iron, fuel: 0 };
    buildingAt(moon.i).paused = true;
    recomputeBuildings();
    simTick(0.05);
    const line = (kind, a, b) => ({ kind, a: a.i, b: b.i, path: [a.i, b.i], t: 0, dir: 1 });
    const rail = line('rail', source, dest), sea = line('sea', source, dest);
    const rocket = line('rocket', earth, moon);
    const tick = () => simTick(0.05);
    game.links = [rail, sea];
    A.res.wood = 1000; B.res.wood = 150;
    plan(A, { reserves: { wood: 900 } });
    plan(B, { targets: { wood: 235 } });
    tick();
    check(rail.cargo?.wood === CFG.vehicles.rail.cargo && sea.cargo?.wood === 85 - rail.cargo.wood, 'Parallel routes duplicated a standing target');
    check(incomingTo(B).wood === 85 && A.res.wood === 915 && B.res.wood === 150, 'Stock teleported or was charged twice');
    tick(); tick();
    check(B.res.wood === 235 && !incomingTo(B).wood, 'Rail and sea shipments did not arrive exactly once');
    plan(B, { targets: { wood: 235 }, request: { wood: 45 } });
    for (let j = 0; j < 10; j++) tick();
    check(A.res.wood === 900 && B.res.wood === 250 && orderOf(B, 'wood') === 30 && heldOf(B, 'wood') === 15, 'Manual order crossed a reserve or failed to credit partial load');
    clear(B);
    plan(A, { targets: { wood: 900 } });
    plan(B, { request: { wood: 40 } });
    loadAt(sea, A, B);
    check(!sea.cargo?.wood, 'Manual order drained a protected minimum');
    clear(B);
    plan(B, { reserves: { wood: 800 } }); plan(A);
    loadAt(sea, A, B);
    check(!sea.cargo?.wood, 'Reserve incorrectly triggered imports');
    B.res.wood = 249.75;
    plan(B, { targets: { wood: 250 } });
    loadAt(sea, A, B);
    check(sea.cargo?.wood === 1 && !shortOf(B).wood, 'A fractional deficit left a minimum permanently short');
    unloadAt(sea, B);
    B.res.wood = 200;
    plan(B, { targets: { wood: 500 }, request: { wood: 150 } });
    loadAt(sea, A, B); unloadAt(sea, B);
    check(B.res.wood === 500 && heldOf(B, 'wood') === 150 && !shortOf(B).wood, 'Target above storage counted an order twice');
    clear(B);

    // A delivery is a one-time order even if the warehouse is already full.
    B.res.wood = storeOf(B, 'wood');
    plan(B, { request: { wood: 50 } });
    loadAt(sea, A, B); unloadAt(sea, B);
    check(B.res.wood === storeOf(B, 'wood') + 50 && heldOf(B, 'wood') === 50 && !orderOf(B, 'wood'), 'Missing above-capacity delivery');
    clear(B);
    // One hub per player. Only spare stock moves toward the hub, and normal destinations can draw from it.
    plan(A, { hub: true }); plan(B, { hub: true });
    check(!A.supplyPlan?.hub && B.supplyPlan.hub, 'Multiple active hubs');
    A.res.wood = 250; B.res.wood = 120;
    const spare = A.res.wood - supplyWish(A).wood;
    loadAt(sea, A, B);
    check(sea.cargo?.wood === spare, 'Hub did not draw all surplus');
    unloadAt(sea, B);
    A.res.wood = 900;
    loadAt(sea, A, B); unloadAt(sea, B);
    check(B.res.wood === storeOf(B, 'wood'), 'Hub overshot available storage');
    A.res.wood = 0;
    loadAt(sea, B, A);
    check(sea.cargo?.wood === supplyWish(A).wood, 'Hub withheld regular resupply');
    unloadAt(sea, A);

    // A manual order goes first, even on a train too small to meet ordinary demand.
    plan(B, { targets: { wood: 1000 }, request: { stone: 30 } });
    A.res.wood = A.res.stone = 900;
    loadAt(rail, A, B);
    check(rail.cargo?.stone === 30 && rail.cargo.wood === 0, 'Automatic restocking displaced a manual order');
    clear(B); unloadAt(rail, B);
    check(B.res.stone === 30 && !heldOf(B, 'stone'), 'Cancellation lost cargo already en route or locked it');
    plan(B); plan(A);

    // Rocket goods stay available at home until a full tank launches the shuttle.
    game.links = [rocket];
    D.res.iron = 5000;
    plan(E, { targets: { iron: 3000 }, request: { iron: 3000 } });
    tick();
    check(rocket.wait && !incomingTo(E).iron && D.res.iron === 5000, 'Grounded shuttle claimed a shipment');
    pad.rocket.fuel = CFG.rocket.tank;
    tick();
    check(rocket.cargo?.iron === CFG.vehicles.rocket.cargo && !pad.rocket.fuel && !E.res.iron, 'Fuel or shuttle capacity ignored');
    rocket.t = 1 - linkSpeed(rocket) * 0.01; tick();
    check(E.res.iron === 2500 && orderOf(E, 'iron') === 500, 'Shuttle delivery did not fill order');
    rocket.t = linkSpeed(rocket) * 0.01; tick();
    check(!rocket.cargo && !incomingTo(E).iron && D.res.iron === 2500, 'Shuttle loaded on return before refuelling');
    pad.rocket.fuel = CFG.rocket.tank;
    tick();
    check(rocket.cargo?.iron === 500 && E.res.iron === 2500, 'Second shuttle duplicated outstanding order');
    saveGame();  // Keep a snapshot during flight for the final check.

    // A relay passes explicit orders on without giving away its own reserve.
    const leg = line('sea', dest, relay);
    game.links = [sea, leg];
    A.res.wood = 1200; B.res.wood = 200; C.res.wood = 150;
    plan(B, { reserves: { wood: 200 } });
    plan(C, { request: { wood: 70 } });
    loadAt(sea, A, B); unloadAt(sea, B);
    loadAt(leg, B, C); unloadAt(leg, C);
    check(C.res.wood === 220 && B.res.wood === 200 && heldOf(C, 'wood') === 70, 'Relay did not deliver through a reserve');

    // Merging stockpiles takes the larger floor for each good, but adds outstanding requests.
    plan(C, { targets: { iron: 240 }, reserves: { wood: 160, iron: 70 }, hub: true, request: { stone: 40 } });
    plan(B, { targets: { iron: 200, stone: 270 }, reserves: { wood: 200 }, request: { stone: 10 } });
    mergeCountry(C, B);
    check(B.supplyPlan.hub && B.supplyPlan.targets.iron === 240 && B.supplyPlan.targets.stone === 270, 'Merged targets or hub lost');
    check(B.supplyPlan.reserves.wood === 200 && B.supplyPlan.reserves.iron === 70, 'Merged reserve weakened');
    check(orderOf(B, 'stone') === 50 && heldOf(B, 'wood') === 70 && !C.orders, 'Merged pending or delivered orders lost');
    plan(C, { hub: true, request: { stone: 50 } });
    check(!C.supplyPlan && orderOf(B, 'stone') === 50, 'Stale order modified a merged country');
  });
  loaded.check();
  const resumed = await new World({ storage: { [key]: loaded.page.store.get(key) } }).start();
  resumed.call(() => {
    const L = game.links.find(l => l.kind === 'rocket'), C = L && countryAt(L.b);
    if (!C || orderOf(C, 'iron') !== 500 || incomingTo(C).iron !== 500 || heldOf(C, 'iron') !== 2500)
      throw new Error('Save lost a partial delivery or a load in flight');
    L.t = 1 - linkSpeed(L) * 0.01;
    simTick(0.05);
    if (orderOf(C, 'iron') || C.res.iron !== 3000 || heldOf(C, 'iron') !== 3000)
      throw new Error('Resumed flight did not finish its order');
  });
  resumed.check();
  console.log('Supply plans, save/load, rail, sea, shuttle fuel, relays, hubs, protected exports and mergers passed.');
}
checkSupply().catch(e => { console.error(e); process.exitCode = 1; });
