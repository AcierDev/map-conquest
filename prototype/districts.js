'use strict';

// A settlement has one district. Refitting replaces its benefit. Rebuild the local bonuses with the
// country totals so they follow new borders, ruined towns and the collector fast path alike.
const DISTRICTS = {
  industry: { name: 'Industrial center', reach: 12, yield: 1.3 },
  trade: { name: 'Trade hub', store: 1.75, cargo: 1.35 },
  fortress: { name: 'Fortress', defense: 0.4 },
};
function districtCost(b) {
  const k = 1 + Math.floor((cityRank(b) - 3) / 3);
  return hasCamps(b.i) ? { wood: 90 * k, stone: 65 * k, iron: 30 * k } : { stone: 100 * k, iron: 65 * k };
}
const districtStore = b => levelDef(cityLevel(b), b.i).store * (b.district === 'trade' ? DISTRICTS.trade.store : 1);
const districtCargo = (C, base) => C.pw.tradeHub ? Math.floor(base * DISTRICTS.trade.cargo) : base;
const districtNear = (b, site) => (b.i % W - site.i % W) ** 2 + (((b.i / W) | 0) - ((site.i / W) | 0)) ** 2 <= DISTRICTS.industry.reach ** 2;
function districtBlocked(b) {
  if (cityRank(b) < 3) return 'Upgrade to ' + levelName(worldOf(b.i) === HOME ? 3 : 2, b.i) + ' to choose a district.';
  if (underFire(b)) return 'Districts locked for ' + fireLeft(b) + 's after combat.';
  if (cityHp(b) < 0.5) return 'Repair to 50% health before choosing a district.';
  return null;
}
function setDistrict(b, choice) {
  if (!b || b.type !== 'settlement' || !isMine(b.i) || typeof choice !== 'string' || !Object.hasOwn(DISTRICTS, choice)
      || choice === b.district || districtBlocked(b)) return false;
  const C = countryAt(b.i), cost = districtCost(b), name = DISTRICTS[choice].name;
  if (!C) return false;
  if (missingFor(cost, C)) { askFor(C, cost, name, tileCenter(b.i)); return false; }
  for (const r in cost) C.res[r] -= cost[r];
  noteSpend(C, cost);
  b.district = choice;
  recomputeBuildings(!game.bldDirty);
  const [x, y] = tileCenter(b.i);
  floatText(x, y - 2, name, '#f2c14e');
  return true;
}
function districtCard(b, c, { row, note, button }) {
  const no = districtBlocked(b);
  if (cityRank(b) < 3) return note(no);
  row('District', DISTRICTS[b.district]?.name || 'Choose one');
  if (owner[b.i] !== ME + 1) return;
  const count = game.buildings.filter(s => CFG.buildings[s.type].on && countryAt(s.i) === c && districtNear(b, s) && s.work && tilesWorked(s.work)).length;
  const effects = {
    industry: `+30% output within 12 tiles · ${count} working sites`,
    trade: '+75% city storage · +35% outbound cargo',
    fortress: `100 defenders stop ${Math.round(100 * (1 + CFG.cityHp.defense + DISTRICTS.fortress.defense))} attackers at full health`,
  };
  if (b.district) note(effects[b.district]);
  if (no) return note(no);
  const cost = districtCost(b), miss = missingFor(cost, c);
  note(`${b.district ? 'Replace district' : 'Build district'} · ${listRes(cost)}. Output and shipping bonuses do not stack.`);
  for (const [key, def] of Object.entries(DISTRICTS)) {
    if (key === b.district) continue;
    button(`${miss ? 'Request supplies for ' : ''}${def.name}<br><small>${effects[key]}</small>`, 'district', true, key);
  }
}

// Prioritize a threatened capital, clusters of unserved collectors, then a single hub on a supply line.
// Pay for at most one per turn and never repeatedly refit as markets and wars change.
function botDistrict(B, C, towns, save) {
  const eligible = towns.filter(b => !b.district && !districtBlocked(b) && botHas(C, districtCost(b), save + CFG.growthSupplies.reserve));
  if (!eligible.length) return;
  const sites = ['cabin', 'camp', 'rig', 'extractor'].flatMap(t => botBuilt(C, t)).filter(s => !s.districtBoost && s.work && tilesWorked(s.work));
  const options = eligible.map(b => ({ b, n: sites.filter(s => districtNear(b, s)).length }));
  const threat = game.pushes.some(p => !p.done && p.foe === 'p' + B.pid);
  const capital = options.find(q => q.b.capital);
  const best = options.sort((u, v) => v.n - u.n || cityRank(v.b) - cityRank(u.b))[0];
  const trade = !C.pw.tradeHub && botLinked(C);
  const choice = threat && capital ? 'fortress' : best.n >= 2 ? 'industry' : trade ? 'trade' : best.n ? 'industry' : 'fortress';
  const site = choice === 'fortress' && capital ? capital : best;
  botCmd(B.pid, { t: 'district', i: site.b.i, choice });
}
