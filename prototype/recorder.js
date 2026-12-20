'use strict';
/*
 * The recorder: writes down every order the player gives and what was going on when they gave it, so the AI players can
 * learn from how people play. It is off for everyone, and only runs on a device that opened the owner's private
 * recording link (home/home.js keeps its key under mc-rec). It goes to the game log's /rec. (Loaded last.)
 *
 * It only reads the game: it never changes the world or draws a random number, and nothing that goes wrong in it
 * reaches the game. A recording is a list of events, each with g (the game's clock) and w (real seconds since the page opened):
 *   start   the world, the player's land and buildings
 *   order   c: the command, exactly as given; at: the place it was aimed at; sit: the situation just before it
 *   said    a message the game showed them ("not enough wood", "AI Player 7 attacks you")
 *   look    a card they opened: what they were interested in
 *   pick    what they picked to build, or put away
 *   state   every 15 s, the situation; every 2 minutes also where all their buildings are
 *   why     what they wrote themselves, by tapping the REC mark
 *   away / back   the page was left, or come back to
 */
(() => {
  const LOG = 'https://map-conquest-gamelog.neuorescence.workers.dev/rec', SITE = 'yclen.github.io';
  const STATE = 15, MAP = 120, SEND = 40, PART = 45000, KEEP = 300000;   // seconds between states, full lists and sendings; letters in one sending; letters kept for later
  const q = new URLSearchParams(location.search);
  let key = '';
  try { key = localStorage.getItem('mc-rec') || ''; } catch (e) { /* storage blocked */ }
  if (!key || location.hostname !== SITE || navigator.webdriver || q.has('arena') || q.has('bot')) return;

  const random = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => b.toString(16).padStart(2, '0')).join('');
  const safely = f => { try { return f(); } catch (e) { errors++; } };
  const R = (v, d = 0) => { const k = 10 ** d; return Math.round((+v || 0) * k) / k; };
  const xy = i => [i % W, (i / W) | 0];
  const rec = random(16), opened = performance.now();
  let errors = 0, events = [], size = 0, waiting = [], busy = false, lost = false, began = false, lastSend = opened, lastState = -1e9, lastMap = -1e9;

  // ---------- what was going on ----------
  // Other people's names are left out: they are "player 2". AI players keep theirs, which say how good they are.
  const isBot = p => (game.bots || []).some(b => b.pid === p);
  const who = p => p === ME ? 'me' : isBot(p) ? playerName(p) : `player ${p + 1}`;
  const unname = t => {
    (game.players || []).forEach((p, k) => { if (p && p.name && k !== ME && !isBot(k)) t = t.split(p.name).join(`player ${k + 1}`); });
    return t;
  };
  const ownerAt = i => owner[i] ? who(owner[i] - 1) : aiOf[i] ? 'nation ' + aiOf[i] : '';
  const radius = C => Math.sqrt(C.tiles / Math.PI);
  const round = (o, d = 0) => { const out = {}; for (const k in o || {}) if (typeof o[k] === 'number' && o[k]) out[k] = R(o[k], d); return out; };
  const GROUND = ['sea', 'grass', 'desert', 'mountain', 'ice', 'wall', 'space', 'lava'];

  function deposit(d, k, from) {                   // how far it is from the middle of `from`, and how much of it is whose
    let mine = 0, theirs = 0;
    for (const t of d.tiles) { if (owner[t] === ME + 1) mine++; else if (owner[t] || aiOf[t]) theirs++; }
    return { k, type: d.type, x: R(d.cx), y: R(d.cy), size: d.tiles.length, mine, theirs, ...(from && { away: R(Math.hypot(d.cx - from.lx, d.cy - from.ly) - radius(from)) }) };
  }
  function situation() {
    const mine = myCountries(ME), built = new Map(mine.map(C => [C, {}])), levels = new Map(mine.map(C => [C, []]));
    for (const b of game.buildings) {
      if (owner[b.i] !== ME + 1) continue;
      const C = countryAt(b.i), m = built.get(C);
      if (!m) continue;
      m[b.type] = (m[b.type] || 0) + 1;
      if (b.type === 'settlement') levels.get(C).push(cityLevel(b));
    }
    const lands = mine.map(C => ({ id: C.id, world: countryWorld(C).key, x: R(C.lx), y: R(C.ly), tiles: C.tiles, people: R(C.people), room: R(C.cap), free: R(freePeople(C)),
      have: round(C.res), store: Object.fromEntries(Object.keys(C.res || {}).map(r => [r, R(storeOf(C, r))])), making: round(C.prod, 2), power: round(C.mw, 1), built: built.get(C), cities: levels.get(C) }));
    // everyone close by: how big, how strong against you, and whether you're at war
    const myS = Math.max(1, strengthOf('p' + ME)), near = new Map();
    for (const o of game.countries) {
      if (!o.alive || !o.tiles || o.player === ME || o.player >= SYS) continue;
      for (const C of mine) {
        if (!onOneWorld(o, C)) continue;
        const gap = Math.hypot(o.lx - C.lx, o.ly - C.ly) - radius(C) - radius(o), had = near.get(o.player);
        if (gap < 120 && (!had || gap < had.gap)) near.set(o.player, { gap, o });
      }
    }
    const rivals = [...near].sort((a, b) => a[1].gap - b[1].gap).slice(0, 8).map(([p, { gap, o }]) => {
      const s = 'p' + p;
      return { p, who: who(p), gap: R(gap), x: R(o.lx), y: R(o.ly), tiles: o.tiles, people: R(o.people), strength: R(strengthOf(s) / myS, 2), war: warWith(s, ME) ? 1 : 0, truce: inTruce('p' + ME, s) ? 1 : 0, making: round(o.prod, 1) };
    });
    // the nearest deposits that still have something free, two of each kind
    const free = [], count = {}, home = mine[0];
    if (home) {
      const all = [];
      for (const C of mine) deposits.forEach((d, k) => { if (d.tiles.length && worldOf(d.tiles[0]) === countryWorld(C)) all.push([Math.hypot(d.cx - C.lx, d.cy - C.ly) - radius(C), d, k, C]); });
      all.sort((a, b) => a[0] - b[0]);
      const seen = new Set();
      for (const [away, d, k, C] of all) {
        if (away > 200) break;
        if ((count[d.type] || 0) >= 2 || seen.has(k)) continue;
        seen.add(k);
        const e = deposit(d, k, C);
        if (e.mine + e.theirs >= e.size) continue;
        count[d.type] = (count[d.type] || 0) + 1; free.push(e);
      }
    }
    const push = p => ({ to: [p.tx, p.ty], sent: R(p.start), left: R(p.budget), onto: ownerAt(idx(p.tx, p.ty)) });
    const going = [], coming = [];
    for (const p of game.pushes) {
      if (p.done) continue;
      const C = liveCountry(p.country);
      if (C && C.player === ME) going.push(push(p));
      else if (C && inb(p.tx, p.ty) && owner[idx(p.tx, p.ty)] === ME + 1) coming.push({ by: who(C.player), ...push(p) });
    }
    const shots = {};
    for (const m of game.missiles) if (m.player !== ME && inb(Math.floor(m.x1), Math.floor(m.y1)) && owner[idx(Math.floor(m.x1), Math.floor(m.y1))] === ME + 1) shots[m.w] = (shots[m.w] || 0) + 1;
    return { lands, rivals, free, going, coming, shots, offers: (game.offers || []).filter(o => o.to === ME).map(o => who(o.from)),
      trips: game.expeditions.filter(e => e.player === ME && !e.done).length + game.flights.filter(f => (f.player ?? 0) === ME && !f.done).length,
      peak: R(peakOf(ME)), view: { x: R(cam.x), y: R(cam.y), zoom: R(cam.zoom, 2) } };
  }
  // the place an order is aimed at: whose it is, how far past your border, what is worth having round it
  function place(c) {
    const i = Number.isInteger(c.i) ? c.i : Number.isFinite(c.x) && Number.isFinite(c.y) && inb(Math.floor(c.x), Math.floor(c.y)) ? idx(Math.floor(c.x), Math.floor(c.y)) : -1;
    if (i < 0) return undefined;
    const [x, y] = xy(i), b = buildingAt(i), home = myCountries(ME).filter(C => countryWorld(C) === worldOf(i)).sort((a, d) => Math.hypot(a.lx - x, a.ly - y) - Math.hypot(d.lx - x, d.ly - y))[0];
    const close = deposits.map((d, k) => [Math.hypot(d.cx - x, d.cy - y), d, k]).filter(e => e[0] < 25 && e[1].tiles.length).sort((a, d) => a[0] - d[0]).slice(0, 4);
    return { x, y, ground: GROUND[biome[i]] || '', owner: ownerAt(i), ...(b && { has: b.type }), ...(depositOf[i] >= 0 && deposits[depositOf[i]] && { on: deposits[depositOf[i]].type }),
      ...(home && { away: R(Math.hypot(home.lx - x, home.ly - y) - radius(home)) }), round: close.map(([far, d, k]) => ({ ...deposit(d, k), far: R(far) })) };
  }
  const buildings = () => game.buildings.filter(b => owner[b.i] === ME + 1).map(b => [b.type, ...xy(b.i), b.up || 1]);

  // ---------- writing it down ----------
  function add(e, o) {
    const s = JSON.stringify({ e, g: R(game.time, 3), w: R((performance.now() - opened) / 1000, 1), ...o });
    events.push(s); size += s.length;
    if (size > PART) pack();
  }
  function pack() {
    if (!events.length) return;
    waiting.push({ part: random(8), events });
    events = []; size = 0;
    let all = waiting.reduce((a, p) => a + p.events.join().length, 0);
    while (all > KEEP * 4 && waiting.length > 1) { all -= waiting.shift().events.join().length; lost = true; }   // (hours without internet: the oldest goes)
  }
  let name = '';
  const bodyOf = p => `{"v":1,"key":${JSON.stringify(key)},"rec":"${p.rec || rec}","part":"${p.part}","name":${JSON.stringify(p.name ?? name)},"map":${p.map ?? SEED},"version":"${p.version || version}","events":[${p.events.join()}]}`;
  const version = (/[?&]v=(\w+)/.exec((document.querySelector('script[src*="game.js"]') || { src: '' }).src) || [0, '0'])[1];
  async function send(leaving) {
    if (busy && !leaving) return;
    busy = true; lastSend = performance.now();
    try {
      for (const p of leaving ? waiting.slice(0, 1) : waiting.slice()) {
        const r = await fetch(LOG, { method: 'POST', body: bodyOf(p), keepalive: !!leaving, credentials: 'omit', referrerPolicy: 'no-referrer' });
        if (!r.ok && r.status !== 400) throw 0;    // (400: it will never be taken, so don't try for ever)
        if (!r.ok) lost = true;
        waiting = waiting.filter(x => x !== p); failed = false;
        if (!waiting.length) safely(() => localStorage.removeItem('mc-rec-wait'));
      }
    } catch (e) { failed = true; } finally { busy = false; mark(); }
  }
  let failed = false;
  function leave() {                               // what hasn't arrived is kept on this device, and sent the next time the game is opened
    pack();
    const keep = [];
    let n = 0;
    for (const p of waiting.slice().reverse()) { n += p.events.join().length; if (n > KEEP) break; keep.unshift({ rec, name, map: SEED, version, ...p }); }
    safely(() => { if (keep.length) localStorage.setItem('mc-rec-wait', JSON.stringify(keep)); });
    if (waiting.length) send(true);
  }
  safely(() => { waiting = (JSON.parse(localStorage.getItem('mc-rec-wait')) || []).filter(p => p && p.part && Array.isArray(p.events)); });

  // ---------- listening ----------
  // (the game's own functions are called just as before; this only notes that they were)
  const listen = (f, before) => { const was = window[f]; window[f] = function (...a) { if (began) safely(() => before(...a)); return was.apply(this, a); }; };
  const QUIET = /^(steer|throttle|engine|laser)$/;  // given many times a second: without the situation
  let lastSit = -1e9;
  listen('act', c => {
    const now = performance.now(), quiet = QUIET.test(c.t), full = !quiet && now - lastSit > 700;   // (the same situation isn't written twice)
    if (full) lastSit = now;
    add('order', { c, ...(!quiet && { at: place(c) }), ...(full && { sit: situation() }) });
  });
  let said = '', saidAt = 0;
  listen('toast', (msg, opt) => {
    if (PID !== ME && PID !== SYS) return;
    const now = performance.now();
    if (msg === said && now - saidAt < 8000) return;
    said = msg; saidAt = now;
    add('said', { text: unname(String(msg)).slice(0, 300), ...(opt && opt.alert && { alert: 1 }) });
  });
  listen('inspect', o => {
    if (!o || o === inspected) return;
    const p = Number.isInteger(o.i) ? xy(o.i) : [R(o.x ?? o.cx), R(o.y ?? o.cy)];
    add('look', { what: o.type || o.kind || '', x: p[0], y: p[1], ...(inb(p[0], p[1]) && { owner: ownerAt(idx(p[0], p[1])) }) });
  });
  listen('setTool', t => { if ((t || null) !== (game.tool || null)) add('pick', { tool: t || '' }); });

  // ---------- the mark on the screen ----------
  const el = document.createElement('button');
  el.id = 'recmark';
  el.title = 'This game is being recorded. Press to write down why you did something.';
  function mark() {
    el.textContent = failed ? '● REC (waiting to send)' : lost ? '● REC (part lost)' : '● REC';
    el.style.color = failed || lost ? '#ffd86a' : '#ff8d80';
  }
  el.addEventListener('click', () => {
    const t = prompt('Why did you just do that? (or: what are you planning?)');
    if (t && t.trim()) safely(() => { add('why', { text: t.trim().slice(0, 1000), sit: situation() }); pack(); send(); });
  });
  document.body.appendChild(el);
  mark();

  const ready = () => game.started && !picking && (NET.role === 'guest' ? !!NET.debug.joinedAt : !noSave) && myCountries(ME).length > 0;
  setInterval(() => safely(() => {
    const now = performance.now();
    if (!began) {
      if (!ready()) return;
      began = true;
      try { name = String(localStorage.getItem('mf-mp-name') || '').slice(0, 24); } catch (e) { /* storage blocked */ }
      add('start', { at: new Date().toISOString(), seed: SEED, map: [W, DISK_H], phone: TOUCH, screen: [innerWidth, innerHeight], guest: NET.role === 'guest', mood: game.botMood || '',
        bots: (game.bots || []).map(b => [b.pid, b.skill]), cheat: isCheater(ME), sit: situation(), buildings: buildings() });
      lastState = lastMap = now;
    }
    if (!document.hidden && now - lastState > STATE * 1000) {
      const map = now - lastMap > MAP * 1000;
      lastState = now; if (map) lastMap = now;
      add('state', { ...(game.over && { over: 1 }), ...(errors && { errors }), sit: situation(), ...(map && { buildings: buildings() }) });
    }
    if (now - lastSend > SEND * 1000) { pack(); if (waiting.length) send(); else lastSend = now; }
  }), 1000);
  document.addEventListener('visibilitychange', () => { if (began) safely(() => { add(document.hidden ? 'away' : 'back'); if (document.hidden) leave(); }); });
  addEventListener('pagehide', () => { if (began) safely(leave); });
})();
