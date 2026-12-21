'use strict';
// One running copy of the real game, for tools/check.js: prototype/index.html and the scripts it lists, unmodified, in a
// context of their own with the pretend browser in browser.js. Nothing here reaches the internet: the multiplayer
// library (the one thing the game would download) is replaced by a Wire, which hands messages from copy to copy.
const fs = require('fs'), path = require('path'), vm = require('vm');
const REPO = process.env.CHECK_ROOT || path.join(__dirname, '..', '..'), GAME = path.join(REPO, 'prototype');
const BROWSER = new vm.Script(fs.readFileSync(path.join(__dirname, 'browser.js'), 'utf8'), { filename: 'tools/check/browser.js' });

// the scripts index.html loads, in order
function scriptList(html = fs.readFileSync(path.join(GAME, 'index.html'), 'utf8')) {
  const out = [];
  for (const m of html.replace(/<!--[\s\S]*?-->/g, '').matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
    const src = /\bsrc="([^"]+)"/.exec(m[1]);
    if (/type="module"|\b(defer|async)\b/.test(m[1])) throw new Error('index.html has a module, defer or async script: teach tools/check/world.js to load those in the right order');
    if (!src) { if (m[2].trim()) out.push({ name: 'index.html (inline script)', code: m[2] }); continue; }
    if (/^(https?:)?\/\//.test(src[1])) throw new Error('index.html loads a script from another site: ' + src[1]);
    const name = src[1].split('?')[0];
    out.push({ name, code: fs.readFileSync(path.join(GAME, name), 'utf8') });
  }
  if (!out.length) throw new Error('index.html loads no scripts');
  return out;
}

class World {
  // opts: url (what follows the page's address), seed (the world's dice), touch, storage, and for multiplayer wire + name
  constructor(opts = {}) {
    this.name = opts.name || 'world'; this.opts = opts; this.problems = []; this.notes = []; this.added = [];
    const html = fs.readFileSync(path.join(GAME, 'index.html'), 'utf8');
    this.ctx = vm.createContext(vm.constants.DONT_CONTEXTIFY);
    const inGame = f => { const p = path.join(GAME, f); return p.startsWith(GAME) && fs.existsSync(p) ? p : null; };
    const host = {
      html, URL, unexpected: t => this.problems.push(t), addScript: src => this.added.push(src.split('/').pop().split('?')[0]),
      readText: f => { const p = inGame(f); return p ? fs.readFileSync(p, 'utf8') : null; },
      imageSize: f => {                            // a PNG's width and height, from its first bytes
        const p = inGame(f);
        if (!p) return null;
        const b = Buffer.alloc(24), fd = fs.openSync(p, 'r');
        fs.readSync(fd, b, 0, 24, 0); fs.closeSync(fd);
        return b.toString('latin1', 1, 4) === 'PNG' ? [b.readUInt32BE(16), b.readUInt32BE(20)] : null;
      },
      log: (kind, text) => { (opts.allow && opts.allow.test(text) ? this.notes : this.problems).push(`${kind}: ${text}`); },
      shared: { URLSearchParams, Blob, Response, CompressionStream, DecompressionStream, TextEncoder, TextDecoder },
    };
    // copies differ in everything players' screens may differ in: the clock, the dice for drawing, phone or computer
    // A new game waits for its players to pick where they start (game.lobby, in countries.js). The check's worlds start at
    // once, as they always did (?nolobby), but for the part that checks the waiting itself (opts.lobby).
    const url = (opts.url || '') + (opts.lobby || /[?&]join=/.test(opts.url || '') ? '' : (/\?/.test(opts.url || '') ? '&' : '?') + 'nolobby');
    this.page = BROWSER.runInContext(this.ctx)(host, { url: 'http://localhost:8000/prototype/' + url, touch: opts.touch, storage: opts.storage, clock: opts.clock ?? 5000, epoch: opts.epoch, dice: opts.dice ?? 1 });
    for (const s of scriptList(html)) {
      new vm.Script(s.code, { filename: 'prototype/' + s.name, importModuleDynamically: spec => this.library(spec) }).runInContext(this.ctx);
      this.check();
    }
    // A new world's first few numbers come from Math.random, before the world is shared. Here they come from the seed
    // (arena.js does the same), so the same seed always gives the same world. All the rest of the time Math.random is
    // left running, different on each copy.
    const seed = (opts.seed ?? 1) | 0;
    if (!this.has('simRand') || !this.has('game')) throw new Error('the game has no simRand or game any more: tools/check/world.js sets the world\'s dice through them');
    this.run(`simRand = mulberry32(${seed}); game.rs = ${seed};`);
  }
  run(code) { return vm.runInContext(code, this.ctx, { filename: 'check' }); }
  has(name) { return this.run(`typeof ${name} !== 'undefined'`); }
  // call a function (written here) inside the game, with plain data going in and coming out
  call(fn, ...a) { const r = this.run(`JSON.stringify((${fn})(...${JSON.stringify(a)}))`); return r === undefined ? undefined : JSON.parse(r); }
  async settle(n = 4) {
    for (let i = 0; i < n; i++) await new Promise(r => setImmediate(r));
    for (const name of this.added.splice(0)) new vm.Script(fs.readFileSync(path.join(GAME, name), 'utf8'), { filename: 'prototype/' + name }).runInContext(this.ctx);   // (a script the page added, as ?arena does)
  }
  // the loading screen, then the game's own start()
  async start() {
    for (let i = 0; i < 10; i++) { this.page.advance(20, i > 5); await this.settle(); this.check(); }
    if (this.run(`!!document.getElementById('loading')`)) throw new Error(`[${this.name}] the loading screen never went away: ` + this.run(`document.getElementById('loading').textContent`).trim().slice(0, 300));
    return this;
  }
  // one screen frame, `ms` after the last: the game's own loop steps the world, draws it and updates the panels
  frame(ms = 150) { this.page.advance(ms, true); this.check(); }
  hide(on) { this.run(`document.hidden = ${on}; document.visibilityState = '${on ? 'hidden' : 'visible'}'`); this.run(`document._fire({ type: 'visibilitychange', target: document }, null)`); this.check(); }
  unseen(ms) { this.page.advance(ms, false); this.check(); }
  // anything that went wrong since the last look: an exception anywhere, console.error or console.warn, a broken picture
  check() {
    for (const { where, error } of this.page.errors.splice(0)) this.problems.push(`${where}: ${error && error.stack || error}`);
    if (!this.problems.length) return;
    const p = [...new Set(this.problems)];
    this.problems = [];
    throw new Error(`[${this.name}] ` + p.slice(0, 3).map(t => t.split('\n').slice(0, 6).join('\n')).join('\n'));
  }
  act(cmd) { const r = this.call('c => { const r = act(c); return r === undefined ? null : typeof r === "object" && r ? "object" : r; }', cmd); this.check(); return r; }
  hash() { return this.run('NET.debug.worldHash()'); }
  get time() { return this.run('game.time'); }
  get step() { return this.run('NET.T'); }
  async library(spec) {
    if (!/^https:\/\/.*trystero/.test(spec)) { this.problems.push('the game imported something new: ' + spec + ' (teach tools/check/world.js about it)'); throw new Error('unknown import'); }
    if (!this.opts.wire) throw new Error('offline (tools/check)');
    const joinRoom = this.opts.wire.joinRoom(this.name);
    const mod = new vm.SyntheticModule(['joinRoom'], function () { this.setExport('joinRoom', joinRoom); }, { context: this.ctx });
    await mod.link(() => {}); await mod.evaluate();
    return mod;
  }
}

