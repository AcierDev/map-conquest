'use strict';
/*
 * The game log's only part inside the game: while someone plays, it sends a short note (who, how long, how far) to the
 * log, at 30 seconds, then every 2 minutes and when the page is left. (Loaded last, after game.js. See gamelog/README.md.)
 *
 * It only reads the game. It never changes the world, draws a random number, waits for an answer or shows an error:
 * if the log can't be reached the game doesn't notice. It does nothing except on the real site, so not on localhost,
 * in ?arena or ?bot worlds, in a browser run by a test program, or once __game.stopSaving() has been called.
 */
(() => {
  const LOG = 'https://map-conquest-gamelog.neuorescence.workers.dev/log';   // the address `npm run deploy` printed, with /log
  const SITE = 'yclen.github.io';
  const FIRST = 30, EVERY = 120, IDLE = 300;       // seconds: of play before the first note; between notes; without a touch or key = not playing

  const q = new URLSearchParams(location.search);
  if (location.hostname !== SITE || LOG.includes('CHANGE-ME') || navigator.webdriver || q.has('arena') || q.has('bot')) return;

  const random = bytes => Array.from(crypto.getRandomValues(new Uint8Array(bytes)), b => b.toString(16).padStart(2, '0')).join('');
  const read = (store, k) => { try { return JSON.parse(store.getItem(k)); } catch (e) { return null; } };
  const write = (store, k, v) => { try { store.setItem(k, JSON.stringify(v)); } catch (e) { /* storage blocked */ } };

  // This game's secret number, the same each time the player comes back to it. Your own world: until a new one is
  // started (its map differs, or its clock went back). Someone else's world: one per room, the last 20 kept.
  let own = null;
  function gameId() {
    const room = NET.role === 'guest' && NET.room;
    if (room) {
      const all = read(localStorage, 'mc-log-joined') || [], had = all.find(e => e[0] === room);
      if (had) return had[1];
      if (own && own.room === room) return own.id;   // (storage blocked: at least the same for this visit)
      own = { room, id: random(16) };
      write(localStorage, 'mc-log-joined', [...all, [room, own.id]].slice(-20));
      return own.id;
    }
    const g = own || read(localStorage, 'mc-log-own');
    own = g && g.map === SEED && game.time >= g.time - 60 ? g : { map: SEED, id: random(16) };
    own.time = Math.floor(game.time);
    write(localStorage, 'mc-log-own', own);
    return own.id;
  }
  // This visit: goes on through a reload, unless the page was away for half an hour
  let visit = null;
  function visitOf(id) {
    if (!visit) { const v = read(sessionStorage, 'mc-log-visit'); if (v && v.game === id && Date.now() - v.at < 1800e3) visit = v; }
    if (!visit || visit.game !== id) visit = { game: id, id: random(8), played: 0 };
    return visit;
  }

  function note() {
    const id = gameId(), v = visitOf(id);
    v.played += fresh; fresh = 0; v.at = Date.now();
    write(sessionStorage, 'mc-log-visit', v);
    const mine = myCountries(ME), people = Math.round(mine.reduce((a, c) => a + (c.people || 0), 0));
    const bots = new Set((game.bots || []).map(b => b.pid));
    const count = n => Math.max(0, Math.floor(n) || 0);
    return { v: 1, game: id, visit: v.id, name: typedName(),
      played: Math.min(86400, Math.round(v.played)), shared: NET.role === 'guest' || (game.players || []).some((p, k) => p && k !== ME && !bots.has(k)),
      phone: TOUCH, version: ['mp.js', 'game.js'].map(f => (/[?&]v=(\w+)/.exec((document.querySelector(`script[src*="${f}"]`) || { src: '' }).src) || [0, '0'])[1]).join('/'),
      map: SEED, time: count(game.time), people: count(people), peak: Math.max(count(people), count(peakOf(ME))),
      land: Math.min(100, Math.round(mine.reduce((a, c) => a + (c.tiles || 0), 0) / game.landTiles * 1000) / 10) || 0,
      moon: landedOn('moon', ME), cheat: isCheater(ME) };
  }
  // The name they typed, or '' (not the stand-in the game gives a player who typed none)
  function typedName() {
    let n = null;
    try { n = localStorage.getItem('mf-mp-name'); } catch (e) { /* storage blocked: the one in the world, if they're a guest */ }
    if (!n && NET.role === 'guest' && game.players && game.players[ME]) n = game.players[ME].name;
    return String(n || '').slice(0, 24);
  }

  let fresh = 0, total = 0, last = performance.now(), touched = last, sent = -1e9, failed = 0, stop = false;
  for (const ev of ['pointerdown', 'keydown', 'wheel']) addEventListener(ev, () => { touched = performance.now(); }, { passive: true, capture: true });
  // A guest still looking for the host has a stand-in world on their screen: not playing until they're in. (The game
  // also switches saving off for every guest, so only in your own world does that mean a test.)
  const playing = () => game.started && !game.over && !picking && (NET.role === 'guest' ? !!NET.debug.joinedAt : !noSave) && myCountries(ME).length > 0;
  function send(leaving) {
    const now = performance.now();
    if (stop || total < FIRST || now - sent < (leaving ? 20 : EVERY) * 1000 || !playing()) return;
    sent = now;
    // (text/plain: the browser sends it in one go, without asking the log for permission first. keepalive: it still goes out as the page closes)
    fetch(LOG, { method: 'POST', body: JSON.stringify(note()), keepalive: true, credentials: 'omit', referrerPolicy: 'no-referrer', priority: 'low',
      ...(AbortSignal.timeout && { signal: AbortSignal.timeout(15000) }) })
      .then(r => { if (r.ok) failed = 0; else if (r.status !== 429) failed++; }, () => { failed++; })
      .then(() => { if (failed >= 3) stop = true; });   // (the log is down or refuses: leave it alone until the page is next opened)
  }
  const safely = f => { try { f(); } catch (e) { stop = true; } };
  setInterval(() => safely(() => {
    const now = performance.now(), dt = Math.min(10, (now - last) / 1000);
    last = now;
    if (document.hidden || now - touched > IDLE * 1000 || !playing()) return;
    fresh += dt; total += dt;
    send(false);
  }), 5000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) safely(() => send(true)); });
  addEventListener('pagehide', () => safely(() => send(true)));
})();
