'use strict';
// What tools/check.js runs, each part in a process of its own. A part plays the real game and returns
// { points, texts }: points are fingerprints of the world at fixed moments, held against baseline.json.
// Anything wrong is thrown as a sentence someone can act on.
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const { World, Wire, scriptList, REPO, GAME } = require('./world.js');
const { missingNames, namedTwice } = require('./names.js');
const SAVES = path.join(__dirname, 'saves'), SAVE_KEY = 'map-factory-save-v1';

// ---------------------------------------------------------------- looking at a world
// A fingerprint: the multiplayer one (NET's worldHash), one of what it leaves out (each building, shot, train and
// power figure), and a few plain numbers, so a difference can be described. Nothing here changes the world.
function look() {
  let h = 2166136261;
  const f = new Float64Array(1), u = new Uint32Array(f.buffer);
  const num = x => { f[0] = x === undefined || x === null ? -1.5 : +x; h = Math.imul(h ^ u[0], 16777619); h = Math.imul(h ^ u[1], 16777619); };
  const word = s => { for (const c of String(s)) num(c.charCodeAt(0)); };
  const part = {}, mark = k => { part[k] = h >>> 0; h = 2166136261; };
  const types = {}, goods = {};
  for (const b of game.buildings) {
    types[b.type] = (types[b.type] || 0) + 1;
    word(b.type);
    for (const x of [b.i, owner[b.i], b.ready || 0, b.up || 0, b.lvl || 0, b.pop || 0, b.harm || 0, b.garrison || 0, b.shots || 0, b.paused ? 1 : 0]) num(x);
    if (b.rocket) { num(b.rocket.iron); num(b.rocket.fuel); }
    if (b.ship) { num(b.ship.built); num(b.ship.fuel); num(b.ship.hp); }
  }
  mark('buildings');
  let people = 0, power = 0, tiles = 0;
  for (const c of game.countries) {
    if (!c.alive) continue;
    people += c.people; power += c.mw.gen; tiles += c.tiles;
    for (const r in c.res) goods[r] = (goods[r] || 0) + c.res[r];
    for (const x of [c.id, c.player, c.people, c.cap, c.sat, c.mw.gen, c.mw.max, c.mw.need, c.lx, c.ly]) num(x);
  }
  mark('countries');
  for (const m of [...game.missiles, ...(game.spaceShots || [])]) for (const k of ['x0', 'y0', 'tx', 'ty', 'dur', 't', 'age', 's']) num(m[k]);
  mark('shots');
  for (const L of game.links) { word(L.kind); for (const x of [L.a, L.b, L.t, L.dir, L.path.length]) num(x); if (L.cargo) for (const k of Object.keys(L.cargo).sort()) num(L.cargo[k]); }
  for (const e of game.expeditions) for (const x of [e.x, e.y, e.a, e.n]) num(x);
  for (const q of game.flights) for (const x of [q.x, q.y, q.vx, q.vy, q.a, q.fuel, q.h, q.over, q.gx, q.gy, q.hp]) num(x);
  mark('vehicles');
  for (const i of frontier) num(i);
  for (const i of pfront) num(i);
  mark('borders');
  const r = (x, d = 100) => Math.round(x * d) / d;
  for (const k in goods) goods[k] = r(goods[k]);
  return { step: NET.T, hash: NET.debug.worldHash(), part, time: r(game.time), people: r(people), tiles, countries: game.countries.filter(c => c.alive).length,
    power: r(power), goods, buildings: types, shots: game.missiles.length, trips: game.expeditions.length + game.flights.length, truces: (game.truces || []).length };
}

// Numbers that can't be: NaN anywhere in the world, people or goods below zero, power out of range, land miscounted.
function sane() {
  const bad = [], say = t => { if (bad.length < 6) bad.push(t); }, seen = new Set();
  (function walk(v, at) {
    if (typeof v === 'number') { if (v !== v) say(`${at} is NaN`); return; }
    if (!v || typeof v !== 'object' || seen.has(v)) return;
    seen.add(v);
    if (ArrayBuffer.isView(v)) return;
    if (v instanceof Map || v instanceof Set) { for (const x of v) walk(x, at + '<>'); return; }
    for (const k in v) walk(v[k], at + '.' + k);
  })(game, 'game');
  const ok = (what, x, lo = 0, hi = 1e12) => { if (!(typeof x === 'number' && x >= lo - 1e-6 && x <= hi)) say(`${what} is ${x}`); };
  ok('the time', game.time);
  const tiles = new Map();
  for (let i = 0; i < owner.length; i++) if (owner[i]) {
    if (!LIVED.some(([a, b]) => i >= a && i < b)) { say(`tile ${i} belongs to someone, on a world the game takes for empty (LIVED)`); break; }
    tiles.set(countryOf[i], (tiles.get(countryOf[i]) || 0) + 1);
    const c = game.countries[countryOf[i]];
    if (!c || c.player !== owner[i] - 1) { say(`tile ${i} belongs to player ${owner[i] - 1} but to country ${countryOf[i]}`); break; }
  }
  for (const c of game.countries) {
    if (!c.alive) continue;
    const n = c.short || c.id;
    ok(`${n}'s people`, c.people, 0, 1e9); ok(`${n}'s room for people`, c.cap, 0, 1e9); ok(`${n}'s share of power`, c.sat, 0, 1);
    for (const k in c.res) ok(`${n}'s ${k}`, c.res[k]);
    for (const k of ['gen', 'max', 'need', 'burn']) ok(`${n}'s power (${k})`, c.mw[k]);
    if (c.mw.gen > c.mw.max + 1e-6) say(`${n} makes more power (${c.mw.gen}) than its plants can (${c.mw.max})`);
    if (!game.netDirty && (tiles.get(c.id) || 0) !== c.tiles) say(`${n} counts ${c.tiles} tiles but has ${tiles.get(c.id) || 0} on the map`);
  }
  const at = new Set();
  for (const b of game.buildings) {
    if (!CFG.buildings[b.type]) { say(`a building of an unknown type: ${b.type}`); continue; }
    if (at.has(b.i)) say(`two buildings on tile ${b.i}`);
    at.add(b.i);
    if (building[b.i] !== BLD_CODE[b.type]) say(`the map and the list of buildings disagree about the ${b.type} on tile ${b.i}`);
    if (b.pop !== undefined) ok(`the people in the ${b.type} on tile ${b.i}`, b.pop, 0, 1e9);
  }
  for (const f of game.flights) ok(`rocket ${f.n}'s fuel`, f.fuel);
  return bad;
}

