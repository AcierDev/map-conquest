'use strict';
// One of everything, through the game's own commands, in a shared world: the host (a computer) and a friend (a phone)
// build every building, upgrade, demolish, fire every weapon, drive, sail, fly, settle the Moon, build a warship, trade
// truces and wars. Most refusals in the game are only a message on the screen, so each order is judged by what it did.
// After every chapter both screens must hold the same world. Each far world has a run of its own at the end of this file.
const { Room, peek, fields, checkSane, PHONE, saveAndLoad } = require('./parts.js');
const { screens, farScreens } = require('./screens.js');

// ---- run inside the game: finding somewhere to put things (canBuild is the game's own answer)
const spotFor = (type, on = 'base') => {
  const mine = myCountries(ME).filter(c => countryWorld(c).key === on).sort((a, b) => b.tiles - a.tiles);
  for (const c of mine) {
    let best = -1, bd = Infinity;
    for (let i = 0; i < N; i++) {
      if (owner[i] !== ME + 1 || countryOf[i] !== c.id || canBuild(i, type)) continue;
      const d = (i % W - c.lx) ** 2 + (((i / W) | 0) - c.ly) ** 2;
      if (d < bd) { bd = d; best = i; }
    }
    if (best >= 0) return best;
  }
  return -1;
};
const at = i => { const b = buildingAt(i); return b ? { type: b.type, up: b.up || 0, lvl: b.lvl || 0, paused: !!b.paused, shots: b.shots || 0, rocket: b.rocket ? b.rocket.fuel : -1, ship: b.ship ? [b.ship.built, b.ship.fuel] : null, owner: owner[i] - 1 } : null; };

// ---- a shared world of two players with people, goods and land enough for anything, and the ways to order and to look
async function begin() {
  const R = (await new Room(5, '&ai=6').open()).made();
  const said = [];
  const why = w => w.run(`(() => { const t = document.getElementById('toast'); return t ? t.textContent.trim().slice(0, 160) : ''; })()`);
  // give an order as player w, let a moment pass on every screen, and see (on the host's) that it happened
  const order = async (w, what, cmd, did, args = [], wait = 0.5) => {
    const had = wealth(w);
    w.act(cmd); await R.on(wait);
    if (!R.host.call(did, ...args)) throw new Error(`${w.name}: "${what}" did nothing. Command ${JSON.stringify(cmd)}; the game says: "${why(w)}"`);
    said.push(what);
    // what it cost (with what came in meanwhile): so a price that changes is found, and named by the order
    const now = wealth(w), spent = {};
    for (const k in now) { const d = Math.round((now[k] - had[k]) * 100) / 100; if (Math.abs(d) >= 1) spent[k] = d; }
    R.points.push({ order: `${w.name}: ${what}`, step: R.host.step, spent });
  };
  const wealth = w => R.host.call(pid => { const t = { people: 0 }; for (const c of myCountries(pid)) { t.people += c.people; for (const r in c.res) t[r] = (t[r] || 0) + c.res[r]; } return t; }, w.run('ME'));
  const put = async (w, type, on = 'base') => {
    const i = w.call(spotFor, type, on), there = on === 'base' ? '' : w.call(k => ' on ' + WORLD[k].the, on);
    if (i < 0) throw new Error(`${w.name}: the game allows a ${type} nowhere${there || ' on their land'}`);
    await order(w, `build ${type}${there}`, { t: 'build', i, type }, (i, type, pid) => { const b = buildingAt(i); return !!b && b.type === type && owner[i] === pid + 1; }, [i, type, w.run('ME')]);
    return i;
  };
  const until = async (what, f, args, seconds) => {
    for (let s = 0; s < seconds; s += 2) { if (R.host.call(f, ...args)) return; await R.on(2); }
    throw new Error(`${what}: still not so after ${seconds} seconds of game time`);
  };
  const same = (chapter, last) => { for (const w of R.all) checkSane(w); R.compare(`after ${chapter}`); R.points.push({ after: chapter, ...peek(R.host), ...(last && { 'every field': fields(R.host) }) }); };
  const H = R.host, IN = H.run('({ ...IN })');
  const each = (f, ...a) => { for (const s of R.all) s.call(f, ...a); };       // (the same change on every screen)
  const fly = async (w, pad) => {
    // fuel comes by pipe from ice drills at the poles: filled here by hand instead, the same on every screen
    for (const s of R.all) s.call(i => { const b = buildingAt(i); b.rocket = { iron: CFG.rocket.iron, fuel: CFG.rocket.tank }; }, pad);
    await order(w, 'launch rocket', { t: 'pad', i: pad }, pid => game.flights.some(f => f.player === pid && !f.done && !f.ship), [w.run('ME')]);
    const n = R.host.call(pid => game.flights.filter(f => f.player === pid && !f.done && !f.ship).pop().n, w.run('ME'));
    await order(w, 'throttle', { t: 'throttle', id: n, v: 0.9 }, n => game.flights.find(f => f.n === n).throttle === 0.9, [n]);
    await order(w, 'engine', { t: 'engine', id: n, on: true }, n => { const f = game.flights.find(f => f.n === n); return f.engine && !f.landed && f.h > 0; }, [n], 2);
    w.act({ t: 'steer', v: 'f', id: n, k: IN.left }); await R.on(1); w.act({ t: 'steer', v: 'f', id: n, k: 0 }); await R.on(0.5);
    return n;
  };

  // ------------------------------------------------ the two players, with people and goods enough for anything
  await R.to(40);
  const G = await R.join('guest', PHONE);
  // (the guest taps a start well away from the host, or the host's people, sent out first, would close it in)
  const start = R.host.call(() => {
    const c = myCountries(0)[0], others = game.countries.filter(o => o.alive && o.tiles);
    let best = null, bs = -1;
    for (let d = 130; d <= 190; d += 10) for (let a = 0; a < 24; a++) {
      const x = Math.round(c.lx + Math.cos(a * Math.PI / 12) * d), y = Math.round(c.ly + Math.sin(a * Math.PI / 12) * d);
      if (!inb(x, y) || spawnFree(x, y, null) || landmass[idx(x, y)] !== landmass[idx(Math.round(c.lx), Math.round(c.ly))]) continue;
      const room = Math.min(...others.map(o => Math.hypot(o.lx - x, o.ly - y)));
      if (room > bs) { bs = room; best = { x, y }; }
    }
    return best;
  });
  await order(G, 'spawn', { t: 'spawn', ...start }, () => myCountries(1).length === 1);
  for (const w of [H, G]) {
    await order(w, 'cheat', { t: 'cheat', god: true, n: 60000 }, pid => isCheater(pid) && myCountries(pid).some(c => c.people > 30000), [w.run('ME')]);
    await order(w, 'name', { t: 'name', name: w.name + ' the first' }, (pid, n) => game.players[pid].name === n, [w.run('ME'), w.name + ' the first']);
  }
  // The cheat makes goods endless, which would hide every price. So it has done its work: what's left is the real rules, for
  // two players who have come far enough to unlock everything and have plenty in store. Set alike on both screens.
  const stock = () => { for (const s of R.all) s.call(() => { game.cheaters = []; for (const pid of [0, 1]) { game.peaks[pid] = 1e7; for (const c of myCountries(pid)) for (const r of CARGO_RES) c.res[r] = Math.max(c.res[r] || 0, 50000); } }); };
  stock();
  // (a truce until the last chapter: at war their mortars would blow up each other's reactors, and half the tour with them)
  await order(H, 'offer a truce', { t: 'truce', to: 'p1' }, () => game.offers.some(o => o.from === 0 && o.to === 1));
  await order(G, 'accept a truce', { t: 'truceAns', from: 0, yes: true }, () => inTruce('p0', 'p1'));
  await order(H, 'AI mood', { t: 'botmood', mood: 'peaceful' }, () => game.botMood === 'peaceful');
  // land: people sent out every way, so there's coast, rock and forest to build on
  for (const w of [H, G]) {
    const [x, y, tiles] = w.call(() => { const c = myCountries(ME)[0]; return [c.lx, c.ly, c.tiles]; });
    for (let a = 0; a < 8; a++) w.act({ t: 'push', x: Math.round(x + 70 * Math.cos(a * Math.PI / 4)), y: Math.round(y + 70 * Math.sin(a * Math.PI / 4)), pct: 12 });
    await R.on(20);
    if (!R.host.call((pid, n) => myCountries(pid).reduce((a, c) => a + c.tiles, 0) > n + 1000, w.run('ME'), tiles)) throw new Error(`${w.name}: sending people out took too little land: from ${tiles} tiles to ${R.host.call(pid => myCountries(pid).reduce((a, c) => a + c.tiles, 0), w.run('ME'))}`);
  }
  await order(H, 'send people', { t: 'push', ...H.call(() => { const i = frontier.values().next().value; return { x: i % W, y: (i / W) | 0 }; }), pct: 20 }, () => game.pushes.some(p => game.countries[p.country].player === 0));
  await order(H, 'stop sending', { t: 'halt' }, () => !game.pushes.some(p => game.countries[p.country].player === 0));
  same('setting out');
  return { R, H, G, IN, said, order, put, until, same, stock, each, fly };
}

