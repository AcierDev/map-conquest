'use strict';
// What tools/check.js runs, each part in a process of its own. A part plays the real game and returns
// { points, texts }: points are fingerprints of the world at fixed moments, held against baseline.json.
// Anything wrong is thrown as a sentence someone can act on.
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const { World, Wire, scriptList, REPO } = require('./world.js');
const { missingNames } = require('./names.js');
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
// smoke, and fields that drawing code writes on buildings, pushes and raids. (If a new field shows up here that only
// drawing code uses, add it to one of these lists, or start its name with _.)
const DRAWN = { game: ['smoke', 'floats'], any: ['born', 'bump'], buildings: ['sprawl', 'topA', 'topT', 'hitFx'], pushes: ['mx', 'my'], raids: ['mx', 'my'] };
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
const peek = w => w.call(look), cut = s => (s === undefined ? 'nothing' : s.length > 70 ? s.slice(0, 70) + '…' : s);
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
    const h = this.host.hash(), a = this.host.call(state, DRAWN);
    for (const g of this.guests) {
      const d = differences(a, g.call(state, DRAWN));
      if (g.hash() === h && !d.length) continue;
      throw new Error(`OUT OF STEP ${when}: ${g.name}'s world is not the host's (fingerprints ${g.hash() === h ? 'match, but something they leave out differs' : 'differ'}).\n` +
        `Something in the rules depends on the screen it runs on: Math.random, the clock, the order of a loop, or drawing code changing the world. Differences (${d.length}), host / guest:\n  ` + d.slice(0, 6).join('\n  '));
    }
    return true;
  }
  mark() { for (const w of this.all) checkSane(w); this.compare(); this.points.push(peek(this.host)); }
}

// ---------------------------------------------------------------- the parts
const PHONE = { touch: true, clock: 987654, epoch: 1.65e12, dice: 99 };

// a new world with its 100 AI players; a friend on a phone joins partway, picks a spot and plays along
async function together() {
  const R = await new Room(7, '&ai=100').open();
  for (const s of [20, 600, 1200]) { await R.to(s); R.mark(); }
  const g = await R.join('guest', PHONE);
  await R.to(1300); g.act({ t: 'spawn' });
  await R.to(1400);
  if (!g.call('() => myCountries(ME).length')) throw new Error('A guest chose where to start, but got no country');
  const [x, y] = g.call('() => { const c = myCountries(ME)[0]; return [Math.round(c.lx) + 12, Math.round(c.ly)]; }');
  g.act({ t: 'push', x, y, pct: 50 });
  for (const s of [1800, 2400, 3000, 3600]) { await R.to(s); R.mark(); }
  return { points: R.points };
}
// the same world again from nothing, with nobody joining, on a phone with another clock and other drawing dice
async function again() {
  const R = await new Room(7, '&ai=100').open(PHONE);
  for (const s of [20, 600, 1200]) { await R.to(s); R.mark(); }
  return { points: R.points, same: 'together' };
}
// a smaller world for much longer: cities, power, weapons and wars between AI players
async function long(screen = {}, hidden = false) {
  const R = await new Room(3, '&ai=24').open(screen);
  if (hidden) R.hide();
  for (let s = 2500; s <= 12500; s += 2500) { await R.to(s); R.mark(); }
  return { points: R.points };
}
// and once more on a phone, with the tab hidden: drawing (or not) must make no difference to the world
const longAgain = async () => ({ ...await long(PHONE, true), same: 'long' });

// Load a save on two screens (a computer and a phone) and play on to each of these steps: they must stay the same world.
// What saving it again straight after loading loses goes into the points, so the baseline says what was already so.
const LOST = 'lost or changed by loading it and saving again';
const kept = w => w.page.store.get(SAVE_KEY);
async function loadAndPlay(text, name, steps) {
  const load = async o => (await new Room(JSON.parse(text).seed).open({ storage: { [SAVE_KEY]: text }, seed: 99, ...o }));
  const A = await load().catch(e => { e.wontLoad = true; throw e; }), B = await load(PHONE), points = [];
  points.push({ save: name, [LOST]: lost(text, kept(A.host)) });       // (the game saves by itself as soon as a loaded world opens)
  for (const s of steps) {
    await A.to(s); await B.to(s); checkSane(A.host);
    const d = differences(A.host.call(state, DRAWN), B.host.call(state, DRAWN));
    if (d.length) throw new Error(`${name}, loaded on two screens, is not the same world at step ${s}. Differences (${d.length}), computer / phone:\n  ` + d.slice(0, 6).join('\n  '));
    points.push({ save: name, ...peek(A.host) });
  }
  return { points, world: A.host };
}
// Save a running world, load it and carry on. This must always work, whatever happens to old saves.
async function saveAndLoad(w) {
  w.run('saveGame()');
  const text = kept(w), name = 'a world saved and loaded by this version';
  if (!text) throw new Error('The game did not save');
  const live = w.call(state, DRAWN), R = await loadAndPlay(text, name, [20]), after = R.world.call(state, DRAWN);
  const gone = [...new Set(Object.keys(live).filter(k => !(k in after)).map(k => k.replace(/\[\d+\]/g, '[]')))].sort();
  return { text, points: [...R.points, { save: name, 'in the world, but not after loading': gone }] };
}