// The whole hidden state, as one string for every little thing in it, leaving out what only the drawing keeps there:
// smoke, and fields that drawing code writes on buildings and pushes. (If a new field shows up here that only
// drawing code uses, add it to one of these lists, or start its name with _.)
const DRAWN = { game: ['smoke', 'floats'], any: ['born', 'bump'], buildings: ['sprawl', 'topA', 'topT', 'hitFx'], pushes: ['mx', 'my'] };
function state(DRAWN) {
  const R = NET.debug.snapRoots(), out = {}, name = new Map();
  for (const b of game.buildings) name.set(b, `<building ${b.i}>`);
  for (const c of game.countries) name.set(c, `<country ${c.id}>`);
  const drop = (k, skip) => k[0] === '_' || DRAWN.any.includes(k) || skip.includes(k);
  // a value as text; buildings and countries met inside other things by name only
  const text = (v, top) => {
    if (typeof v === 'number') return Object.is(v, -0) ? '-0' : String(v);
    if (!v || typeof v !== 'object') return JSON.stringify(v);
    if (!top && name.has(v)) return name.get(v);
    if (ArrayBuffer.isView(v)) { let h = 2166136261; for (let i = 0; i < v.length; i++) h = Math.imul(h ^ v[i], 16777619); return `${v.length} numbers, ${h >>> 0}`; }
    if (v instanceof Map || v instanceof Set) return '{' + [...v].map(x => text(x)).join() + '}';
    if (Array.isArray(v)) return '[' + v.map(x => text(x)).join() + ']';
    return '{' + Object.keys(v).filter(k => v[k] !== undefined && !drop(k, [])).sort().map(k => k + ':' + text(v[k])).join() + '}';
  };
  const item = (k, v, skip) => {
    if (!v || typeof v !== 'object' || Array.isArray(v) || ArrayBuffer.isView(v) || v instanceof Set || v instanceof Map) { out[k] = text(v); return; }
    for (const f in v) if (!drop(f, skip) && v[f] !== undefined) out[`${k}.${f}`] = text(v[f]);
  };
  for (const k of Object.keys(R.game)) {
    if (k[0] === '_' || DRAWN.game.includes(k)) continue;
    const v = R.game[k], skip = DRAWN[k] || [];
    if (Array.isArray(v)) { out[`game.${k}.length`] = text(v.length); v.forEach((x, i) => { if (x !== undefined) item(`game.${k}[${i}]`, x, skip); }); } else item('game.' + k, v, skip);
  }
  for (const k in R.arr) out['map ' + k] = text(R.arr[k]);
  out.frontier = text(R.frontier); out.pfront = text(R.pfront);
  for (const k in R.vars) out[k] = text(R.vars[k]);
  return out;
}
// What lies in the ground, each world's apart: what generation laid down, less what blasts have burned since.
// Counts a person can read, and fingerprints (by place within that world, so moving a world about the grid changes nothing).
function ground() {
  const f32 = new Float32Array(1), bits = new Int32Array(f32.buffer), KINDS = ['ocean', 'grass', 'desert', 'mountain', 'ice', 'wall', 'void'];
  const print = fn => { let h = 2166136261; fn(v => { f32[0] = v; h = Math.imul(h ^ bits[0], 16777619); }); return h >>> 0; };
  const world = (x0, y0, w, rows, dep0, dep1, own) => {
    const out = {}, part = {}, at = [];
    for (let y = y0; y < y0 + rows; y++) for (let x = x0; x < x0 + w; x++) at.push(y * W + x);
    const all = (...arrays) => print(put => { for (const A of arrays) for (const i of at) put(A[i] ?? 0); });   // (`boiled` is home's only)
    for (const i of at) { const k = `tiles of ${KINDS[biome[i]] || 'kind ' + biome[i]}`; if (biome[i] !== 6) out[k] = (out[k] || 0) + 1; }
    const left = new Set(), burnt = [0, 0];
    for (const i of at) { if (depositOf[i] >= 0) left.add(depositOf[i]); if (nuked[i]) burnt[0]++; if (boiled[i]) burnt[1]++; }
    for (let k = dep0; k < dep1; k++) if (left.has(k)) { const n = `${deposits[k].type === 'helium' ? 'helium-3' : deposits[k].type} deposits`; out[n] = (out[n] || 0) + 1; }
    out['burned tiles'] = burnt[0]; out['boiled sea tiles'] = burnt[1];
    part.terrain = all(biome);
    part['heights and climate'] = print(put => {       // (these lists are home's only; every world has the fine grain)
      for (const A of [elev, moist]) for (const i of at) put(A[i] ?? 0);
      for (const i of at) put(detail[i] ?? grainAt(i % W, (i / W) | 0));
      for (const i of at) put(iceT[i] ?? 0);
    });
    part['deposits (kind, place, order)'] = print(put => {
      for (let k = dep0; k < dep1; k++) { const d = deposits[k]; for (const c of d.type) put(c.charCodeAt(0)); put(d.cx - x0); put(d.cy - y0); for (const t of d.tiles) { put(t % W - x0); put(((t / W) | 0) - y0); } put(-1); }
    });
    part['ore in the tiles'] = print(put => { for (const i of at) put(depositOf[i] < 0 ? -1 : depositOf[i] - dep0); });
    part['burned and boiled'] = all(nuked, boiled);
    for (const [k, A] of own) part[k] = print(put => { for (const v of A) put(v); });
    for (const k in part) out['part: ' + k] = part[k];
    return out;
  };
  const M = WORLD.moon, kinds = w => (w === M ? ['plains and highlands', 'craters'] : ['kinds of ground', 'heights']);
  return { home: world(0, 0, W, M.y0, 0, M.dep0, [['coasts', oceanDist], ['landmasses', landmass], ['sea and mountain levels', [seaLevel, mtnLevel, maxElev]], ['starting place', [spawn.x, spawn.y]]]),
    ...Object.fromEntries(AWAY.map(w => [w.name, world(w.x0, w.y0, w.size, w.size, w.dep0, w.dep1, [w.biome, w.hgt].map((A, k) => [kinds(w)[k], A]))])) };
}
const groundOf = w => {                                  // {'Moon helium-3 deposits': 7, 'part: Moon terrain': 123...}
  const out = {}, g = w.call(ground);
  for (const p in g) for (const k in g[p]) out[k.startsWith('part: ') ? `part: ${p} ${k.slice(6)}` : `${p} ${k}`] = g[p][k];
  return out;
};
// everything two screens must agree on
const whole = w => ({ ...w.call(state, DRAWN), ...Object.fromEntries(Object.entries(groundOf(w)).map(([k, v]) => ['ground: ' + k.replace('part: ', ''), String(v)])) });
// A fingerprint of every field of the world by name (game.buildings[].acc), so the baseline covers those `look` leaves out
function fields(w) {
  const h = {}, s = w.call(state, DRAWN);
  for (const k of Object.keys(s).sort()) {
    const f = k.replace(/\[\d+\]/g, '[]'), t = k + '=' + s[k];
    let x = h[f] ?? 2166136261;
    for (let i = 0; i < t.length; i++) x = Math.imul(x ^ t.charCodeAt(i), 16777619);
    h[f] = x >>> 0;
  }
  return h;
}
const peek = w => ({ ...w.call(look), ground: groundOf(w) }), cut = s => (s === undefined ? 'nothing' : String(s).length > 70 ? s.slice(0, 70) + '…' : s);
function differences(a, b) {
  const out = [];
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (a[k] !== b[k]) out.push(`${k}: ${cut(a[k])} / ${cut(b[k])}`);
  return out;
}
function checkSane(w) { const bad = w.call(sane); if (bad.length) throw new Error(`Impossible numbers in the world at step ${w.step} [${w.name}]:\n  ${bad.join('\n  ')}`); }

