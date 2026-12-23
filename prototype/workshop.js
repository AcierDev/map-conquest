'use strict';
// Workshops turn local goods into parts. Keep parts for a quick change of orders, pack them
// into field kits, or continuously fit fresh tools to the country's mines and logging crews.
const WORK_ORDERS = { kits: 'Field kits', tools: 'Cutting tools', parts: 'Store parts', paused: 'Shut down' };
const workOrder = b => b.order || 'kits';
function setWorkOrder(b, order) {
  if (b.type !== 'workshop' || typeof order !== 'string' || !Object.hasOwn(WORK_ORDERS, order)) return;
  b.order = order;
  recomputeBuildings(!game.bldDirty);
}
function runWorkshops(c, dt) {
  const Wk = CFG.workshop, shops = c.pw.shops;
  c.tooling = 0; c.workCost = null;
  if (!shops || !dt) return;
  const cost = Wk.cost, capacity = Wk.rate * c.sat * dt;
  const need = Wk.toolRate * dt * Math.max(1, (c.pw.rigs + c.pw.loggers) / 4);
  let tools = 0;
  c.workCost = { wood: 0, stone: 0, iron: 0 };
  for (const b of shops) {
    const order = workOrder(b);
    b.speed = 0;
    const room = order === 'kits' ? Wk.max - (c.kits || 0) : order === 'tools' ? need - tools : Wk.max - (c.parts || 0);
    if (room < 1e-8 || order === 'paused') { b.stall = order === 'tools' ? 'Tools supplied' : order === 'paused' ? 'Shut down' : 'Storage full'; continue; }
    if (!capacity) { b.stall = 'No power'; continue; }
    // Packing ready parts takes a quarter of the time. The rest of the shift can
    // make finished goods from raw materials if the parts bin runs dry.
    const stored = order === 'parts' ? 0 : Math.min(c.parts || 0, room, capacity * 4);
    let make = Math.min(room - stored, capacity - stored / 4);
    b.stall = '';
    for (const r in cost) {
      const available = Math.max(0, c.res[r] - Math.max(Wk.reserve, heldOf(c, r), askOf(c, r))) / cost[r];
      if (available < make) { make = available; b.stall = 'Waiting for ' + r; }
    }
    for (const r in cost) {
      c.res[r] -= make * cost[r];
      c.workCost[r] += make * cost[r] / dt;
    }
    c.parts = (c.parts || 0) - stored;
    const done = make + stored;
    b.speed = done / dt;
    if (order === 'kits') c.kits = (c.kits || 0) + done;
    else if (order === 'tools') tools += done;
    else c.parts += done;
  }
  c.tooling = tools / need;
}
const toolYield = (c, kind) => !c || !c.tooling || kind === 'helium' || kind === 'uranium' ? 1 : 1 + c.tooling * CFG.workshop.bonus;

function workshopCard(b, c, { hero, row, bar, note, warn, button }) {
  const Wk = CFG.workshop, order = workOrder(b);
  hero(WORK_ORDERS[order], `${(b.speed || 0).toFixed(2)} / sec`, 'g');
  if (b.stall) warn(b.stall);
  row('Troops equipped', fmtNum(Math.floor((c.kits || 0) * Wk.troops)));
  bar((c.kits || 0) / Wk.max, 'gold');
  row('Field kits', `${(c.kits || 0).toFixed(1)} / ${Wk.max}`);
  row('Stored parts', `${(c.parts || 0).toFixed(1)} / ${Wk.max}`);
  row('Wood, stone and iron', `+${Math.round((c.tooling || 0) * Wk.bonus * 100)}% from tools`, 'g');
  if (!isMine(b.i)) return;
  note(`One part costs ${listRes(Wk.cost)}. Keeps ${Wk.reserve} of each. Stored parts are used first at 4× speed. One part equips ${Wk.troops} troops or supplies tools for up to four sites for ${1 / Wk.toolRate}s.`);
  note(`Tools boost output by up to ${Wk.bonus * 100}%. Shut down to free ${CFG.buildings.workshop.use} MW.`);
  for (const key in WORK_ORDERS) if (key !== order) button(WORK_ORDERS[key], 'order', true, key);
}
function botWorkshop(B, C, save, fighting) {
  const d = CFG.buildings.workshop;
  if (countryWorld(C) !== HOME || peakOf(B.pid) < d.unlock) return;
  const b = C.pw.shops?.[0];
  if (!b) {
    if (C.mw.max < C.mw.need + d.use || !botHas(C, d.cost.base, save + 100) || !(C.prod?.iron > 0)) return;
    const i = botSpot(C, B.pid, 'workshop', 20);
    if (i >= 0) botCmd(B.pid, { t: 'build', i, type: 'workshop' });
    return;
  }
  const low = C.mw.max < C.mw.need + (b.order === 'paused' ? d.use : 0);
  const order = low ? 'paused' : fighting || (C.kits || 0) < Math.min(60, C.cap / 100) ? 'kits' : 'tools';
  if (workOrder(b) !== order) botCmd(B.pid, { t: 'order', i: b.i, order });
}