async function tour() {
  const { R, H, G, IN, said, order, put, until, same, stock, each, fly } = await begin();

  // ------------------------------------------------ every building on the ground
  const H1 = {}, G1 = {};
  for (const type of ['settlement', 'station', 'port', 'burner', 'charcoal', 'solar', 'nuclear', 'cabin', 'camp', 'mortar', 'turret', 'airdef', 'silo', 'nuke', 'pad']) {
    H1[type] = await put(H, type);
    if (!['burner', 'charcoal', 'cabin', 'mortar', 'nuke'].includes(type)) G1[type] = await put(G, type);
  }
  await order(H, 'rig on a camp', { t: 'build', i: H1.camp, type: 'rig' }, i => buildingAt(i).type === 'rig', [H1.camp]);
  await order(H, 'upgrade city', { t: 'upgrade', i: H1.settlement }, i => buildingAt(i).up >= 1, [H1.settlement]);
  await order(G, 'upgrade city', { t: 'upgrade', i: G1.settlement }, i => buildingAt(i).up >= 1, [G1.settlement]);
  await order(H, 'upgrade city again', { t: 'upgrade', i: H1.settlement }, i => buildingAt(i).up >= 2, [H1.settlement]);
  await order(H, 'upgrade turret', { t: 'upgrade', i: H1.turret }, i => buildingAt(i).lvl >= 1, [H1.turret]);
  await order(H, 'demolish', { t: 'demolish', i: H1.burner }, i => !buildingAt(i), [H1.burner]);
  await order(G, 'demolish', { t: 'demolish', i: G1.station }, i => !buildingAt(i), [G1.station]);
  await order(G, 'demolish somebody else\'s (refused)', { t: 'demolish', i: H1.solar }, i => !!buildingAt(i), [H1.solar]);
  G1.station = await put(G, 'station');
  const paste = H.call(() => { for (const c of myCountries(ME)) for (let i = 0; i < N; i++) if (countryOf[i] === c.id && [0, 1, 2].every(k => !canBuild(i + k, 'solar'))) return i; return -1; });
  await order(H, 'paste', { t: 'paste', ...H.call(i => ({ x: i % W, y: (i / W) | 0 }), paste), items: [0, 1, 2].map(dx => ({ dx, dy: 0, type: 'solar' })) }, i => [0, 1, 2].filter(k => buildingAt(i + k) && buildingAt(i + k).type === 'solar').length >= 2, [paste]);
  same('building');

  // ------------------------------------------------ a truck and a boat, driven with the keys, and what they found
  for (const [w, depot, type, onIce] of [[H, H1.station, 'truck'], [G, G1.port, 'boat'], [H, H1.port, 'boat'], [G, G1.station, 'truck', true]]) {
    const pid = w.run('ME');
    await order(w, 'launch ' + type, { t: 'build', i: depot, type }, (pid, type) => game.expeditions.some(e => e.player === pid && e.kind === type && !e.done), [pid, type]);
    const id = R.host.call(pid => game.expeditions.find(e => e.player === pid && !e.done).id, pid);
    const where = () => R.host.call(id => { const e = game.expeditions.find(e => e.id === id); return [e.x, e.y]; }, id);
    const [x0, y0] = where();
    for (const k of [IN.up, IN.up | IN.left, IN.up, IN.up | IN.right, IN.up]) { w.call((id, k) => act({ t: 'steer', v: 'e', id, k }), id, k); await R.on(1.5); }
    w.act({ t: 'steer', v: 'e', id, k: 0 });
    const [x1, y1] = where();
    if (Math.hypot(x1 - x0, y1 - y0) < 1) throw new Error(`${w.name}'s ${type} did not move when driven`);
    said.push('drive ' + type);
    if (type === 'boat') w.act({ t: 'settle', id });     // (not the truck: so near home, the two lands would soon be one, with no supply line between them)
    await R.on(1);            // (lands if it can from here; a boat out at sea says no)
    if (onIce && !R.host.call(id => game.expeditions.some(e => e.id === id && !e.done), id)) throw new Error('The truck meant for the ice settled on the way: pick another seed in tools/check/tour.js');
    if (R.host.call(id => game.expeditions.some(e => e.id === id && !e.done), id)) {
      // out of reach of land: put it by a free shore, on every screen at once, and settle there
      const spot = R.host.call((kind, pid, onIce) => {
        for (let r = 30; r < 900; r += 7) for (let a = 0; a < 40; a++) {
          const c = myCountries(pid)[0], x = Math.round(c.lx + r * Math.cos(a / 6.4)), y = Math.round(c.ly + r * Math.sin(a / 6.4));
          if (x < 9 || y < 9 || x >= W - 9 || y >= DISK_H - 9) continue;
          if (onIce && biome[idx(x, y)] !== ICE) continue;
          let near = false;                                 // (well clear of home, for the same reason)
          for (let b = 0; b < 16 && !near; b++) for (const q of [15, 30, 45]) { const X = Math.round(x + q * Math.cos(b * Math.PI / 8)), Y = Math.round(y + q * Math.sin(b * Math.PI / 8)); if (inb(X, Y) && owner[idx(X, Y)] === pid + 1) near = true; }
          if (near) continue;
          const i = idx(x, y), free = j => isLand(j) && !owner[j];
          if (kind === 'boat' ? biome[i] === OCEAN && free(i + 1) && free(i + 3) : free(i)) return [x + 0.5, y + 0.5];
        }
        return null;
      }, type, pid, !!onIce);
      if (!spot) throw new Error('This seed has no free shore left for the boat: pick another seed in tools/check/tour.js');
      for (const s of R.all) s.call((id, x, y) => { const e = game.expeditions.find(e => e.id === id); e.x = x; e.y = y; e.vx = e.vy = 0; e.trail.push([x, y]); }, id, ...spot);
      await order(w, 'settle ' + type, { t: 'settle', id }, id => !game.expeditions.some(e => e.id === id && !e.done), [id]);
    }
    said.push('settle ' + type);
  }
  G1.drill = await put(G, 'drill');
  // a bridge, from any shore of theirs to free land across the water
  const span = H.call(() => {
    for (let i = 0; i < W * DISK_H; i++) if (owner[i] === ME + 1 && isCoastal(i)) for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) for (let d = 2; d < 14; d++) {
      const x = i % W + dx * d, y = ((i / W) | 0) + dy * d;
      if (!inb(x, y)) break;
      const j = idx(x, y), p = isLand(j) && bridgePlan(i, j);
      if (p && !p.why && p.b >= 0) return [i, j];
    }
    return null;
  });
  if (!span) throw new Error('This seed has nowhere for a bridge: pick another seed in tools/check/tour.js');
  await order(H, 'bridge', { t: 'bridge', s: span[0], i: span[1] }, () => game.bridges.length === 1);
  await R.on(20);                                         // (trains and ships set off)
  // short of wood: with a supply line, the order waits for goods, until it is cancelled
  const [poor, free] = H.call(() => {
    for (const L of game.links) for (const e of [L.a, L.b]) {
      const c = countryAt(e);
      if (c && c.player === ME) for (let i = 0; i < N; i++) if (countryOf[i] === c.id && !canBuild(i, 'station')) return [c.id, i];
    }
    return [];
  });
  if (poor === undefined) throw new Error('No train or ship runs between the host\'s countries: stations, harbors or their lines are broken');
  for (const s of R.all) s.call(c => { game.countries[c].res.wood = 0; }, poor);
  await order(H, 'order a station without wood', { t: 'build', i: free, type: 'station' }, (c, i) => !buildingAt(i) && !!game.countries[c].orders, [poor, free], 0.1);
  await order(H, 'cancel waiting goods', { t: 'clearOrders', c: poor }, c => !game.countries[c].orders, [poor], 0.1);
  stock();
  same('travelling');

  // ------------------------------------------------ war
  const foe = H.call(() => game.players.findIndex((p, k) => k > 1 && p && myCountries(k).length));
  await order(H, 'declare war', { t: 'war', to: 'p' + foe }, f => !!game.pwar[tkey('p0', 'p' + f)], [foe]);
  await order(H, 'add an AI player', { t: 'addbot', skill: 4 }, () => game.bots.length === 7);
  // aim at the nearest thing of somebody else's within reach of each silo
  const target = (w, from, kind) => w.call((from, kind) => {
    const fx = from % W, fy = (from / W) | 0, range = CFG.weapons[kind].range;
    let best = null, bd = Infinity;
    for (const b of game.buildings) {
      if (owner[b.i] < 3 || onMoon(b.i)) continue;
      const x = b.i % W, y = (b.i / W) | 0, d = Math.hypot(x - fx, y - fy);
      if (d < bd && d > 30 && !truceInBlast(x, y, kind, 'p' + ME)) { bd = d; best = [x, y]; }
    }
    if (best && bd <= range) return best;
    for (const f of [0.6, 0.95, 0.8, 0.4]) for (let a = 0; a < 16; a++) {   // (nothing there: any spot that isn't the other player's, whom a truce protects, or its own)
      const x = Math.round(fx + Math.cos(Math.PI / 2 + a * Math.PI / 8) * range * f), y = Math.round(fy + Math.sin(Math.PI / 2 + a * Math.PI / 8) * range * f);
      if (inb(x, y) && y < DISK_H - 5 && !truceInBlast(x, y, kind, 'p' + ME) && owner[idx(x, y)] !== ME + 1) return [x, y];
    }
    return [fx, Math.min(DISK_H - 5, fy + Math.floor(range * 0.6))];
  }, from, kind);
  for (const [w, i, kind] of [[H, H1.silo, 'missile'], [G, G1.silo, 'missile'], [H, H1.nuke, 'nuke']]) {
    const [x, y] = target(w, i, kind), n = R.host.run('game.buildings.reduce((a, b) => a + (b.shots || 0), 0)');
    await order(w, 'fire ' + kind, { t: 'fire', x, y, w: kind }, n => game.missiles.length > 0 && game.buildings.reduce((a, b) => a + (b.shots || 0), 0) > n, [n], 0.2);
    await until(`${w.name}'s ${kind} landing`, () => !game.missiles.length, [], 60);
  }
  if (!H.run('(game.nuked || []).length')) throw new Error('A nuclear bomb landed and left no wasteland');
  same('war', true);

  // ------------------------------------------------ the Moon. Flying there by hand takes a pilot, so once a rocket is off its
  // pad both screens lift it over the Moon at the same step; everything else is the real thing
  await until('a rocket on the pad', i => canFly(buildingAt(i)) || buildingAt(i).rocket && canFly(buildingAt(i)), [H1.pad], 10).catch(() => {});
  await order(H, 'pause pad', { t: 'padpause', i: H1.pad }, i => !!buildingAt(i).paused, [H1.pad]);
  await order(H, 'resume pad', { t: 'padpause', i: H1.pad }, i => !buildingAt(i).paused, [H1.pad]);
  const overMoon = (n, dx, dy) => { for (const s of R.all) s.call((n, dx, dy) => { const f = game.flights.find(f => f.n === n); Object.assign(f, { over: MOON.num, h: 8, vh: 0, gx: MOON.gx + dx, gy: MOON.gy + dy, gvx: 0.2, gvy: 0, engine: false, left: true }); }, n, dx, dy); };
  const helium = H.call(() => { const d = deposits.filter(d => d.type === 'helium' && d.tiles.length && onMoon(d.tiles[0])).map(d => [Math.round(d.cx - MOON.gx), Math.round(d.cy - MOON.gy)]); return d.sort((a, b) => Math.hypot(...a) - Math.hypot(...b)); });
  for (const [w, pad, [dx, dy]] of [[H, H1.pad, helium[0]], [G, G1.pad, helium[helium.length - 1]]]) {
    const n = await fly(w, pad);
    overMoon(n, dx + 3, dy); await R.on(0.5);
    await order(w, 'settle the Moon', { t: 'settlehere', id: n }, pid => landedOn('moon', pid) && myCountries(pid).some(c => onMoon(idx(Math.floor(c.lx), Math.floor(c.ly)))), [w.run('ME')], 1);
  }
  // people for the colony, then land on the Moon for the star dock's big clear patch
  for (const s of R.all) s.call(() => { for (const pid of [0, 1]) for (const c of myCountries(pid)) if (onMoon(idx(Math.floor(c.lx), Math.floor(c.ly)))) c.people += 3000; });
  stock();
  for (let k = 0; k < 3; k++) {
    const [x, y] = H.call(() => { const c = myCountries(ME).find(c => onMoon(idx(Math.floor(c.lx), Math.floor(c.ly)))); return [Math.round(c.lx), Math.round(c.ly)]; });
    for (const [dx, dy] of [[25, 0], [-25, 0], [0, 25], [0, -25]]) H.act({ t: 'push', x: x + dx, y: y + dy, pct: 20 });
    await R.on(6);
  }
  for (const type of ['settlement', 'solar', 'nuclear', 'extractor', 'rig', 'fusion', 'dock', 'drill', 'silo', 'turret']) if (H.call(spotFor, type, 'moon') >= 0 || !['rig', 'drill'].includes(type)) H1['moon ' + type] = await put(H, type, 'moon');
  H1.fusion = await put(H, 'fusion');                     // (and on the ground, now that they have been to the Moon)
  G1['moon extractor'] = await put(G, 'extractor', 'moon');
  await order(H, 'upgrade Moon city', { t: 'upgrade', i: H1['moon settlement'] }, i => buildingAt(i).up >= 1, [H1['moon settlement']]);
  await order(H, 'shuttle pad to rockets', { t: 'ferry', i: H1.pad, on: false }, i => !!buildingAt(i).launch, [H1.pad]);
  await order(H, 'shuttle pad to supplies', { t: 'ferry', i: H1.pad, on: true }, i => !buildingAt(i).launch, [H1.pad]);
  await R.on(10);
  same('the Moon');

  // ------------------------------------------------ a warship, its laser, and the shot that answers it
  const dock = H1['moon dock'];
  await order(H, 'build a warship', { t: 'dock', i: dock, a: 'build' }, i => !!buildingAt(i).ship, [dock]);
  await order(H, 'pause the dock', { t: 'dock', i: dock, a: 'pause' }, i => !!buildingAt(i).paused, [dock]);
  await order(H, 'resume the dock', { t: 'dock', i: dock, a: 'pause' }, i => !buildingAt(i).paused, [dock]);
  await R.on(5);
  if (!H.call(i => buildingAt(i).ship.built > 0, dock)) throw new Error('The star dock builds nothing with power and goods at hand: ' + JSON.stringify(H.call(i => buildingAt(i), dock)));
  await until('the warship', i => buildingAt(i).ship.built >= 1, [dock], 200);
  for (const s of R.all) s.call(i => { buildingAt(i).ship.fuel = CFG.warship.tank; }, dock);
  await order(H, 'launch the warship', { t: 'dock', i: dock, a: 'launch' }, () => game.flights.some(f => f.ship));
  const ship = H.run('game.flights.find(f => f.ship).n');
  await order(H, 'warship engine', { t: 'engine', id: ship, on: true }, n => !game.flights.find(f => f.n === n).landed, [ship], 1.5);
  // into low orbit, and burn the guest's land
  await order(G, 'break a truce', { t: 'untruce', to: 'p0' }, () => !inTruce('p0', 'p1') && !!game.pwar[tkey("p0", "p1")]);
  // (at the guest's land, but clear of their buildings: the silo is needed below)
  const prey = H.call(() => {
    const at = game.buildings.filter(b => owner[b.i] === 2);
    let best = null, bd = -1;
    for (let i = 0; i < W * DISK_H; i++) {
      if (owner[i] !== 2) continue;
      const x = i % W, y = (i / W) | 0, d = Math.min(...at.map(b => Math.hypot(b.i % W - x - 10, ((b.i / W) | 0) - y)));
      if (d > bd) { bd = d; best = [x + 0.5, y + 0.5]; }
    }
    return best;
  });
  for (const s of R.all) s.call((n, x, y) => { const f = game.flights.find(f => f.n === n); Object.assign(f, { over: 0, x: DISK.cx + DISK.R + 60, y: DISK.cy, vx: 0, vy: 0, engine: false, left: true, h: 0, vh: 0 }); }, ship, ...prey);
  const fuel = H.call(n => game.flights.find(f => f.n === n).fuel, ship);
  await order(H, 'laser', { t: 'laser', id: ship, on: true, x: prey[0], y: prey[1] }, (n, fuel) => { const f = game.flights.find(f => f.n === n); return f.las && f.las.on && f.fuel < fuel; }, [ship, fuel], 1.5);
  H.act({ t: 'laser', id: ship, on: true, x: prey[0] + 20, y: prey[1] }); await R.on(2);
  await order(H, 'laser off', { t: 'laser', id: ship, on: false }, n => !game.flights.find(f => f.n === n).las.on, [ship]);
  // over the Moon again and into its dock
  const [dx, dy] = H.call(i => [i % W + 0.5 - MOON.gx, ((i / W) | 0) + 0.5 - MOON.gy], dock);
  overMoon(ship, dx + 4, dy); await R.on(0.2);
  await order(H, 'dock the warship', { t: 'shipdock', id: ship }, (i, n) => !!buildingAt(i).ship && !game.flights.some(f => f.n === n && !f.done), [dock, ship]);
  for (const s of R.all) s.call(i => { buildingAt(i).ship.fuel = CFG.warship.tank; }, dock);
  await order(H, 'launch it again', { t: 'dock', i: dock, a: 'launch' }, () => game.flights.some(f => f.ship && !f.done));
  const again = H.run('game.flights.find(f => f.ship && !f.done).n');
  // low over the guest's silo, which shoots at it
  for (const s of R.all) s.call((n, i) => { const f = game.flights.find(f => f.n === n); Object.assign(f, { over: FLY_HOME, x: i % W + 20, y: ((i / W) | 0) + 0.5, h: 25, vx: 0, vy: 0, vh: 0, landed: false, left: true, engine: false }); }, again, G1.silo);
  await order(G, 'fire at a warship', { t: 'fire', ship: again, w: 'missile', x: 0, y: 0 }, n => game.missiles.some(m => m.ship === n), [again], 0.2);
  // save this very moment (a shot and a warship in the air, the Moon settled, a war on), load it and carry on
  const { text: save, points: loaded } = await saveAndLoad(H);
  R.points.push(...loaded);
  await R.on(25);
  same('the warship', true);
  // ------------------------------------------------ every card, menu and view, on the computer and on the phone: looking must not touch the world
  for (const w of R.all) await screens(w, () => R.pass());
  await R.on(1);
  same('looking around');

  // ------------------------------------------------ what rarely happens by itself: hits out in space, a city razed, a player wiped out
  const keep = H.run('CFG.warship.tank');
  // two warships, one of them handed to the guest, for the laser to burn
  const ships = [];
  for (const nth of ['one more warship', 'and another']) {
    await order(H, 'build ' + nth, { t: 'dock', i: dock, a: 'build' }, i => !!buildingAt(i).ship, [dock]);
    each((i, tank) => { Object.assign(buildingAt(i).ship, { built: 1, fuel: tank }); }, dock, keep); await R.on(0.5);
    const before = H.call(() => game.flights.map(f => f.n));
    await order(H, 'launch ' + nth, { t: 'dock', i: dock, a: 'launch' }, b => game.flights.some(f => f.ship && !b.includes(f.n)), [before], 0.2);
    ships.push(H.call(b => game.flights.find(f => f.ship && !b.includes(f.n)).n, before));
    each((n, k) => { Object.assign(game.flights.find(f => f.n === n), { over: 0, x: DISK.cx + DISK.R + 90 + 40 * k, y: DISK.cy, vx: 0, vy: 0, engine: false, landed: false, left: true, h: 0, vh: 0 }); }, ships.at(-1), ships.length);
  }
  const [gun, second] = ships;
  each((n, m) => { const f = game.flights.find(f => f.n === n), g = game.flights.find(f => f.n === m); Object.assign(g, { player: 1, over: 0, x: f.x + 40, y: f.y, vx: f.vx, vy: f.vy, engine: false, landed: false, left: true, h: 0, vh: 0, hp: 1 }); }, gun, second);
  await order(H, 'laser a warship', { t: 'laser', id: gun, on: true, ship: second }, n => { const g = game.flights.find(f => f.n === n); return !g || g.done || g.hp < 1; }, [second], 1);
  await order(H, 'laser off again', { t: 'laser', id: gun, on: false }, n => !game.flights.find(f => f.n === n).las.on, [gun]);
  // (only a silo near the rim can reach space, and whether the host has land there is up to the seed: so theirs reach further for now)
  const range = H.run('CFG.weapons.missile.range');
  each(() => { CFG.weapons.missile.range = 3000; });
  // shots into space, set on course just short of what they are to hit
  for (const [what, aim] of [['the Moon', 'placeAt(MOON, game.time)'], ['the Sun', '(([x, y]) => ({ x, y }))(sunPos())'], ['a warship', `game.flights.find(f => f.n === ${second})`]]) {
    if (what === 'a warship') each((n, m) => { const g = game.flights.find(f => f.n === m); g.hp = 1; g.player = 1; }, gun, second);
    each(() => { for (const b of game.buildings) if (b.type === 'silo') b.ready = 0; });
    await order(H, 'fire at ' + what, { t: 'fire', sp: 1, w: 'missile', ...H.call(() => ({ x: DISK.cx + DISK.R * 1.4, y: DISK.cy })) }, () => game.spaceShots.length > 0, [], 0.1);
    for (const s of R.all) s.run(`{ const m = game.spaceShots.at(-1), T = ${aim}, r = ${what === 'the Moon' ? 'MOON.r' : what === 'the Sun' ? 'SUN.r' : 0}; delete m.goal; Object.assign(m, { x0: T.x - r - 8, y0: T.y, dx: 1, dy: 0, d1: 0, age: 0, s: 0 }); }`);
    await until(`the shot at ${what} landing`, () => !game.spaceShots.length, [], 10);
  }
  // a city worn down to its last, then hit: it falls to ruins
  const city = H.call(from => game.buildings.filter(b => b.type === 'settlement' && owner[b.i] === 2 && !onMoon(b.i)).map(b => b.i).sort((a, b) => Math.hypot(a % W - from % W, (a - from) / W) - Math.hypot(b % W - from % W, (b - from) / W))[0], H1.silo);
  each(i => { buildingAt(i).harm = 0.9999; for (const b of game.buildings) { if (b.type === 'silo') b.ready = 0; if (b.type === 'airdef') b.ready = game.time + 100; } }, city);
  await order(H, 'fire at a worn city', { t: 'fire', ...H.call(i => ({ x: i % W, y: (i / W) | 0 }), city), w: 'missile' }, () => game.missiles.length > 0, [], 0.1);
  each(r => { CFG.weapons.missile.range = r; }, range);
  await until('a city in ruins', i => !buildingAt(i) || buildingAt(i).type === 'ruin', [city], 200);
  // the guest's last cities gone: out of the game, by the game's own rule; then a fresh start
  each(() => { for (const b of [...game.buildings]) if (b.type === 'settlement' && owner[b.i] === 2) ruinCity(b); });
  await R.on(1);
  if (H.call(() => myCountries(1).length)) throw new Error('A player without a single city is still in the game');
  await order(G, 'start again', { t: 'rejoin' }, () => myCountries(1).length === 1);
  await R.on(5);
  same('the end of a player', true);
  // anything the game has that this tour never made: said, not failed, so that adding an item to the game doesn't stop anyone
  const made = new Set(said.map(t => t.split(' ')).filter(t => ['build', 'launch', 'rig', 'bridge', 'paste'].includes(t[0])).map(t => ['rig', 'bridge'].includes(t[0]) ? t[0] : t[1]));
  const never = H.run('Object.keys(CFG.buildings).join()').split(',').filter(t => !made.has(t) && t !== 'ruin');
  return { points: R.points, save, notes: never.length ? [`the tour never builds: ${never.join(', ')} (add to tools/check/tour.js)`] : [] };
}
// A world too far to fly to by hand: both players send a rocket there at the same time, settle and build everything that goes
// there. Each such world is a part of its own, beside the tour, so that the check takes no longer. `landed`: where they must have
// landed on first; `not`: what can't be built there; `city`: what its city becomes in the end.
const aries = () => farTrip('aries', { landed: ['moon'], not: ['dock', 'burner', 'charcoal', 'cabin', 'camp', 'port'], city: 'Ariopolis' });
// Zeus's three moons: the whole journey to Athena, and from there short hops to its sisters (neither has ice, so no drill)
const zeus = () => farTrip('athena', { landed: ['moon', 'aries', 'vulcan'], not: ['dock', 'burner', 'charcoal', 'cabin', 'camp', 'port'], city: 'Athena Metropolis',
  sisters: [{ key: 'hermes', city: 'Hermes Metropolis' }, { key: 'hephaestus', city: 'Hephaestus Metropolis' }] });