// ---------------------------------------------------------------- playing
// A host's world and the guests in it, stepped together
class Room {
  constructor(seed, url = '') { this.seed = seed; this.url = `?seed=${seed}${url}`; this.wire = new Wire(); this.guests = []; this.points = []; }
  async open(o = {}) { this.host = new World({ name: 'host', url: this.url + '&host=check', seed: this.seed, wire: this.wire, ...o }); await this.host.start(); await this.wait(() => this.wire.peers.has('host'), 'the host to open the world'); return this; }
  get all() { return [this.host, ...this.guests]; }
  async pass() { this.wire.deliver(); for (const w of this.all) await w.settle(2); this.wire.deliver(); }
  // run to a step of the world, exactly; guests follow a little behind and are level at the end
  async to(step) {
    for (let k = 0; this.host.step < step; k++) {
      if (this.hidden) this.host.unseen(50); else this.host.frame(Math.min(150, (step - this.host.step) * 50 - 25));   // (25 ms less near the end, so it can't run one step too many)
      this.wire.deliver();
      for (const g of this.guests) g.frame(150);
      if (this.guests.length) this.wire.deliver();
      if (k % 10 === 0) await this.pass();
      if (k > 4 * step) throw new Error(`The world stopped at step ${this.host.step}`);
    }
    await this.level();
  }
  // the host looks at another tab: nothing is drawn and a timer keeps the world going, as the game really does
  hide() { this.host.hide(true); this.hidden = true; }
  async on(seconds) { await this.to(this.host.step + Math.round(seconds * 20)); }
  async level() {
    for (const g of this.guests) {
      for (let k = 0; g.step !== this.host.step; k++) {
        if (k > 200) throw new Error(`${g.name} is stuck at step ${g.step} while the host is at ${this.host.step}`);
        await this.pass(); g.frame(150);
      }
      const n = g.run('NET.debug.desyncs || 0');
      if (n) throw new Error(`${g.name} fell out of step with the host ${n} time(s)`);
    }
  }
  async wait(ready, what, g) {
    for (let k = 0; !ready(); k++) {
      if (k > 2000) throw new Error(`Waited in vain for ${what}. ` + (g ? g.run('(document.getElementById("mp-ov") || document.body).textContent').trim().replace(/\s+/g, ' ').slice(0, 200) : ''));
      this.wire.deliver();
      await new Promise(r => setTimeout(r, 5));
      for (const w of this.all) w.check();
    }
  }
  async join(name, o = {}) {
    const g = new World({ name, url: `?seed=${this.seed}&join=check`, seed: 4242 + this.guests.length, wire: this.wire, storage: { 'mf-mp-name': name }, allow: /^warn: Shared world: out of step/, ...o });
    await g.start();
    this.guests.push(g);
    // The messages take real time (the world's copy is zipped and unzipped), so the game's clock stands still while they
    // travel: the guest then joins at the same step of the world on every run.
    const online = this.host.run('NET.debug.members().length');
    await this.wait(() => this.host.run('NET.debug.members().length') > online, `${name} to reach the host`, g);
    this.host.frame(150); this.host.frame(150);
    await this.wait(() => g.run('NET.debug.joinedAt || 0'), `${name} to receive the world`, g);
    await this.level();
    const at = this.compare(`just after ${name} joined`);
    return at && g;
  }
  // every screen must hold the very same world
  compare(when = `at step ${this.host.step}`) {
    const h = this.host.hash(), a = whole(this.host);
    for (const g of this.guests) {
      const d = differences(a, whole(g));
      if (g.hash() === h && !d.length) continue;
      throw new Error(`OUT OF STEP ${when}: ${g.name}'s world is not the host's (fingerprints ${g.hash() === h ? 'match, but something they leave out differs' : 'differ'}).\n` +
        `Something in the rules depends on the screen it runs on: Math.random, the clock, the order of a loop, or drawing code changing the world. Differences (${d.length}), host / guest:\n  ` + d.slice(0, 6).join('\n  '));
    }
    return true;
  }
  mark(last) { for (const w of this.all) checkSane(w); this.compare(); this.points.push({ ...peek(this.host), ...(last && { 'every field': fields(this.host) }) }); }
  // the ground of a world just made
  made() { this.points.push({ after: `making world ${this.seed}`, ground: groundOf(this.host) }); return this; }
}

