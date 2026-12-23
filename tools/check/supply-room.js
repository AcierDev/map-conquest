'use strict';
// node --experimental-vm-modules tools/check/supply-room.js
const assert = require('node:assert/strict');
const { Room, PHONE } = require('./parts.js');

(async () => {
  const room = await new Room(7, '&ai=0').open();
  await room.on(1);
  const guest = await room.join('Merchant', PHONE);
  guest.act({ t: 'spawn' });
  await room.on(1);
  const id = guest.run('myCountries(ME)[0].id');
  const home = room.host.run('myCountries(ME)[0].id');
  assert.notEqual(home, id);
  room.host.act({ t: 'supply', id: home, hub: true });
  guest.act({ t: 'supply', id: home, request: { iron: 500 }, hub: false });
  guest.act({ t: 'supply', id, targets: { wood: 750 }, request: { iron: 150 }, reserves: { stone: 65 }, hub: true });
  await room.on(6);
  room.compare();
  for (const screen of room.all) {
    assert.equal(screen.run('myCountries(0)[0].supplyPlan.hub'), true);
    assert.equal(screen.run('orderOf(myCountries(0)[0], "iron")'), 0);
    assert.equal(screen.run(`orderOf(game.countries[${id}], "iron")`), 150);
    assert.equal(screen.run(`game.countries[${id}].supplyPlan.targets.wood`), 750);
  }
  // Snapshots include the guest's standing instructions as well as deliveries.
  const late = await room.join('Observer');
  assert.equal(late.run(`game.countries[${id}].supplyPlan.reserves.stone`), 65);
  guest.act({ t: 'clearOrders', c: id });
  await room.on(1);
  room.compare();
  assert.equal(late.run(`orderOf(game.countries[${id}], "iron")`), 0);
  assert.equal(late.run(`game.countries[${id}].supplyPlan.hub`), true);
  console.log('Supply plans, per-player ownership, guest orders, late joins and cancellation stayed in sync.');
})().catch(e => { console.error(e); process.exitCode = 1; });