// ---------------------------------------------------------------- the pretend network: messages arrive whole and in order
class Wire {
  constructor() { this.peers = new Map(); this.queue = []; }
  // joinRoom() as mp.js uses it: a room with the people in it, and actions that send to them
  joinRoom(id) {
    return (cfg, room) => {
      const actions = {}, me = { id, room, actions, onPeerJoin: null, onPeerLeave: null };
      me.getPeers = () => Object.fromEntries(this.others(me).map(p => [p.id, {}]));
      me.leave = () => this.leave(id);
      me.makeAction = name => (actions[name] = { onMessage: null, send: (data, o) => { this.queue.push({ from: me, name, data: this.copy(data), to: o && o.target }); return Promise.resolve(); } });
      if (!/^fc-/.test(room)) return me;           // the public list of games: nobody is there to hear it
      this.peers.set(id, me);
      this.queue.push({ hello: me });
      return me;
    };
  }
  others(me) { return [...this.peers.values()].filter(p => p !== me && p.room === me.room); }
  copy(d) { return ArrayBuffer.isView(d) ? Uint8Array.from(d) : JSON.parse(JSON.stringify(d)); }   // (what a real connection does to a message)
  leave(id) { const me = this.peers.get(id); this.peers.delete(id); for (const p of this.others(me)) if (p.onPeerLeave) p.onPeerLeave(id); }
  deliver() {
    while (this.queue.length) {
      const m = this.queue.shift();
      if (m.hello) { for (const p of this.others(m.hello)) { if (p.onPeerJoin) p.onPeerJoin(m.hello.id); if (m.hello.onPeerJoin) m.hello.onPeerJoin(p.id); } continue; }
      for (const p of this.others(m.from)) if (!m.to || m.to === p.id) { const a = p.actions[m.name]; if (a && a.onMessage) a.onMessage(this.copy(m.data), { peerId: m.from.id }); }
    }
  }
}
module.exports = { World, Wire, scriptList, REPO, GAME };