// ---------------------------------------------------------------- the parts
const PHONE = { touch: true, clock: 987654, epoch: 1.65e12, dice: 99 };

// a new world with its 100 AI players; a friend on a phone joins partway, picks a spot and plays along
async function together() {
  const R = (await new Room(7, '&ai=100').open()).made();
  for (const s of [20, 600, 1200]) { await R.to(s); R.mark(); }
  const g = await R.join('guest', PHONE);
  await R.to(1300); g.act({ t: 'spawn' });
  await R.to(1400);
  if (!g.call('() => myCountries(ME).length')) throw new Error('A guest chose where to start, but got no country');
  const [x, y] = g.call('() => { const c = myCountries(ME)[0]; return [Math.round(c.lx) + 12, Math.round(c.ly)]; }');
  g.act({ t: 'push', x, y, pct: 50 });
  for (const s of [1800, 2400, 3000, 3600]) { await R.to(s); R.mark(s === 3600); }
  return { points: R.points };
}
// the same world again from nothing, with nobody joining, on a phone with another clock and other drawing dice
async function again() {
  const R = (await new Room(7, '&ai=100').open(PHONE)).made();
  for (const s of [20, 600, 1200]) { await R.to(s); R.mark(); }
  return { points: R.points, same: 'together' };
}
// a smaller world for much longer: cities, power, weapons and wars between AI players
async function long(screen = {}, hidden = false) {
  const R = (await new Room(3, '&ai=24').open(screen)).made();
  if (hidden) R.hide();
  for (let s = 2500; s <= 12500; s += 2500) { await R.to(s); R.mark(s === 12500); }
  return { points: R.points };
}
// and once more on a phone, with the tab hidden: drawing (or not) must make no difference to the world
const longAgain = async () => ({ ...await long(PHONE, true), same: 'long' });