// Poseidon's: the same journey, the longest there is. Any one of Zeus's moons opens the way
const poseidon = () => farTrip('triton', { landed: ['moon', 'aries', 'vulcan', 'hermes'], not: ['dock', 'burner', 'charcoal', 'cabin', 'camp', 'port'], city: 'Triton Metropolis',
  sisters: [{ key: 'amphitrite', city: 'Amphitrite Metropolis' }] });
const vulcan = () => farTrip('vulcan', { landed: ['moon', 'aries'], not: ['dock', 'burner', 'charcoal', 'cabin', 'camp', 'port', 'drill'], city: 'Vulcanopolis' });
async function farTrip(key, { landed, not, city, sisters = [] }) {
  const { R, H, G, order, put, until, same, stock, each, fly } = await begin();
  const H1 = { pad: await put(H, 'pad') }, G1 = { pad: await put(G, 'pad') };
  const out = {}, main = key, from = { host: H1.pad, guest: G1.pad }, far = H.call(k => { const w = WORLD[k]; return { name: w.name, num: w.num, x: w.gx, y: w.gy, r: w.r, fuel: makesFuel(w), before: [].concat(w.sheet.needs.landedOn).map(k => WORLD[k].the).join(' or ') }; }, key), there = far.name;
  for (const w of [H, G]) {
    const n = out[w.name] = await fly(w, from[w.name]);
    await order(w, 'cruise from the air (refused)', { t: 'cruise', id: n, to: far.num }, n => !game.flights.find(f => f.n === n).trip, [n]);
    each((n, k) => { Object.assign(game.flights.find(f => f.n === n), { over: 0, x: DISK.cx - DISK.R - 300 - 60 * k, y: DISK.cy, vx: -20, vy: 0, engine: false, left: true, h: 0, vh: 0, fuel: 0 }); }, n, w === H ? 0 : 1);
  }
  await order(H, `cruise to ${there} before ${far.before} (refused)`, { t: 'cruise', id: out.host, to: far.num }, n => !game.flights.find(f => f.n === n).trip, [out.host]);
  each(ks => { for (const pid of [0, 1]) for (const k of ks) (game.landed[pid] = game.landed[pid] || {})[k] = 1; }, landed);
  for (const w of [H, G]) await order(w, 'cruise to ' + there, { t: 'cruise', id: out[w.name], to: far.num }, (n, to) => { const f = game.flights.find(f => f.n === n); return f.trip && f.trip.to === to; }, [out[w.name], far.num]);
  await R.on(45);
  same('halfway to ' + there);
  const { points: midway } = await saveAndLoad(H);                // (saved and loaded out there, and the rest of the way flown)
  R.points.push(...midway);
  each(() => { for (const f of game.flights) if (f.trip && f.trip.dur > 100) f.trip.t0 = game.time + 45 - f.trip.dur; });   // (a long way: skip most of what is left)
  await until('in orbit round ' + there, (a, b) => [a, b].every(n => game.flights.find(f => f.n === n).hold), [out.host, out.guest], 60);
  // the host goes where the game suggests; the guest to the helium-3 farthest from there
  const first = H.call(n => { const f = game.flights.find(f => f.n === n); return firstSpot(f, holdWorld(f)); }, out.host);
  const gas = H.call((k, x, y) => { const w = WORLD[k]; return deposits.slice(w.dep0, w.dep1).filter(d => d.type === 'helium' && d.tiles.length > 4).map(d => [d.cx + 0.5, d.cy + 0.5]).sort((a, b) => Math.hypot(b[0] - x, b[1] - y) - Math.hypot(a[0] - x, a[1] - y))[0]; }, key, ...first);
  await order(G, 'go down with the other\'s rocket (refused)', { t: 'descend', id: out.host, x: gas[0], y: gas[1] }, n => !!game.flights.find(f => f.n === n).hold, [out.host]);
  for (const [w, [x, y]] of [[H, first], [G, gas]]) await order(w, 'go down to ' + there, { t: 'descend', id: out[w.name], x, y }, n => !!game.flights.find(f => f.n === n).trip, [out[w.name]]);
  await until('slow enough to settle', (a, b) => [a, b].every(n => canSettleHere(game.flights.find(f => f.n === n))), [out.host, out.guest], 30);
  for (const w of [H, G]) await order(w, 'settle ' + there, { t: 'settlehere', id: out[w.name] }, (pid, k) => landedOn(k, pid) && myCountries(pid).some(c => countryWorld(c).key === k), [w.run('ME'), key], 1);
  each(k => { for (const c of game.countries) if (c.alive && c.tiles && countryWorld(c).key === k) c.people += 20000; }, key);
  stock();
  for (let k = 0; k < 3; k++) {
    const [x, y] = H.call(k => { const c = myCountries(ME).find(c => countryWorld(c).key === k); return [Math.round(c.lx), Math.round(c.ly)]; }, key);
    for (const [dx, dy] of [[35, 0], [-35, 0], [0, 35], [0, -35]]) H.act({ t: 'push', x: x + dx, y: y + dy, pct: 15 });
    G.act({ t: 'push', x: Math.round(gas[0]), y: Math.round(gas[1]), pct: 20 });
    await R.on(5);
  }
  // where fuel is made, the colony needs some ice for a drill: if its land missed every patch, it pushes to the nearest
  for (let k = 0; k < 4 && far.fuel && !not.includes('drill') && H.call(spotFor, 'drill', key) < 0; k++) {
    const ice = H.call(k => { const w = WORLD[k], c = myCountries(ME).find(c => countryWorld(c).key === k); return deposits.slice(w.dep0, w.dep1).filter(d => d.type === 'ice').map(d => [d.cx, d.cy]).sort((a, b) => Math.hypot(a[0] - c.lx, a[1] - c.ly) - Math.hypot(b[0] - c.lx, b[1] - c.ly))[0]; }, key);
    if (!ice) break;
    H.act({ t: 'push', x: ice[0], y: ice[1], pct: 30 });
    await R.on(5);
  }
  await buildAll(H, key, not, H1);
  await put(G, 'extractor', key);
  await growCity(H, key, H1['far settlement'], city);
  // supplies: the shuttle from the pad the rocket left, and one sent back the other way by choice
  const farPad = H1['far pad'], goes = (a, b) => game.links.some(L => L.kind === 'rocket' && L.a === a && L.b === b);
  if (far.fuel) await order(H, 'choose where a pad\'s shuttle goes', { t: 'shuttle', i: farPad, to: H1.pad }, goes, [farPad, H1.pad]);
  else await order(H, 'a shuttle from a pad with no fuel (refused)', { t: 'shuttle', i: farPad, to: H1.pad }, (a, b) => !game.links.some(L => L.kind === 'rocket' && L.a === a), [farPad, H1.pad]);
  // (it has run out of iron there)
  const hungry = H1['far settlement'];
  each(i => { countryAt(i).res.iron = 0; }, hungry);
  each(ps => { for (const i of ps) { const b = buildingAt(i); b.launch = false; b.rocket = { iron: CFG.rocket.iron, fuel: CFG.rocket.tank }; } }, far.fuel ? [farPad, H1.pad] : [H1.pad]);
  const pads = far.fuel ? [farPad, H1.pad] : [H1.pad];
  await until('the shuttles on their way', (ps, k) => ps.every(i => game.links.some(L => L.a === i && worldOf(L.a) !== worldOf(L.b) && [L.a, L.b].some(i => worldOf(i).key === k) && L.t > 0)), [pads, key], 10);
  if (!H.call((i, k) => game.links.some(L => L.a === i && worldOf(L.a) !== worldOf(L.b) && [L.a, L.b].some(i => worldOf(i).key === k) && L.cargo && L.cargo.iron > 0), H1.pad, key)) throw new Error(`The shuttle to ${there} carries no iron, though it has run out there`);
  each((ps, k) => { for (const L of game.links) if (ps.includes(L.a) && worldOf(L.a) !== worldOf(L.b) && [L.a, L.b].some(i => worldOf(i).key === k)) L.t = 0.99; }, pads, key);   // (the rest of their three minutes)
  await until('the shuttles arriving', (ps, k) => ps.every(i => game.links.some(L => L.a === i && worldOf(L.a) !== worldOf(L.b) && [L.a, L.b].some(i => worldOf(i).key === k) && L.dir < 0)), [pads, key], 10);
  if (!(H.call(i => countryAt(i).res.iron, hungry) > 0)) throw new Error(`The shuttle brought ${there} no iron`);
  // no shot from home gets there, and a shot fired there stays there
  const shots = H.run('game.spaceShots.length');
  await order(H, `fire at ${there} (refused)`, { t: 'fire', sp: 1, w: 'missile', x: far.x, y: far.y }, n => game.spaceShots.length === n, [shots], 0.1);
  // up again: from the ground to its orbit, and home
  let up;
  if (far.fuel) {
    each(i => { buildingAt(i).launch = true; game.links = game.links.filter(L => L.a !== i); buildingAt(i).rocket = { iron: CFG.rocket.iron, fuel: CFG.rocket.tank }; }, farPad);
    await order(H, 'launch from ' + there, { t: 'pad', i: farPad }, (pid, k) => game.flights.some(f => f.player === pid && f.over === k), [0, far.num]);
    up = H.call(k => game.flights.find(f => f.player === 0 && f.over === k && !f.done).n, far.num);
  } else {                                         // (no rocket is built there: one that came from home, with the fuel it has left)
    if (H.call(i => !!buildingAt(i).rocket, farPad)) throw new Error(`A pad on ${there} builds a rocket, though no fuel can be made there`);
    if (H.call(k => !!WORLD[k].sheet.ground.lava, key)) await onLava();
    up = await arriveIn(H, H.run('CR().leave') + 10);
    const [x, y] = H.call(k => { const c = myCountries(ME).find(c => countryWorld(c).key === k); return [c.lx + 2, c.ly + 2]; }, key);
    await order(H, 'go down to your own colony', { t: 'descend', id: up, x, y }, n => !!game.flights.find(f => f.n === n).trip, [up]);
    await until('slow enough to land', n => canSettleHere(game.flights.find(f => f.n === n)), [up], 30);
    await order(H, 'land at your own colony', { t: 'settlehere', id: up }, n => { const f = game.flights.find(f => f.n === n); return !!f && f.landed && !f.done; }, [up], 1);
  }
  await order(H, 'engine on ' + there, { t: 'engine', id: up, on: true }, n => !game.flights.find(f => f.n === n).landed, [up], 2);
  await until(`a rocket from ${there} in its orbit`, n => !!game.flights.find(f => f.n === n).hold, [up], 60);
  await order(H, 'cruise home', { t: 'cruise', id: up, to: 1 }, n => !!game.flights.find(f => f.n === n).trip, [up]);
  for (const w of R.all) await farScreens(w, () => R.pass(), key);
  const { points: settled } = await saveAndLoad(H);
  R.points.push(...settled);
  await R.on(5);
  same(there, true);
  for (const s of sisters) await visit(s);
  if (sisters.length) R.points.push(...(await saveAndLoad(H)).points);     // (with colonies on all of them)
  return { points: R.points };

  // every building allowed there, and none of the others
  async function buildAll(w, key, not, built) {
    for (const type of not) if (w.call(spotFor, type, key) >= 0) throw new Error(`The game allows a ${type} on ${w.call(k => WORLD[k].name, key)}`);
    for (const type of ['settlement', 'solar', 'nuclear', 'fusion', 'rig', 'drill', 'station', 'turret', 'mortar', 'airdef', 'silo', 'nuke', 'pad'].filter(t => !not.includes(t))) { stock(); built['far ' + type] = await put(w, type, key); }
  }
  // its city, all the way up
  async function growCity(w, key, town, city) {
    const there = w.call(k => WORLD[k].name, key), top = w.call(i => topLevelAt(i), town);
    for (let lvl = w.call(i => cityLevel(buildingAt(i)), town) + 1; lvl <= top; lvl++) {
      stock(); await R.on(1);
      await order(w, `upgrade ${there} city to level ${lvl}`, { t: 'upgrade', i: town }, (i, l) => cityLevel(buildingAt(i)) === l, [town, lvl]);
    }
    if (w.call(i => levelName(cityLevel(buildingAt(i)), i), town) !== city) throw new Error(`The last level of a city on ${there} is not ${city}`);
  }
  // a moon beside the first: a short hop from its orbit, a colony with all that is allowed there, and a shuttle between the two moons
  // that takes iron over and brings back what is mined there (nothing can leave by itself where there is no fuel)
  async function visit({ key, city }) {
    const w = H.call(k => { const w = WORLD[k]; return { name: w.name, num: w.num, fuel: makesFuel(w) }; }, key), built = {}, hop = H.run('CR().near');
    const n = await arriveIn(H, 100);
    await order(H, `hop to ${w.name}`, { t: 'cruise', id: n, to: w.num }, (n, to, dur) => { const T = game.flights.find(f => f.n === n).trip; return T && T.to === to && T.dur === dur; }, [n, w.num, hop]);
    await until('in orbit round ' + w.name, (n, k) => { const f = game.flights.find(f => f.n === n); return f.hold && f.hold[0] === k; }, [n, w.num], hop + 4);
    const [x, y] = H.call(n => { const f = game.flights.find(f => f.n === n); return firstSpot(f, holdWorld(f)); }, n);
    await order(H, 'go down to ' + w.name, { t: 'descend', id: n, x, y }, n => !!game.flights.find(f => f.n === n).trip, [n]);
    await until('slow enough to settle', n => canSettleHere(game.flights.find(f => f.n === n)), [n], 30);
    await order(H, 'settle ' + w.name, { t: 'settlehere', id: n }, k => landedOn(k, 0) && myCountries(0).some(c => countryWorld(c).key === k), [key], 1);
    each(k => { for (const c of game.countries) if (c.alive && c.tiles && countryWorld(c).key === k) c.people += 20000; }, key);
    stock();
    for (let k = 0; k < 3; k++) {
      for (const [dx, dy] of [[35, 0], [-35, 0], [0, 35], [0, -35]]) H.act({ t: 'push', x: Math.round(x) + dx, y: Math.round(y) + dy, pct: 15 });
      await R.on(5);
    }
    await buildAll(H, key, w.fuel ? not : [...not, 'drill'], built);
    await growCity(H, key, built['far settlement'], city);
    const stop = (i, k) => H.call((i, k) => shuttleStops(buildingAt(i)).find(s => countryWorld(s.C).key === k).i, i, k), pad = stop(farPad, key), goods = H.call((i, k) => ['iron', 'uranium'].find(r => WORLD[k].sheet.ores[r]), pad, key);
    if (w.fuel) await order(H, `a shuttle from ${w.name}`, { t: 'shuttle', i: pad, to: stop(pad, main) }, goes, [pad, stop(pad, main)]);
    else await order(H, 'a shuttle from a pad with no fuel (refused)', { t: 'shuttle', i: pad, to: farPad }, a => !game.links.some(L => L.kind === 'rocket' && L.a === a), [pad]);
    await order(H, `choose ${w.name} for the shuttle`, { t: 'shuttle', i: farPad, to: pad }, goes, [farPad, pad]);
    // (the first moon is out of what this one mines)
    each((i, a, r) => { countryAt(i).res[r] = 0; const b = buildingAt(i); b.launch = false; b.rocket = { iron: CFG.rocket.iron, fuel: CFG.rocket.tank }; countryAt(a).res[r] = 50000; }, farPad, pad, goods);
    await until('the shuttle between the moons on its way', (a, b) => game.links.some(L => L.a === a && L.b === b && L.t > 0), [farPad, pad], 10);
    if (H.call((a, b) => Math.round(1 / linkSpeed(game.links.find(L => L.a === a && L.b === b))), farPad, pad) !== H.run('HOME.supplies.trip')) throw new Error(`A shuttle from ${there} to ${w.name} does not take the short way`);
    each((a, b) => { game.links.find(L => L.a === a && L.b === b).t = 0.99; }, farPad, pad);
    await until('the shuttle turning back', (a, b) => game.links.some(L => L.a === a && L.b === b && L.dir < 0), [farPad, pad], 10);
    if (!H.call((a, b, r) => game.links.some(L => L.a === a && L.b === b && L.cargo && L.cargo[r] > 0), farPad, pad, goods)) throw new Error(`The shuttle brings no ${goods} back from ${w.name}`);
    await farScreens(H, () => R.pass(), key);
    await R.on(5);                                 // (the guest catches up: only one screen was drawn)
    same(w.name, true);
  }

  // a rocket of player w's from home, put in orbit there with `fuel` left
  async function arriveIn(w, fuel) {
    each(i => { buildingAt(i).launch = true; game.links = game.links.filter(L => L.a !== i); }, from[w.name]);
    const n = await fly(w, from[w.name]);
    each((n, k, fuel) => { Object.assign(game.flights.find(f => f.n === n), { hold: [k, 0], over: 0, landed: false, left: true, engine: false, h: 0, vh: 0, vx: 0, vy: 0, fuel }); }, n, far.num, fuel);
    await R.on(1);
    return n;
  }
  // lava: nobody can hold it, build on it or be sent down onto it, and a rocket that comes down on it is lost
  async function onLava() {
    const hot = H.call(k => { const w = WORLD[k]; for (const t of w.tiles) for (const d of [1, -1, W, -W]) if (Math.hypot(t % W - w.gx, ((t / W) | 0) - w.gy) < w.r - 20 && biome[t + d] === LAVA && [1, 2, 3, 4, 5, 6].every(n => biome[t + d * n] === LAVA)) return t + d * 3; }, key);
    const [x, y] = H.call(i => tileCenter(i), hot);
    for (const s of R.all) if (s.call(() => owner.some((o, i) => o && biome[i] === LAVA) || game.buildings.some(b => biome[b.i] === LAVA))) throw new Error('Somebody holds lava');
    await order(G, 'push onto lava (refused)', { t: 'push', x: Math.floor(x), y: Math.floor(y), pct: 15 }, i => !owner[i], [hot], 2);
    const n = await arriveIn(G, 100);
    await order(G, 'go down onto lava (refused)', { t: 'descend', id: n, x, y }, n => !!game.flights.find(f => f.n === n).hold, [n]);
    each((n, k, x, y) => { const w = AWAY.find(w => w.num === k), f = game.flights.find(f => f.n === n); Object.assign(f, { hold: null, over: k, gx: x, gy: y, gvx: 0, gvy: 0, h: 2, vh: 0, fuel: 0 }); [f.x, f.y] = gridToWorldAt(w, x, y, placeAt(w, game.time)); }, n, far.num, x, y);
    await order(G, 'settle on lava (refused)', { t: 'settlehere', id: n }, (n, i) => !owner[i], [n, hot], 0.1);
    await until('a rocket lost in the lava', n => !game.flights.some(f => f.n === n && !f.done), [n], 20);
  }
}
module.exports = { tour, aries, vulcan, zeus, poseidon };