// The saves kept in tools/check/saves, made by older versions of the game, still load and play on. Told apart from the
// rest (`oldSaves`), because dropping old games can be a decision, while anything else broken never is.
async function saves() {
  const points = [], oldSaves = [], files = fs.readdirSync(SAVES).filter(f => f.endsWith('.json')).sort();
  if (!files.length) throw new Error('There is no save in tools/check/saves to load. Make one: node tools/check.js --replace-saves');
  for (const f of files) {
    const text = fs.readFileSync(path.join(SAVES, f), 'utf8');
    // (worlds from before version 301 hold AI nations, which nothing else here has: those are played on for longer)
    try { points.push(...(await loadAndPlay(text, f, (JSON.parse(text).nations || []).length ? [20, 600, 3000, 9000] : [20, 600])).points); } catch (e) {
      if (!e.wontLoad) throw e;                           // (it loads, and then goes wrong: that is never intended)
      oldSaves.push(`${f}: ${e.name === 'Error' ? e.message : e.stack}`);
    }
  }
  return { points, oldSaves };
}
// what one save says that another doesn't (new fields, which an old save can't have, are fine)
function lost(before, after) {
  if (!after) return ['everything: the game did not save'];
  const flat = text => {
    const o = {};
    (function walk(v, k, deep) {
      if (v && typeof v === 'object' && deep < 4) { if (Array.isArray(v)) o[k + '.length'] = v.length; for (const x in v) walk(v[x], k ? `${k}.${x}` : x, deep + 1); } else o[k] = JSON.stringify(v);
    })(JSON.parse(text), '', 0);
    return o;
  };
  const a = flat(before), b = flat(after);
  return Object.keys(a).filter(k => k !== 'savedAt' && a[k] !== (b[k] ?? 'null')).slice(0, 12).map(k => `${k}: ${cut(String(a[k]))} / ${cut(b[k] === undefined ? undefined : String(b[k]))}`);
}

// Every name the scripts use exists somewhere: a function renamed in one file and still called in another is found here, even
// in code no other part reaches. Also when each building unlocks, which the tour skips past.
async function names() {
  const w = new World({ name: 'host', url: '?seed=1', seed: 1 });
  await w.start();
  const bad = [];
  for (const s of scriptList()) for (const [name, line] of missingNames(s.code, n => w.has(n))) bad.push(`prototype/${s.name}:${line} uses ${name}`);
  if (bad.length) throw new Error(`These names are used, but nothing defines them (renamed or removed?):\n  ` + bad.slice(0, 12).join('\n  '));
  const unlocks = w.call(() => {
    const out = {};
    game.cheaters = null; game.moonIn = { 0: 1 };
    for (const t in CFG.buildings) {
      const open = n => { game.peakPop = n; game.peaks = [n]; return isUnlocked(t, 0); };
      let lo = -1, hi = 2 ** 40;
      if (!open(hi)) { out[t] = 'never'; continue; }
      while (hi - lo > 1) { const m = Math.floor((lo + hi) / 2); if (open(m)) hi = m; else lo = m; }
      game.moonIn = null; out[t] = `${hi} people${open(2 ** 40) ? '' : ' and the Moon'}`; game.moonIn = { 0: 1 };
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
// (tour.js needs the things above, so it is loaded only when asked for)
const tour = () => require('./tour.js').tour();

module.exports = { Room, World, Wire, peek, look, state, sane, checkSane, differences, scriptList, missingNames, PHONE, DRAWN, SAVES, SAVE_KEY, saveAndLoad,
  parts: { long, longAgain, together, tour, saves, again, names, arena, catalog } };