// A new world with settings from the owner's panel on the home page (prototype/world-settings.js): 5 Expert AI players
// that build gun turrets. They start as asked, a friend who joins gets the settings, the world plays on in step, and its
// settings survive saving and loading.
async function settings() {
  const R = (await new Room(3, '&ai=5&aiskill=5&aiturret=1').open()).made(), h = R.host;
  const look = w => w.call(() => ({ settings: JSON.stringify(game.settings), bots: game.bots.length, skills: game.bots.map(B => B.skill).join(','),
    turrets: game.buildings.filter(b => b.type === 'turret' && countryAt(b.i) && countryAt(b.i).player >= BOT_FIRST).length }));
  const want = JSON.stringify({ ai: 5, aiskill: 5, aiturret: 1 }), first = look(h);
  if (first.settings !== want) throw new Error(`A new world from the link &ai=5&aiskill=5&aiturret=1 has the settings ${first.settings}, not ${want}`);
  if (first.bots !== 5 || first.skills !== '5,5,5,5,5') throw new Error(`Asked for 5 Expert AI players, the new world has ${first.bots}, of skills ${first.skills}`);
  const g = await R.join('guest', PHONE);
  if (look(g).settings !== want) throw new Error(`A friend who joined got the settings ${look(g).settings}, not the host's ${want}`);
  for (const s of [2500, 5000, 7500, 10000]) { await R.to(s); R.mark(); }
  const end = look(h);
  if (!end.turrets) throw new Error('AI players allowed gun turrets built none in 500 seconds');
  const { text, points } = await saveAndLoad(h);
  if (!text.includes('"settings":' + want)) throw new Error("The world's settings are not in its save");
  return { points: [...R.points, { 'AI turrets at the end': end.turrets }, ...points] };
}

// A new game waits until its host starts it (game.lobby, countries.js). The clock stands still meanwhile; the host and a
// friend who joins pick where they start; a spot on water, or next to someone else's, is refused; Start game founds
// each where they picked, with a forest and a stone deposit of their own. It stays in step, a friend who joins later gets
// those deposits and today's choice of where to start, and a world saved while it waits or after opens as it was.
async function lobby() {
  const R = await new Room(5, '&ai=6').open({ lobby: true }), h = R.host;
  const st = w => w.call(() => ({ lobby: !!game.lobby, mine: myCountries(ME).length, card: !!document.getElementById('lobby-who'), start: !!document.getElementById('lobby-start'),
    time: game.time, extra: (game.extraDeps || []).length, mode: picking && picking.mode, picks: Object.keys((game.lobby || {}).at || {}).join(',') }));
  const no = (bad, what) => { if (bad) throw new Error(what); };
  let s = st(h);
  no(!s.lobby || s.mine || !s.card || !s.start, `A new game should open waiting, with no land for the host, the card and Start game: ${JSON.stringify(s)}`);
  await R.on(5);
  no(st(h).time !== s.time, `The game's clock ran while it waited: ${s.time} s, then ${st(h).time} s`);
  const g = await R.join('guest', PHONE);
  s = st(g);
  no(!s.lobby || !s.card || s.start || s.mode !== 'lobby', `A friend who joins while it waits should see the card, without Start game: ${JSON.stringify(s)}`);
  // a good spot for the host, near the middle
  const find = (w, from) => w.call(f => { for (let r = 0; r < 400; r += 3) for (let a = 0; a < 24; a++) { const x = Math.round(f[0] + Math.cos(a / 24 * 6.283) * r), y = Math.round(f[1] + Math.sin(a / 24 * 6.283) * r); if (!lobbyWhy(x, y, ME)) return [x, y]; } return null; }, from);
  const mid = h.call(() => [spawn.x, spawn.y]), A = find(h, mid);
  no(!A, 'No spot anywhere to start on');
  h.act({ t: 'lobbypick', x: A[0], y: A[1] });
  await R.on(1);
  // the guest: next to the host's spot, then on water: both refused
  g.act({ t: 'lobbypick', x: A[0] + 4, y: A[1] });
  const wet = g.call(() => { for (let i = 0; i < ND; i++) if (biome[i] === OCEAN && i % W > 50) return [i % W, (i / W) | 0]; return null; });
  g.act({ t: 'lobbypick', x: wet[0], y: wet[1] });
  await R.on(1);
  no(st(h).picks !== '0', `Spots next to another player's, or on water, must be refused: picked ${st(h).picks}`);
  const B = find(g, [A[0] + 30, A[1]]);
  g.act({ t: 'lobbypick', x: B[0], y: B[1] });
  await R.on(1);
  no(st(h).picks !== '0,1' || st(g).picks !== '0,1', `Both players' spots should be on both screens: host ${st(h).picks}, guest ${st(g).picks}`);
  R.compare('while waiting, both picked');
  // the host starts it (the button)
  h.run(`document.getElementById('lobby-start').onclick()`);
  await R.on(2);
  R.compare('just after the start');
  for (const [w, at] of [[h, A], [g, B]]) {
    const r = w.call(at => {
      const C = myCountries(ME)[0];
      if (!C) return 'no land';
      const city = game.buildings.find(b => b.type === 'settlement' && countryOf[b.i] === C.id);
      const d = city ? Math.hypot(city.i % W - at[0], ((city.i / W) | 0) - at[1]) : 99;
      const own = deposits.slice(baseDeps).filter(q => q.tiles.every(t => countryOf[t] === C.id)).map(q => q.type).sort().join(',');
      const coll = game.buildings.filter(b => countryOf[b.i] === C.id && depositOf[b.i] >= baseDeps).map(b => b.type).sort().join(',');
      return d > CFG.startRadius ? `its town is ${d.toFixed(0)} tiles from the spot picked` : own !== 'forest,stone' ? `its new deposits: ${own || 'none'}` : coll !== 'cabin,camp' ? `on its new deposits: ${coll || 'nothing'}` : picking ? 'the card is still up' : '';
    }, at);
    no(r, `${w.name}, after the start: ${r}`);
  }
  s = st(h);
  no(s.lobby || s.extra !== 4, `After the start: still waiting ${s.lobby}, ${s.extra} deposits laid (should be 4)`);
  const t0 = s.time;
  await R.on(5);
  no(!(st(h).time > t0), 'The clock did not start with the game');
  // a friend who joins now: today's choice of where to start, and the same deposits
  const late = await R.join('late');
  const dl = w => w.call(() => deposits.slice(baseDeps).map(d => d.type + ':' + d.tiles.join(',')).join('|'));
  no(dl(late) !== dl(h), "A friend who joined after the start hasn't got the deposits laid at the start");
  no(st(late).mode !== 'join', `A friend who joins after the start should choose where to start as always, not ${st(late).mode}`);
  // saved and loaded: the deposits are there
  const { points } = await saveAndLoad(h);
  // and a world saved while it waited opens waiting, with its picks
  const W2 = await new Room(6, '&ai=3').open({ lobby: true });
  const C = find(W2.host, W2.host.call(() => [spawn.x, spawn.y]));
  W2.host.act({ t: 'lobbypick', x: C[0], y: C[1] });
  W2.host.run('saveGame()');
  const back = await new Room(6).open({ storage: { [SAVE_KEY]: kept(W2.host) }, lobby: true });
  s = st(back.host);
  no(!s.lobby || s.picks !== '0' || !s.card, `A world saved while it waited should open waiting, with its pick: ${JSON.stringify(s)}`);
  return { points: [] };
}

// the other planets and moons: their surface, and where they are at two moments
function planets() {
  const out = {}, was = game.time, print = A => { let h = 2166136261; for (const v of A) h = Math.imul(h ^ v, 16777619); return h >>> 0; };
  for (const id in BODY) if (BODY[id].biome) out[`part: ${id} surface`] = print(BODY[id].biome);
  for (const t of [0, 1000]) {
    game.time = t;
    for (const id in BODY) if (BODY[id].parent && BODY[id].orbit) out[`${id} at ${t} s`] = genericPos(BODY[id]).map(v => v.toFixed(3)).join(' ');
    for (const w of AWAY) { const m = placeAt(w, t); out[`${w.the} at ${t} s`] = [m.x, m.y].map(v => v.toFixed(3)).join(' '); }
  }
  game.time = was;
  return out;
}
// the ground of a few more worlds
async function newWorlds() {
  const points = [];
  for (const seed of [1, 42, 2026]) {
    const R = (await new Room(seed, '&ai=0').open()).made(), w = R.host;
    points.push(...R.points);
    if (seed === 42) {                                  // a bomb's crater in the middle of each world: what it burns, and that the other stays whole
      points.push({ after: 'finding the planets', ground: w.call(planets) });
      for (const [k, the] of w.call(() => AWAY.map(w => [w.key, w.the]))) { w.run(`falloutLand(WORLD.${k}.gx, WORLD.${k}.gy, 12)`); points.push({ after: 'a bomb on ' + the, ground: groundOf(w) }); }
      w.run('falloutLand(spawn.x, spawn.y, 12)'); points.push({ after: 'a bomb at home', ground: groundOf(w) });
      const sea = w.call(() => { for (let k = 0; k < ND; k++) { const i = (k * 7919) % ND; if (biome[i] === OCEAN && oceanDist[i] > 12) return i; } });   // (open sea)
      w.run(`fusionBlast(${sea} % W, Math.floor(${sea} / W), 'The check set off a')`);
      const after = groundOf(w);
      if (!after['home boiled sea tiles']) throw new Error('A fusion blast at sea boiled no sea');
      points.push({ after: 'a fusion blast at sea', ground: after });
      points.push(...(await saveAndLoad(w)).points);      // (all of it is still there after saving and loading)
    }
  }
  return { points };
}

// Load a save on two screens (a computer and a phone) and play on to each of these steps: they must stay the same world.
// What saving it again straight after loading loses goes into the points, so the baseline says what was already so.
const LOST = 'lost or changed by loading it and saving again';
const kept = w => w.page.store.get(SAVE_KEY);
async function loadAndPlay(text, name, steps) {
  const load = async o => (await new Room(JSON.parse(text).seed).open({ storage: { [SAVE_KEY]: text }, seed: 99, ...o }));
  const A = await load().catch(e => { e.wontLoad = true; throw e; }), B = await load(PHONE), points = [];
  const start = groundOf(A.host);
  points.push({ save: name, [LOST]: lost(text, kept(A.host)), ground: start });       // (the game saves by itself as soon as a loaded world opens)
  for (const s of steps) {
    await A.to(s); await B.to(s); checkSane(A.host);
    const d = differences(whole(A.host), whole(B.host));
    if (d.length) throw new Error(`${name}, loaded on two screens, is not the same world at step ${s}. Differences (${d.length}), computer / phone:\n  ` + d.slice(0, 6).join('\n  '));
    points.push({ save: name, ...peek(A.host) });
  }
  return { points, world: A.host, start };
}
// Save a running world, load it and carry on. This must always work, whatever happens to old saves.
async function saveAndLoad(w) {
  w.run('saveGame()');
  const text = kept(w), name = 'a world saved and loaded by this version';
  if (!text) throw new Error('The game did not save');
  const live = w.call(state, DRAWN), land = groundOf(w), R = await loadAndPlay(text, name, [20]), after = R.world.call(state, DRAWN);
  const moved = differences(land, R.start);
  if (moved.length) throw new Error(`The ground is not the same after saving and loading. Differences, before / after:\n  ` + moved.slice(0, 8).join('\n  '));
  const gone = [...new Set(Object.keys(live).filter(k => !(k in after)).map(k => k.replace(/\[\d+\]/g, '[]')))].sort();
  return { text, points: [...R.points, { save: name, 'in the world, but not after loading': gone }] };
}

// The saves kept in tools/check/saves, made by older versions of the game, still load and play on. Told apart from the
// rest (`oldSaves`), because dropping old games can be a decision, while anything else broken never is.
async function saves() {
  await refused();
  const points = [], oldSaves = [], files = fs.readdirSync(SAVES).filter(f => f.endsWith('.json')).sort();
  if (!files.length) throw new Error('There is no save in tools/check/saves to load. Make one: node tools/check.js --replace-saves');
  for (const f of files) {
    const text = fs.readFileSync(path.join(SAVES, f), 'utf8');
    try { points.push(...(await loadAndPlay(text, f, [20, 600])).points); } catch (e) {
      if (!e.wontLoad) throw e;                           // (it loads, and then goes wrong: that is never intended)
      oldSaves.push(`${f}: ${e.name === 'Error' ? e.message : e.stack}`);
    }
  }
  return { points, oldSaves };
}
// Saves from before SAVE_V was last raised (saves/refused) can't be opened any more. The game must say so, offer a copy and
// a new map, and leave the save alone; the home page must not offer to carry on with it. A newer or a broken save likewise.
async function refused() {
  const dir = path.join(SAVES, 'refused'), files = fs.readdirSync(dir).filter(f => f.endsWith('.json')).sort(), home = fs.readFileSync(path.join(REPO, 'home', 'home.js'), 'utf8');
  const reads = (/const SAVE_V = (\d+);/.exec(home) || [])[1];
  if (!files.length) throw new Error('There is no save in tools/check/saves/refused: keep one there that is too old to open');
  for (const [f, text, says, not] of [...files.map(f => [f, fs.readFileSync(path.join(dir, f), 'utf8'), /older version/, 'save-retry']), ['a save from a newer version', '{"v":99,"seed":5}', /newer version/, null], ['a broken save', '{"v":', /Couldn't load/, null]]) {
    const w = new World({ name: f, url: '', seed: 1, storage: { [SAVE_KEY]: text } });
    const shown = await w.start().then(() => '', e => { if (!/loading screen never went away/.test(e.message)) throw e; return e.message; });
    if (!says.test(shown)) throw new Error(`${f} should be refused with a message that says ${says}, but ${shown ? 'it says: ' + shown : 'the game opened a world'}`);
    for (const id of ['save-backup', 'save-new']) if (!w.run(`!!document.getElementById('${id}')`)) throw new Error(`${f} is refused without the button ${id}`);
    if (not && w.run(`!!document.getElementById('${not}')`)) throw new Error(`${f} is refused with a Retry button, which can't help`);
    w.page.advance(60000, false); w.run('saveGame()'); w.hide(true);
    if (w.page.store.get(SAVE_KEY) !== text) throw new Error(`${f} could not be opened, and the game then erased or changed it`);
    if (+reads !== w.run('SAVE_V')) throw new Error(`The home page offers saves of version ${reads} (SAVE_V in home/home.js), but the game opens version ${w.run('SAVE_V')}`);
  }
}
// what one save says that another doesn't (new fields, which an old save can't have, are fine)
function lost(before, after) {
  if (!after) return ['everything: the game did not save'];
  const flat = text => {
    const o = {}, sv = JSON.parse(text);
    if (sv.runs.at(-2) === 0) sv.runs.length -= 2;          // (the empty tiles at the end: more of them since rows were added to the map)
    (function walk(v, k, deep) {
      if (v && typeof v === 'object' && deep < 4) { if (Array.isArray(v)) o[k + '.length'] = v.length; for (const x in v) walk(v[x], k ? `${k}.${x}` : x, deep + 1); } else o[k] = JSON.stringify(v);
    })(sv, '', 0);
    return o;
  };
  const a = flat(before), b = flat(after);
  return Object.keys(a).filter(k => k !== 'savedAt' && a[k] !== (b[k] ?? 'null')).slice(0, 12).map(k => `${k}: ${cut(String(a[k]))} / ${cut(b[k] === undefined ? undefined : String(b[k]))}`);
}

// Every name the scripts use exists somewhere: a function renamed in one file and still called in another is found here, even
// in code no other part reaches. Also when each building unlocks, which the tour skips past.
async function names() {
  const twice = namedTwice(fs.readdirSync(GAME).filter(f => f.endsWith('.js')).map(name => ({ name, code: fs.readFileSync(path.join(GAME, name), 'utf8') })));
  if (twice.length) throw new Error(`These names are given twice, and the later one silently takes the place of the earlier (rename one):\n  ` + twice.slice(0, 12).join('\n  '));
  const w = new World({ name: 'host', url: '?seed=1', seed: 1 });
  await w.start();
  const bad = [];
  for (const s of scriptList()) for (const [name, line] of missingNames(s.code, n => w.has(n))) bad.push(`prototype/${s.name}:${line} uses ${name}`);
  if (bad.length) throw new Error(`These names are used, but nothing defines them (renamed or removed?):\n  ` + bad.slice(0, 12).join('\n  '));
  const unlocks = w.call(() => {
    const out = {};
    game.cheaters = null; game.landed = [{ moon: 1 }];
    for (const t in CFG.buildings) {
      const open = n => { game.peakPop = n; game.peaks = [n]; return isUnlocked(t, 0); };
      let lo = -1, hi = 2 ** 40;
      if (!open(hi)) { out[t] = 'never'; continue; }
      while (hi - lo > 1) { const m = Math.floor((lo + hi) / 2); if (open(m)) hi = m; else lo = m; }
      game.landed = []; out[t] = `${hi} people${open(2 ** 40) ? '' : ' and the Moon'}`; game.landed = [{ moon: 1 }];
    }
    return out;
  });
  return { points: [{ 'what unlocks at': unlocks }] };
}

// the AI test world (?arena): it starts, steps and reports
async function arena() {
  const w = new World({ name: 'arena', url: '?arena&seed=7&speed=20', seed: 7 });
  await w.start();
  for (let i = 0; i < 40; i++) { w.frame(50); if (i % 10 === 0) await w.settle(); }
  checkSane(w);
  if (!(w.time > 20)) throw new Error(`The AI test world (?arena) is not running: its clock says ${w.time} seconds`);
  if (!(await w.run('Arena.report()'))) throw new Error('Arena.report() says nothing');
  return { points: [] };
}

// the catalog still matches the game
async function catalog() {
  const r = require('child_process').spawnSync(process.execPath, [path.join(REPO, 'catalog', 'build.js'), '--check'], { cwd: REPO, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`node catalog/build.js --check says:\n  ` + `${r.stdout}${r.stderr}`.trim().split('\n').slice(0, 12).join('\n  '));
  return { points: [] };
}
// every file of the game has the same version number, and it was raised since a file last changed (tools/bump.js)
async function version() {
  const all = require('../bump.js').versions(GAME), top = Math.max(...all.map(x => x.v)), low = all.filter(x => x.v !== top), notes = [];
  for (const s of scriptList()) if (!s.name.includes(' ') && !all.some(x => x.file === s.name)) throw new Error(`index.html loads ${s.name} without a ?v= number, so players would keep an old copy of it. Give it ?v=${top}`);
  if (low.length) throw new Error(`The game's files must all have the same version number, ${top}, but ${low.map(x => `${x.file} has ${x.v}`).join(', ')}. Run: node tools/bump.js`);
  // what changed after the commit that last touched the numbers (nothing to say without git)
  const git = (...a) => { const r = require('child_process').spawnSync('git', a, { cwd: REPO, encoding: 'utf8' }); return r.status === 0 ? r.stdout.trim() : ''; };
  const at = git('log', '-1', '--format=%H', '-G', 'game\\.js\\?v=', '--', 'prototype/index.html');
  const then = at && /game\.js\?v=(\d+)/.exec(git('show', `${at}:prototype/index.html`));
  if (then && +then[1] === top) {
    const changed = git('diff', '--name-only', at, '--', ...all.map(x => 'prototype/' + x.file)).split('\n').filter(Boolean).map(f => f.split('/').pop());
    if (changed.length) notes.push(`changed since the version was last raised: ${changed.join(', ')}. Before this goes live, run: node tools/bump.js`);
  }
  return { points: [], notes };
}
// (tour.js needs the things above, so it is loaded only when asked for)
const tour = () => require('./tour.js').tour(), aries = () => require('./tour.js').aries(), vulcan = () => require('./tour.js').vulcan(), zeus = () => require('./tour.js').zeus(), poseidon = () => require('./tour.js').poseidon(), trouble = () => require('./trouble.js').trouble();

module.exports = { Room, World, Wire, peek, look, state, whole, fields, sane, checkSane, differences, scriptList, missingNames, PHONE, DRAWN, SAVES, SAVE_KEY, saveAndLoad,
  parts: { lobby, newWorlds, settings, long, longAgain, together, tour, aries, vulcan, zeus, poseidon, trouble, saves, again, names, arena, catalog, version } };
