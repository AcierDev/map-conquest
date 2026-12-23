'use strict';
/*
 * Shared worlds: play in the same world as your friends, each with an empire of your own, by sending them a link.
 * (Loaded before most of the game. Nothing here runs until game.js calls NET.boot(), so it can use everything the other
 * files set up.)
 *
 * How it stays in step: every screen runs the same simulation, step for step. The host's screen keeps time: for each
 * sim step it sends out a numbered packet with the commands (clicks, keys) to apply before that step, its own and its
 * guests'. A guest runs exactly those steps with exactly those commands, so its world stays the same as the host's,
 * and the world itself only has to be sent once: a full copy when someone joins. Every 5 s the host adds a fingerprint
 * of its world; a guest whose fingerprint differs asks for a fresh copy. The sim's random numbers come from one
 * seeded generator kept in the shared state (game.rs), so every screen draws the same ones.
 *
 * Links: the host plays at ?seed=S&host=ROOM and sends friends ?seed=S&join=ROOM.
 * Connection: Trystero (peer-to-peer WebRTC; screens find each other through public Nostr relays, no server of ours).
 */
const NET = (() => {
  const Q = new URLSearchParams(location.search);
  const JOIN = Q.get('join'), HOST = Q.get('host');
  const PROTO = 2;                                 // bumped whenever the packets or the sim change in a way old screens can't follow
  // The exact build this screen runs: the ?v= numbers of mp.js and game.js, which go up with every change to any
  // file of the game: all of them always have the same number (tools/bump.js). A host
  // and a guest on different builds would run different rules and keep falling out of step (say, a city's hit points
  // dropping on one screen and coming back with every fresh copy from the other), so they refuse each other instead.
  // (Read when needed: game.js's tag isn't on the page yet while this file runs.)
  const build = () => ['mp.js', 'game.js'].map(f => {
    const s = document.querySelector(`script[src*="${f}"]`), m = s && /[?&]v=(\w+)/.exec(s.getAttribute('src'));
    return m ? m[1] : '?';
  }).join('/');
  const OTHER_BUILD = 'This game is running a different version from yours. The host needs to reload their page, then you can join again.';
  // which build is newer: compare the game.js numbers, then mp.js (>0: a is newer, <0: b is newer, 0: can't tell)
  const newer = (a, b) => {
    const p = s => String(s || '').split('/').map(Number);
    const [am, ag] = p(a), [bm, bg] = p(b);
    return Number.isFinite(ag) && Number.isFinite(bg) && ag !== bg ? ag - bg : Number.isFinite(am) && Number.isFinite(bm) ? am - bm : 0;
  };
  const HOST_OLD = 'The host is on an older version of the game. We\'ve asked them to reload their page (their world is saved). Try joining again in a moment.';
  const ME_OLD = 'Your page is on an older version of the game than this world. Reload to update, then join again.';
  // Host: someone on a newer version knocked. Ask (once until answered) to reload; the world saves itself as the page closes.
  function askHostReload(name) {
    if (document.getElementById('mp-update')) return;
    style();
    const box = el(`<div id="mp-update"><b></b><p>The game has been updated. Reload your page to update and let them in: your world is saved and stays open.</p><div><button class="mp-go">Reload now</button><button class="mp-later">Later</button></div></div>`);
    box.querySelector('b').textContent = `${String(name || 'Someone').slice(0, 24)} is trying to join`;
    box.querySelector('.mp-go').onclick = () => location.reload();
    box.querySelector('.mp-later').onclick = () => box.remove();
    document.body.appendChild(box);
  }
  const LIB = 'https://cdn.jsdelivr.net/npm/trystero@0.26.0/+esm';
  const HASH_EVERY = 100;                          // sim steps between world fingerprints (5 s)
  const MAX_PLAYERS = 8;
  // The host's steps stopped coming (their tab closed, crashed or lost its connection): the world waits. If the same
  // host comes back, carry on; if they reopen the world (a new page), say hello to it and get a fresh copy.
  function loseHost() {
    welcomed = false; lostHost = true;
    style();
    hideOverlay();
    document.body.appendChild(el(`<div id="mp-ov"><div class="mp-card"><h2>Waiting for the host</h2><p>The world runs on the host's screen, and it has stopped (their game was closed or lost its connection). This page rejoins by itself when they open the world again.</p><div class="mp-st" id="mp-st"></div><button class="mp-go mp-leave" onclick="location.href='../'">Leave world</button></div></div>`));
    if (room) for (const p of Object.keys(room.getPeers())) if (p !== hostPeer) sayHello(p);
  }
  const S = {
    on: !!JOIN,                                    // a guest is "on" from the start: its own world doesn't run, the host's does
    role: JOIN ? 'guest' : null, room: JOIN || null,
    T: 0,                                          // the last sim step run here
    act, frame, boot, host: startHosting, debug: {},
    chat: on => toggleChat(on),                    // opens (or closes) the chat box: for buttons elsewhere, like the phones' Players tab
    invite: () => showInvite(),                    // the host's invite link (the waiting card's Invite friends button)
    here: () => S.role === 'host' ? [0, ...new Set(members.values())] : S.online ? [...S.online] : null,   // the players with the world open now (null: not heard yet)
  };
  let room = null, tx = {};                        // the Trystero room and its actions
  // host
  let queued = [], inbox = [], joins = [], resyncs = [], out = [];
  const members = new Map();                       // peerId -> pid (guests who've joined)
  let tokens = {};                                 // a guest's token -> their pid (so they get their empire back)
  // guest
  let hostPeer = null, inq = [], welcomed = false, snapT = -1, lastResync = -1e9, helloTimer = 0;
  let lastTickAt = 0, lostHost = false;            // (when the host's steps last came in; whether they've stopped)

  // ---------------------------------------------------------------- commands
  function act(cmd) {
    if (S.role === 'host') {                       // applied right away here, and sent out with the next step
      const r = applyCommand(ME, cmd);
      queued.push([ME, cmd]);
      return r;
    }
    if (welcomed && tx.cmd && hostPeer) tx.cmd.send(cmd, { target: hostPeer });
  }

  // ---------------------------------------------------------------- the frame loop (game.js calls this instead of ticking)
  function frame(acc, step) {
    if (S.role === 'host') {
      for (let n = 0; acc >= step && n < 3; n++) { acc -= step; hostStep(step); }
      if (out.length) { if (tx.ticks) tx.ticks.send(out); out = []; }
      return acc;
    }
    if (S.debug.joinedAt && !lostHost && performance.now() - lastTickAt > 9000) loseHost();
    if (!welcomed) {
      if (!lostHost && S.debug.joinedAt && performance.now() - lastResync > 9000) askResync();
      return 0;
    }
    feedSteer(); feedLaser();                      // (a warship's laser, held: its aim goes out as a command too)
    // A burst after a network stall can mean 80 simulation steps before the next paint. On phones, yield
    // between ticks once catch-up has used 8 ms. Keep the remaining packets in order for the next frame.
    const deadline = TOUCH && !document.hidden && inq.length > 6 ? performance.now() + 8 : 0;
    let n = 0;
    while (inq.length && n < 80 && ((acc >= step && n < 3) || inq.length > 6)) {
      if (deadline && n && performance.now() >= deadline) break;
      // A delayed batch can straddle a snapshot or overlap an earlier batch. Never replay commands or skip time.
      const pkt = inq[0].p;
      if (pkt.T <= S.T) { inq.shift(); continue; }
      if (pkt.T !== S.T + 1) { askResync(); break; }
      acc = Math.max(0, acc - step);
      inq.shift();
      guestStep(pkt, step);
      n++;
      if (!welcomed) break;                        // a fresh copy was asked for: wait for it
    }
    if (!inq.length && acc > step) acc = step;
    return acc;
  }
  function hostStep(step) {
    feedSteer(); feedLaser();
    const came = inbox;
    inbox = [];
    // each goes out to the guests whatever it did here, even if it went wrong partway: there it goes wrong at the same point
    for (const [pid, cmd] of came) { queued.push([pid, cmd]); applyCommand(pid, cmd); }
    const sync = joins.length || resyncs.length;
    for (const j of joins) if (j.isNew) { const c = { t: 'join', name: j.name, col: j.col, pick: 1 }; applyCommand(j.pid, c); queued.push([j.pid, c]); }
    const pkt = { T: ++S.T, c: queued };
    queued = [];
    simTick(step);
    if (sync) {                                    // everyone rebuilds their caches after this step, then the copies go out
      pkt.z = 1;
      resetSimCaches();
      const to = [...joins.map(j => [j.peer, j.pid]), ...resyncs.map(p => [p, members.get(p)])];
      joins = []; resyncs = [];
      sendSnap(to);
    }
    // A guest starts from a snapshot on the step it joins. Until then nobody needs ticks or the full map hash.
    if (!members.size) return;
    if (S.T % HASH_EVERY === 0) pkt.h = worldHash();
    out.push(pkt);
  }
  function guestStep(pkt, step) {
    for (const [pid, cmd] of pkt.c) applyCommand(pid, cmd);
    simTick(step);
    if (pkt.z) resetSimCaches();
    S.T = pkt.T;
    if (pkt.h != null) {
      const h = worldHash();
      if (h !== pkt.h) {
        console.warn(`Shared world: out of step at step ${pkt.T} (${h} here, ${pkt.h} at the host): asking for a fresh copy`);
        S.debug.desyncs = (S.debug.desyncs || 0) + 1;
        askResync();
      }
    }
  }
  function askResync() {
    if (performance.now() - lastResync < 4000) return;
    lastResync = performance.now();
    welcomed = false;
    status('Catching up with the host…');
    tx.resync.send(1, { target: hostPeer });
  }

  // ---------------------------------------------------------------- the world as a copy (snapshot)
  // Everything the sim reads that changes as it runs: the game object (but not this screen's own view of it), the
  // tile maps, the frontier and a few counters. Encoded as a graph, so things kept in two places stay one thing.
  const LOCAL = new Set(['active', 'sendPct', 'tool', 'bridgeStart', 'bars', 'useTick', 'seenTech', 'aiming', 'aimKind', 'lastBuilt',
    'selection', 'flying', 'savedAt', 'over', 'unlocked', 'peakPop', 'population']);
  const ARRAYS = () => ({ owner, countryOf, building, wallAt, bridgeAt, bridgeWide, bridgeEnd, depositOf });
  function snapRoots() {
    const g = {};
    for (const k of Object.keys(game)) if (!LOCAL.has(k)) g[k] = game[k];
    return { game: g, arr: ARRAYS(), frontier, pfront,
      vars: { rocketCount, pushId, expeditionId, netTimer, landTimer, fireTimer, settleSid,
        landFullAt, capitalTile, spawn, landRoot } };
  }
  function applyRoots(R) {
    for (const k of Object.keys(game)) if (!LOCAL.has(k) && !(k in R.game)) delete game[k];
    for (const k of Object.keys(R.game)) game[k] = R.game[k];
    const A = ARRAYS();
    for (const k in R.arr) A[k].set(R.arr[k]);
    frontier.clear();
    for (const i of R.frontier) frontier.add(i);
    pfront.clear();
    for (const i of R.pfront || []) pfront.add(i);   // players' shared borders (where one can push into another)
    const V = R.vars;
    rocketCount = V.rocketCount; pushId = V.pushId;
    expeditionId = V.expeditionId; netTimer = V.netTimer; landTimer = V.landTimer; fireTimer = V.fireTimer || 0;
    settleSid = V.settleSid; landFullAt = V.landFullAt; capitalTile = V.capitalTile; spawn = V.spawn; landRoot = V.landRoot;
    // this screen's own view: nothing driven or aimed, the HUD on one of its own countries, the land repainted
    game.flying = null; closeDest(); watched = null; game.aiming = false; game.over = false; game.bridgeStart = null; game.selection = [];
    clearLayers();
    findLived();
    for (const [a, b] of LIVED) for (let t = a; t < b; t++) if (owner[t]) paintTerr(t);
    resetSimCaches();
  }
  function encode(v) {
    const ids = new Map();
    let next = 0;
    const walk = x => {
      if (x === null) return null;
      switch (typeof x) {
        case 'number': return Number.isFinite(x) ? (Object.is(x, -0) ? { $n: '-0' } : x) : { $n: String(x) };
        case 'string': case 'boolean': return x;
        case 'object': break;
        default: return { $u: 1 };                 // undefined (and functions, which the sim state shouldn't hold)
      }
      if (ids.has(x)) return { $r: ids.get(x) };
      const id = next++;
      ids.set(x, id);
      if (ArrayBuffer.isView(x)) return { $t: x.constructor.name, $i: id, v: rle(x) };
      if (Array.isArray(x)) return { $a: id, v: Array.from(x, walk) };
      if (x instanceof Set) return { $s: id, v: [...x].map(walk) };
      if (x instanceof Map) return { $m: id, v: [...x].map(([k, y]) => [walk(k), walk(y)]) };
      const o = {};
      for (const k of Object.keys(x)) o[k] = walk(x[k]);
      return { $o: id, v: o };
    };
    return walk(v);
  }
  function decode(root) {
    const refs = [];
    const walk = x => {
      if (x === null || typeof x !== 'object') return x;
      if ('$n' in x) return x.$n === '-0' ? -0 : Number(x.$n);
      if ('$u' in x) return undefined;
      if ('$r' in x) return refs[x.$r];
      if ('$t' in x) { const a = unrle(x.v, globalThis[x.$t]); refs[x.$i] = a; return a; }
      if ('$a' in x) { const a = []; refs[x.$a] = a; for (const e of x.v) a.push(walk(e)); return a; }
      if ('$s' in x) { const s = new Set(); refs[x.$s] = s; for (const e of x.v) s.add(walk(e)); return s; }
      if ('$m' in x) { const m = new Map(); refs[x.$m] = m; for (const [k, e] of x.v) m.set(walk(k), walk(e)); return m; }
      const o = {};
      refs[x.$o] = o;
      for (const k of Object.keys(x.v)) o[k] = walk(x.v[k]);
      return o;
    };
    return walk(root);
  }
  function rle(a) {                                // [value, run, value, run, ...]
    // Most tile maps are long runs of empty ground. Check a whole word first, only walking individual
    // tiles when the run changes. The packed comparison works in both byte orders.
    if ((a instanceof Uint8Array || a instanceof Int16Array) && a.length >= 4096 && !(a.byteOffset % 4) && !(a.byteLength % 4)) {
      const words = new Uint32Array(a.buffer, a.byteOffset, a.byteLength / 4);
      const stride = 4 / a.BYTES_PER_ELEMENT, repeat = stride === 4 ? 0x01010101 : 0x00010001;
      const r = [];
      let start = 0, prev = a[0], packed = Math.imul(prev & 0xffff, repeat) >>> 0;
      for (let k = 0; k < words.length; k++) {
        if (words[k] === packed) continue;
        const end = (k + 1) * stride;
        for (let i = end - stride; i < end; i++) {
          if (a[i] === prev) continue;
          r.push(prev, i - start);
          prev = a[i]; start = i;
        }
        packed = Math.imul(prev & 0xffff, repeat) >>> 0;
      }
      r.push(prev, a.length - start);
      return { n: a.length, r };
    }
    const r = [];
    let prev = a[0], n = 0;
    for (let i = 0; i < a.length; i++) { if (a[i] === prev) { n++; continue; } r.push(prev, n); prev = a[i]; n = 1; }
    if (a.length) r.push(prev, n);
    return { n: a.length, r };
  }
  function unrle({ n, r }, Type) {
    const a = new Type(n);
    for (let k = 0, i = 0; k < r.length; k += 2) { a.fill(r[k], i, i + r[k + 1]); i += r[k + 1]; }
    return a;
  }
  async function gzip(str) { return new Uint8Array(await new Response(new Blob([str]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()); }
  async function gunzip(bytes) { return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text(); }
  // a packet of bytes: [4-byte header length][header JSON][gzipped world]
  function pack(head, body) {
    const h = new TextEncoder().encode(JSON.stringify(head)), out = new Uint8Array(4 + h.length + body.length);
    new DataView(out.buffer).setUint32(0, h.length);
    out.set(h, 4); out.set(body, 4 + h.length);
    return out;
  }
  function unpack(bytes) {
    const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes), n = new DataView(b.buffer, b.byteOffset).getUint32(0);
    return [JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n))), b.subarray(4 + n)];
  }
  function snapshotText() { return JSON.stringify(encode(snapRoots())); }   // (taken right now; sent later)
  function sendSnap(to) {
    if (!to.length) return;
    const T = S.T, text = snapshotText();
    gzip(text).then(body => {
      for (const [peer, pid] of to) if (peer && pid != null && members.get(peer) === pid) {
        tx.snap.send(pack({ T, pid, v: PROTO, build: build() }, body), { target: peer });
        if (chatLog.length) tx.chat.send({ old: 1, list: chatLog.slice(-CHAT_KEEP).map(c => ({ pid: c.pid, text: c.text })) }, { target: peer });   // (what was said before they came)
      }
      S.debug.lastSnap = { T, raw: text.length, gz: body.length };
    });
  }
  async function takeSnap(bytes, peer) {
    const [head, body] = unpack(bytes);
    if (head.v !== PROTO || head.build !== build()) { const d = newer(head.build, build()); return refuse(d < 0 || !head.build ? HOST_OLD.replace(/ We've asked.*\(their world is saved\)\./, ' They need to reload their page.') : d > 0 ? ME_OLD : OTHER_BUILD); }   // (an older host sends no build at all)
    const text = await gunzip(body);
    // Decompression is asynchronous. A newer copy may already be playing, or the host may have left.
    if (peer !== hostPeer || (snapT >= 0 && head.T < S.T)) return;
    const roots = decode(JSON.parse(text));
    const first = !S.debug.joinedAt;
    ME = PID = head.pid;                            // this screen plays as its own player from now on
    applyRoots(roots);
    useSharedRandom();
    S.T = snapT = head.T;
    inq = inq.filter(e => e.peer === hostPeer && e.p.T > snapT);
    welcomed = true; lostHost = false; lastTickAt = performance.now();
    S.debug.joinedAt = S.debug.joinedAt || Date.now();
    hideOverlay();
    game.peakPop = peakOf(ME); game.unlocked = new Set(); checkUnlocks(true); renderNewBadges();
    const c = myCountries()[0];
    if (c) {
      // The host may have accepted our spawn while we were disconnected.
      hidePick(); hideDied();
      game.active = c.id;
      if (first) flyCam(c.lx, c.ly, CFG.startZoom);
    } else if (game.lobby) {                       // a new game, not started yet: pick where to start, with everyone else
      hideDied();
      showLobby();
    } else if (game.players[ME] && game.players[ME].pick) {
      hideDied();
      if (picking && picking.mode !== 'join') hidePick();
      showPick('join');
    }
    renderPlayers();
  }

  // ---------------------------------------------------------------- the world's fingerprint
  const f64 = new Float64Array(1), f32 = new Uint32Array(f64.buffer);
  // Keep this million-word loop in signed 32-bit arithmetic with a local accumulator.
  function hashTiles() {
    let h = 2166136261 | 0;
    for (const a of [owner, building, countryOf]) {
      const u = new Uint32Array(a.buffer, a.byteOffset, a.byteLength >> 2);
      for (let i = 0; i < u.length; i++) h = Math.imul(h ^ u[i], 16777619);
    }
    return h;
  }
  function worldHash() {
    let h = hashTiles();
    const word = w => { h = Math.imul(h ^ w, 16777619); };
    const num = x => { f64[0] = +x || 0; word(f32[0]); word(f32[1]); };
    num(game.time); num(game.rs); num(game.buildings.length); word(wallHash());
    for (const c of game.countries) { num(c.alive ? 1 : 0); num(c.people); num(c.tiles); for (const r in c.res) num(c.res[r]);
      if (c.supplyPlan) {
        word(c.id); word(c.supplyPlan.hub ? 1 : 0);
        for (const r of CARGO_RES) { word(c.supplyPlan.targets[r] || 0); word(c.supplyPlan.reserves[r] || 0); }
      }
    }
    num((game.truces || []).length); num((game.offers || []).length);   // truces and open offers
    for (const e of game.expeditions) { num(e.x); num(e.y); num(e.n); }
    for (const p of game.pushes) { num(p.budget); num(p.work); }
    for (const f of game.flights) { num(f.x); num(f.y); num(f.fuel); }
    for (const L of game.links) num(L.t);
    for (const b of game.buildings) if (b.harm) { num(b.i); num(b.harm); }   // damaged cities' hit points
    return h >>> 0;
  }

  // ---------------------------------------------------------------- the shared random numbers
  function sharedRand() {                          // mulberry32, its state in game.rs
    const a = game.rs = (game.rs + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function useSharedRandom() { simRand = sharedRand; pushRand = sharedRand; }

  // ---------------------------------------------------------------- hosting
  const newRoom = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), b => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
  const inviteLink = () => `${location.origin}${location.pathname}?seed=${SEED}&join=${S.room}`;
  function startHosting(code) {
    if (S.role) return;
    S.role = 'host'; S.on = true; S.room = code || newRoom();
    if (!game.players || !game.players[0]) {       // the world becomes shared: you're player 1 (id 0)
      // (a new world already lists its AI players, from player id 8 on: you join them)
      (game.players || (game.players = []))[0] = { name: localName() || 'Host', col: PLAYER_COL[0] };
      if (!game.peaks) game.peaks = [game.peakPop];
      if (game.rs == null) game.rs = (crypto.getRandomValues(new Uint32Array(1))[0] | 0) || 1;
    } else if (localName()) game.players[0].name = localName();
    useSharedRandom();
    try { tokens = JSON.parse(localStorage.getItem('mf-mp-tokens-' + S.room)) || {}; } catch (e) { tokens = {}; }
    history.replaceState(null, '', `${location.pathname}?seed=${SEED}&host=${S.room}`);
    try { localStorage.setItem('mf-mp-myroom', JSON.stringify({ seed: SEED, room: S.room })); } catch (e) { /* storage blocked */ }
    saveGame();
    connect();
    renderPlayers();
    backgroundTicker();
    setInterval(stayAwake, 5000);
    document.addEventListener('visibilitychange', stayAwake);
    document.addEventListener('pointerdown', stayAwake);   // (some phones only allow it on a tap)
  }
  // A phone that dims and locks stops the world for everyone in it, so the host's screen stays on while anyone else is
  // playing, or while the lobby waits for them. Alone, it sleeps as usual (the battery). The browser lets go of it by
  // itself when the page is hidden; not every browser has it, and one low on battery may say no.
  let awake = null, waking = false;
  async function stayAwake() {
    const want = !document.hidden && (members.size > 0 || !!game.lobby);
    if (!want) { if (awake) { const w = awake; awake = null; w.release().catch(() => {}); } return; }
    if (awake || waking || !navigator.wakeLock) return;
    waking = true;
    try {
      const w = awake = await navigator.wakeLock.request('screen');
      w.addEventListener('release', () => { if (awake === w) awake = null; });
    } catch (e) { /* refused: asked again in a moment */ }
    waking = false;
  }
  // A hidden tab gets no animation frames, and its timers are slowed to once a second: the host's world would stop for
  // everyone whenever the host looked at another tab (and a guest would fall behind). So while hidden, a tiny worker
  // (never slowed) keeps time instead.
  function backgroundTicker() {
    let last = performance.now(), acc = 0;
    const w = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 50)'], { type: 'text/javascript' })));
    w.onmessage = () => {
      const now = performance.now(), dt = Math.min(0.25, (now - last) / 1000);
      last = now;
      if (!document.hidden) { acc = 0; return; }   // visible: the normal frame loop keeps time
      acc = frame(acc + dt, 1 / CFG.tickHz);
    };
  }
  function queueCopy(peer) {
    if (members.has(peer) && !joins.some(j => j.peer === peer) && !resyncs.includes(peer)) resyncs.push(peer);
  }
  function freeSeat() {
    const online = new Set(members.values());
    for (let pid = 1; pid < MAX_PLAYERS; pid++) {
      const p = game.players[pid];
      // Someone who closed the tab before ever choosing a spot shouldn't use up a seat forever.
      if (online.has(pid) || inbox.some(([p]) => p === pid)) continue;
      if (!p || (p.pick && !peakOf(pid) && !myCountries(pid).length)) return pid;
    }
    return null;
  }
  function onHello(msg, peer) {
    if (!msg || msg.v !== PROTO || msg.build !== build()) {
      if (msg && newer(msg.build, build()) > 0) askHostReload(msg.name);   // they have the newer game: this page should update
      return tx.nope.send({ why: 'version', build: build() }, { target: peer });
    }
    // Connecting and enumerating existing peers can both trigger hello before the next simulation step.
    if (members.has(peer)) return queueCopy(peer);
    let pid = typeof msg.token === 'string' ? tokens[msg.token] : undefined, isNew = false;
    if (Number.isInteger(pid) && [...members.values()].includes(pid)) {
      members.set(peer, pid);
      return queueCopy(peer);
    }
    if (!Number.isInteger(pid) || !game.players[pid]) {
      pid = freeSeat();
      if (pid == null) return tx.nope.send({ why: 'full' }, { target: peer });
      isNew = true;
      for (const key of Object.keys(tokens)) if (tokens[key] === pid) delete tokens[key];
      tokens[msg.token] = pid;
      try { localStorage.setItem('mf-mp-tokens-' + S.room, JSON.stringify(tokens)); } catch (e) { /* storage blocked */ }
    } else if (!myCountries(pid).length) isNew = true;   // came back with nothing left: a fresh start
    members.set(peer, pid);
    const col = okCol(msg.col) && !game.players.some((p, k) => p && k !== pid && String(p.col) === String(msg.col)) ? msg.col : null;
    joins.push({ peer, pid, isNew, name: (typeof msg.name === 'string' && msg.name.slice(0, 24)) || `Player ${pid + 1}`, col });
    if (!isNew) asPlayer(SYS, () => toast(`${playerName(pid)} is back`, { list: true }));
    renderPlayers();
  }
  function guestLeft(peer) {
    const pid = members.get(peer);
    if (pid == null) return;
    members.delete(peer);
    resyncs = resyncs.filter(p => p !== peer);
    if ([...members.values()].includes(pid)) return;   // another tab is still playing
    joins = joins.filter(j => j.pid !== pid);
    // A closed tab can't send key-up or mouse-up. Release held controls after any commands already in flight.
    for (const f of game.flights) if (f.player === pid && f.ship && !f.done) {
      inbox.push([pid, { t: 'steer', v: 'f', id: f.n, k: 0 }]);
      inbox.push([pid, { t: 'laser', id: f.n, on: false }]);
    }
    if (game.players[pid] && myCountries(pid).length) asPlayer(SYS, () => toast(`${playerName(pid)} left (their empire stays)`, { list: true }));
    renderPlayers();
  }

  // ---------------------------------------------------------------- the connection
  let offlineSaid = false;
  async function connect() {
    status(S.role === 'host' ? 'Opening your world to friends…' : 'Connecting…');
    let lib;
    try {
      lib = await import(LIB);
      room = lib.joinRoom({ appId: 'factory-conquest-shared-worlds' }, 'fc-' + S.room);
    }
    catch (e) {
      // offline (or the library's CDN is down): a host just plays on, unlisted, and tries again in a while
      if (S.role === 'host') {
        status('');
        if (!offlineSaid) { offlineSaid = true; toast("You're offline, so this game isn't listed for others to join. It will be once you're back online.", { alert: true, cat: 'other' }); }
        return setTimeout(connect, 30000);
      }
      return refuse('Could not load the multiplayer library. Check your connection and reload.');
    }
    for (const a of ['hello', 'nope', 'ticks', 'cmd', 'snap', 'resync', 'who', 'chat']) tx[a] = room.makeAction(a);
    if (S.role === 'host') {
      tx.hello.onMessage = (m, { peerId }) => onHello(m, peerId);
      tx.chat.onMessage = (text, { peerId }) => { const pid = members.get(peerId); if (pid != null && typeof text === 'string') postChat(pid, text); };
      tx.cmd.onMessage = (cmd, { peerId }) => {
        const pid = members.get(peerId);
        if (pid == null || !cmd || typeof cmd !== 'object' || typeof cmd.t !== 'string' || cmd.t === 'join' || cmd.t === 'addbot') return;
        inbox.push([pid, cmd]);
      };
      tx.resync.onMessage = (m, { peerId }) => queueCopy(peerId);
      room.onPeerLeave = guestLeft;
      status('');
      if (offlineSaid) toast('Back online: your game is listed under Join a game now.', { good: true });
      lobbyAnnounce(lib);
    } else {
      tx.nope.onMessage = m => {
        if (m && m.why === 'full') return refuse('This world is full.');
        const d = m ? newer(m.build, build()) : 0;   // who's out of date: the host (asked to reload) or this page
        refuse(d < 0 ? HOST_OLD : d > 0 ? ME_OLD : OTHER_BUILD);
      };
      tx.ticks.onMessage = (batch, { peerId }) => {
        if (!Array.isArray(batch) || !batch.length) return;
        if (welcomed && peerId !== hostPeer) return;
        if (lostHost && peerId === hostPeer && snapT >= 0) { welcomed = true; lostHost = false; hideOverlay(); }   // the same host, back
        if (peerId === hostPeer) lastTickAt = performance.now();
        for (const p of batch) inq.push({ p, peer: peerId });   // (until the world arrives, from anyone: sorted out then)
        if (!welcomed && inq.length > 4000) inq.splice(0, inq.length - 4000);
        if (!welcomed && !S.debug.joinedAt) status('Found the host, waiting for the world…');
      };
      const takeChat = m => {
        if (!m || !Array.isArray(m.list) || (m.old && chatLog.length)) return;   // (a fresh copy of the world after a hiccup brings the old messages again)
        for (const c of m.list.slice(-CHAT_KEEP)) if (c && Number.isInteger(c.pid) && typeof c.text === 'string') addChat({ pid: c.pid, text: cleanChat(c.text) }, !m.old);
      };
      const earlyChat = {};                        // (what was said before you came can overtake the world on its way here)
      tx.snap.onMessage = (bytes, { peerId }) => {
        if (hostPeer && peerId !== hostPeer && !lostHost) return;
        if (hostPeer !== peerId) snapT = -1;
        hostPeer = peerId;
        if (earlyChat[peerId]) { takeChat(earlyChat[peerId]); delete earlyChat[peerId]; }
        takeSnap(bytes, peerId).catch(e => { console.error(e); refuse('The world did not arrive whole. Reload to try again.'); });
      };
      tx.who.onMessage = (m, { peerId }) => { if (peerId === hostPeer) { S.online = m; renderPlayers(); } };
      tx.chat.onMessage = (m, { peerId }) => {     // only the host's copies count: it puts the right name on each message
        if (peerId === hostPeer) takeChat(m);
        else if (m && m.old && !hostPeer) earlyChat[peerId] = m;
      };
      room.onPeerJoin = peer => { if (!welcomed) sayHello(peer); };
      room.onPeerLeave = peer => {
        if (peer !== hostPeer) return;
        hostPeer = null;
        inq = [];
        loseHost();                               // also while waiting for a replacement snapshot
      };
      for (const p of Object.keys(room.getPeers ? room.getPeers() : {})) sayHello(p);
      clearInterval(helloTimer);
      helloTimer = setInterval(() => { if (S.debug.joinedAt) return clearInterval(helloTimer); status('Still looking for the host… (their game has to be open)'); }, 15000);
    }
    setInterval(() => { if (S.role === 'host' && tx.who) tx.who.send([0, ...members.values()]); }, 3000);
    setInterval(renderPlayers, 1500);               // (players come and go between frames: keep the list fresh)
  }
  // Every shared world is public: it announces itself every few seconds in the home page's lobby room (home/home.js
  // lists what it hears, and drops a game it hasn't heard from in 15 s).
  const LOBBY_ROOM = 'map-conquest-lobby-v1';
  function lobbyAnnounce(lib) {
    let lobby;
    try { lobby = lib.joinRoom({ appId: 'factory-conquest-shared-worlds' }, LOBBY_ROOM); } catch (e) { return console.warn('Lobby:', e); }
    const ad = lobby.makeAction('ad');
    const since = Date.now();
    const gname = () => {
      let n = null;
      try { n = localStorage.getItem('mf-mp-gname-' + S.room); } catch (e) { /* storage blocked */ }
      return (n || `${(game.players && game.players[0] && game.players[0].name) || 'Host'}'s world`).slice(0, 32);
    };
    const card = () => ({
      v: 1, proto: PROTO, room: S.room, seed: SEED, name: gname(), host: (game.players && game.players[0] && game.players[0].name) || 'Host',
      col: (game.players && game.players[0] && game.players[0].col) || PLAYER_COL[0],
      players: 1 + new Set(members.values()).size, max: MAX_PLAYERS, full: freeSeat() == null,
      since: S.debug.since || (S.debug.since = since), opened: Math.round(performance.timeOrigin),
    });
    const send = target => { try { ad.send(card(), target ? { target } : undefined); } catch (e) { /* not connected yet */ } };
    lobby.onPeerJoin = peer => send(peer);         // someone opened the home page: show up right away
    const timer = setInterval(() => send(), 4000);
    // Leaving (or closing the tab): tell the home pages it's gone, drop out of the lobby (so they see us leave even if
    // that last message doesn't make it), and note it here so this device's own home page won't list it any more.
    S.lobbyClose = () => {
      if (S.lobbyClosed) return; S.lobbyClosed = 1;
      clearInterval(timer);
      try { ad.send({ ...card(), closed: 1 }); } catch (e) { /* */ }
      try { localStorage.setItem('mf-mp-left', JSON.stringify({ room: S.room, opened: Math.round(performance.timeOrigin) })); } catch (e) { /* */ }
      setTimeout(() => { try { lobby.leave(); } catch (e) { /* */ } }, 150);
    };
    addEventListener('pagehide', () => S.lobbyClose());
    S.debug.lobby = lobby;
  }
  function sayHello(peer) {
    tx.hello.send({ v: PROTO, build: build(), token: myToken(), name: localName() || 'Friend', col: myCol }, { target: peer });
  }
  let sessionToken, sessionName;
  const myToken = () => {
    if (sessionToken) return sessionToken;
    const k = 'mf-mp-me-' + S.room;
    let t = null;
    try { t = localStorage.getItem(k); } catch (e) { /* storage blocked */ }
    if (!t) { t = Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join(''); try { localStorage.setItem(k, t); } catch (e) { /* */ } }
    sessionToken = t;
    return sessionToken;
  };
  const localName = () => { try { return sessionName || localStorage.getItem('mf-mp-name') || ''; } catch (e) { return ''; } };

  // ---------------------------------------------------------------- chat
  // Everyone in the world can read what anyone types. A guest's message goes to the host, which puts the sender's name
  // on it (so nobody can pretend to be someone else), keeps it short and not too frequent, and sends it to everyone.
  // It never touches the world itself, so it can't put anyone out of step. Messages show in the middle of the screen
  // for a few seconds; the chat box shows the last few while it's open.
  const CHAT_MAX = 200, CHAT_KEEP = 30, CHAT_SHOW = 8000;
  const chatLog = [], chatSent = {};               // (what was said; when each player last spoke, for the host's limit)
  let chatOpen = false;
  const cleanChat = t => String(t).replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, CHAT_MAX);
  function postChat(pid, text) {                   // (host) someone said something: show it here and send it to everyone
    text = cleanChat(text);
    if (!text) return;
    const now = performance.now(), times = (chatSent[pid] || []).filter(t => now - t < 5000);
    if (times.length >= 3) return;                 // at most 3 messages in 5 seconds each
    chatSent[pid] = [...times, now];
    addChat({ pid, text }, true);
    if (tx.chat) tx.chat.send({ list: [{ pid, text }] });
  }
  function sendChat(text) {
    text = cleanChat(text);
    if (!text) return;
    if (S.role === 'host') postChat(ME, text);
    else if (welcomed && tx.chat && hostPeer) tx.chat.send(text, { target: hostPeer });
  }
  function addChat(c, live) {
    c.at = live ? performance.now() : -1e9;        // (old messages go in the log, not across the screen)
    chatLog.push(c);
    if (chatLog.length > CHAT_KEEP) chatLog.shift();
    renderChat();
  }
  function chatLine(c) {
    const p = game.players && game.players[c.pid], d = document.createElement('div'), b = document.createElement('b');
    d.className = 'mp-cm';
    b.textContent = (p ? p.name : 'Someone') + ': ';
    if (p) b.style.color = rgb(p.col.map(v => Math.min(255, v + 60)));
    d.append(b, document.createTextNode(c.text));
    return d;
  }
  let chatTimer = 0;
  function renderChat() {
    style();
    let box = document.getElementById('mp-chat');
    if (!box) {
      box = el(`<div id="mp-chat"><div class="mp-cl"></div><form class="mp-cf"><input maxlength="${CHAT_MAX}" placeholder="Say something to everyone…" autocomplete="off" enterkeyhint="send"><button>Send</button></form></div>`);
      document.body.appendChild(box);
      const f = box.querySelector('form'), inp = f.querySelector('input');
      for (const ev of ['keydown', 'keyup', 'keypress']) inp.addEventListener(ev, e => {   // typing isn't playing: keep the keys off the map (N would start a new map)
        e.stopPropagation();
        if (ev === 'keydown' && e.key === 'Escape') toggleChat(false);
      });
      inp.addEventListener('blur', () => setTimeout(() => { if (chatOpen && !inp.value && document.activeElement !== inp) toggleChat(false); }, 150));
      f.addEventListener('submit', e => { e.preventDefault(); sendChat(inp.value); inp.value = ''; if (matchMedia('(pointer: fine)').matches) toggleChat(false); });
    }
    box.classList.toggle('open', chatOpen);
    const now = performance.now(), list = chatOpen ? chatLog.slice(-8) : chatLog.filter(c => now - c.at < CHAT_SHOW).slice(-4);
    const lines = box.querySelector('.mp-cl');
    lines.replaceChildren(...list.map(c => { const d = chatLine(c); if (!chatOpen && now - c.at > CHAT_SHOW - 1000) d.classList.add('fade'); return d; }));
    clearTimeout(chatTimer);
    if (!chatOpen && list.length) chatTimer = setTimeout(renderChat, 500);
  }
  function toggleChat(on = !chatOpen) {
    if (on && S.role !== 'host' && !welcomed) return;
    chatOpen = on;
    renderChat();
    const inp = document.querySelector('#mp-chat input');
    if (on) inp.focus(); else inp.blur();
  }
  // Enter opens the chat (except while flying a rocket, where Enter docks at a station)
  addEventListener('keydown', e => {
    if (e.key !== 'Enter' || chatOpen || e.repeat || !S.role || (typeof game !== 'undefined' && game.flying)) return;
    if (/^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(document.activeElement && document.activeElement.tagName)) return;
    e.preventDefault();
    toggleChat(true);
  });

  // ---------------------------------------------------------------- boot (called by game.js once the world is made)
  function boot() {
    addLeaveButton();
    if (JOIN) { noSave = true; if (showJoin()) backgroundTicker(); return; }
    if (Q.has('arena')) return;                    // the AI test world (arena.js): nobody else's, never listed
    // Every game is hosted, so every game is listed under Join a game on the home page. A link with no room (an old
    // ?seed= link, or N for a new map) gets one: the same room as last time when it's the same world, so friends who
    // played in it before come back as themselves.
    startHosting(HOST || myRoom());
  }
  const AI_NAMES = 5;                              // the most AI players named in the list at the top of the screen
  function meter(k, small) {
    const st = small ? 'font-size:8px;letter-spacing:0;white-space:nowrap' : 'letter-spacing:1px';
    return `<span style="${st}"><span style="color:#f2c14e">${'▮'.repeat(k)}</span><span style="opacity:0.25">${'▮'.repeat(5 - k)}</span></span>`;
  }
  // the host's AI controls, at the top of the ▾ list (and of the phone's Players tab): add an AI player at a level,
  // and how keen they all are on war (the 'addbot' and 'botmood' commands). Guests see just the list.
  function aiCtl() {
    if (typeof addBot !== 'function' || S.role !== 'host') return '';
    return `<div class="mp-aim"><div class="mp-aim-r"><span>Add</span>${BOT.names.map((n, k) => `<button data-skill="${k + 1}" title="Add an AI ${n} to this world">${n}</button>`).join('')}</div>
      <div class="mp-aim-r"><span>War</span>${Object.keys(MOODS).map(m => `<button data-mood="${m}"${botMood() === m ? ' class="on"' : ''} title="${MOODS[m]}: ${MOOD_TXT[m]}">${MOODS[m]}</button>`).join('')}</div></div>`;
  }
  function aiCtlClick(e) {
    const pr = e.target.closest('[data-p]');         // a player's name: fly to them (phones: and fold the sheet down)
    if (pr) {
      e.stopPropagation();
      if (pr.classList.contains('mt-p')) { const bt = document.getElementById('bottom'); if (bt) bt.dataset.tab = ''; for (const t of document.getElementById('mtabs').children) t.classList.remove('on'); }
      return flyToPlayer(+pr.dataset.p);
    }
    const b = e.target.closest('.mp-aim button');
    if (!b) return;
    e.stopPropagation();
    if (b.dataset.mood) act({ t: 'botmood', mood: b.dataset.mood });
    else {
      const pid = act({ t: 'addbot', skill: +b.dataset.skill });
      if (pid >= 0) { const c = myCountries(pid)[0]; if (c) flyCam(c.lx, c.ly, cam.zoom); }
      else toast('No room for another AI player in this world');
    }
    renderPlayers();                               // (the chip's count, the lit setting, the lists)
  }
  // the ▾ on the list at the top (on the "+ 20 AI" chip, or at the end): every player in a dropdown, with their level
  function aiDrop(open) {
    let d = document.getElementById('mp-drop');
    if (open === undefined) open = !d;
    if (!open) { if (d) d.remove(); return; }
    const box = document.getElementById('mp-list');
    if (!box) return;
    if (!d) {
      d = document.createElement('div'); d.id = 'mp-drop'; document.body.appendChild(d);
      d.addEventListener('click', aiCtlClick);
      d.addEventListener('wheel', e => e.stopPropagation(), { passive: true });   // (scrolling the list isn't zooming the map)
      setTimeout(() => document.addEventListener('pointerdown', function off(e) {
        const dd = document.getElementById('mp-drop');
        if (!dd) return document.removeEventListener('pointerdown', off, true);
        if (dd.contains(e.target) || e.target.closest('.mp-ai')) return;
        dd.remove(); document.removeEventListener('pointerdown', off, true);
      }, true));
    }
    const bot = k => (game.bots || []).find(B => B.pid === k);
    const html = aiCtl() + '<div class="mp-dl">' + game.players.map((p, k) => {
      if (!p) return '';
      const B = bot(k), out = game.started && !game.lobby && !myCountries(k).length && !p.pick;
      return `<div class="mp-p${out ? ' out' : ''}" data-p="${k}"><i style="background:${rgb(p.col)}"></i><span>${p.name.replace(/</g, '&lt;')}${k === ME ? ' (you)' : ''}</span>${troops(k) ? `<b class="mp-n" title="Troops">${shortNum(troops(k))}</b>` : ''}${B ? meter(B.skill, true) : '<em>person</em>'}</div>`;
    }).join('') + '</div>';
    if (d.dataset.html !== html) { d.dataset.html = html; d.innerHTML = html; }
    const r = box.getBoundingClientRect();
    d.style.top = Math.round(r.bottom + 4) + 'px';
  }
  function myRoom() {
    let r = null;
    try { r = JSON.parse(localStorage.getItem('mf-mp-myroom')); } catch (e) { /* storage blocked */ }
    return r && r.seed === SEED && typeof r.room === 'string' ? r.room : newRoom();
  }

  // ---------------------------------------------------------------- the panels: join, invite, players
  let myCol = null;
  const el = (html) => { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstChild; };
  const css = `
    #mp-ov{position:fixed;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;background:rgba(6,9,16,0.55);font-family:'Segoe UI',Arial,sans-serif}
    .mp-card{background:rgba(16,22,34,0.97);border:1px solid rgba(255,255,255,0.14);border-radius:14px;padding:20px 22px;width:min(360px,calc(100vw - 32px));color:#e8edf5;box-shadow:0 12px 40px rgba(0,0,0,0.5)}
    .mp-card h2{margin:0 0 4px;font-size:19px}.mp-card p{margin:6px 0 12px;font-size:13px;opacity:0.8;line-height:1.4}
    .mp-card input{width:100%;box-sizing:border-box;padding:9px 10px;border-radius:8px;border:1px solid rgba(255,255,255,0.2);background:rgba(255,255,255,0.06);color:#fff;font-size:15px}
    .mp-cols{display:flex;gap:8px;margin:12px 0}.mp-cols b{width:28px;height:28px;border-radius:50%;cursor:pointer;border:3px solid transparent}.mp-cols b.on{border-color:#fff}
    .mp-go{width:100%;padding:10px;border:0;border-radius:9px;background:#f2c14e;color:#1a1408;font-weight:700;font-size:15px;cursor:pointer;margin-top:4px}
    .mp-go:disabled{opacity:0.5;cursor:default}.mp-go.mp-leave{background:rgba(255,255,255,0.1);color:#e8edf5;margin-top:8px}
    #mp-update{position:fixed;left:50%;top:104px;transform:translateX(-50%);z-index:60;width:min(340px,calc(100vw - 24px));padding:12px 14px;border-radius:12px;background:rgba(22,26,34,0.96);border:1px solid rgba(242,193,78,0.7);box-shadow:0 10px 30px rgba(0,0,0,0.45);color:#f7f3e8;font:14px 'Segoe UI',Arial,sans-serif}
    #mp-update b{display:block;font-size:15px}#mp-update p{margin:6px 0 10px;font-size:13px;opacity:0.85}
    #mp-update div{display:flex;gap:8px}#mp-update .mp-go{margin:0;flex:1}
    #mp-update .mp-later{flex:0 0 auto;padding:10px 14px;border:1px solid rgba(247,243,232,0.35);border-radius:9px;background:none;color:inherit;font-weight:700;cursor:pointer}.mp-st{font-size:12px;opacity:0.75;margin-top:10px;min-height:16px}
    #mp-inv{position:fixed;top:64px;right:12px;z-index:40;font-family:'Segoe UI',Arial,sans-serif}
    #mp-inv .mp-card{width:min(330px,calc(100vw - 24px));padding:14px 16px}
    #mp-drop{position:fixed;left:50%;transform:translateX(-50%);z-index:41;width:min(330px,calc(100vw - 24px));max-height:min(420px,calc(100vh - 220px));overflow:auto;padding:6px;background:rgba(16,22,34,0.97);border:1px solid rgba(255,255,255,0.14);border-radius:10px;box-shadow:0 10px 30px rgba(0,0,0,0.45);font:600 12px 'Segoe UI',Arial,sans-serif;color:#e8edf5}
    #mp-drop .mp-dl > div{display:flex;align-items:center;gap:7px;padding:4px 6px;border-radius:6px}#mp-drop .mp-dl > div:nth-child(odd){background:rgba(255,255,255,0.04)}
    #mp-drop i{width:10px;height:10px;border-radius:50%;flex:none}#mp-drop .mp-dl span:first-of-type{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .mp-aim{padding:2px 0 6px;margin:0 0 6px;border-bottom:1px solid rgba(255,255,255,0.1)}
    #mp-drop .mp-aim{position:sticky;top:-6px;z-index:1;margin:-6px -6px 6px;padding:6px 6px 6px;background:rgb(16,22,34)}
    #mt-players > .mp-aim{flex:1 1 100%;margin:0;padding:0 0 4px;border:0}
    .mp-aim-r{display:flex;align-items:center;gap:4px;margin:3px 0}.mp-aim-r span{flex:none;width:30px;opacity:0.6;font:600 11px 'Segoe UI',Arial,sans-serif;color:#e8edf5}
    #mp-drop .mp-aim-r button,#mt-players .mp-aim-r button{flex:1 1 0;min-width:0;padding:4px 2px;border-radius:7px;border:1px solid rgba(255,255,255,0.16);background:rgba(255,255,255,0.06);color:#e8edf5;font:700 11px 'Segoe UI',Arial,sans-serif;cursor:pointer;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    #mt-players .mp-aim-r button{padding:7px 2px;font-size:12px}
    #mp-drop .mp-aim-r button:hover,#mt-players .mp-aim-r button:hover{background:rgba(255,255,255,0.12)}#mp-drop .mp-aim-r button.on,#mt-players .mp-aim-r button.on{border-color:#f2c14e;background:rgba(242,193,78,0.18);color:#f2c14e}
    #mp-drop em{font-style:normal;font-weight:400;opacity:0.5;font-size:11px}#mp-drop .out{opacity:0.45}
    .mp-link{display:flex;gap:6px}.mp-link input{font-size:12px}.mp-link button{padding:0 12px;border:0;border-radius:8px;background:#f2c14e;font-weight:700;cursor:pointer}
    #mp-list{position:fixed;top:66px;left:50%;transform:translateX(-50%);z-index:3;display:flex;flex-wrap:wrap;justify-content:center;gap:0 14px;max-width:calc(100vw - 420px);font:600 12px 'Segoe UI',Arial,sans-serif;color:#e8edf5;background:rgba(10,14,22,0.7);border-radius:9px;padding:5px 12px;pointer-events:none}
    #mp-list div{display:flex;align-items:center;gap:6px;margin:2px 0}@media (max-width:760px),(pointer:coarse) and (max-height:500px){#mp-list{display:none}}#mp-list i{width:10px;height:10px;border-radius:50%;display:inline-block}
    .mp-n{font-weight:700;color:#f2c14e;font-variant-numeric:tabular-nums}#mp-list .mp-p{pointer-events:auto;cursor:pointer;border-radius:6px;padding:0 4px}#mp-list .mp-p:hover{background:rgba(255,255,255,0.12)}#mp-drop .mp-p,#mt-players .mt-p{cursor:pointer}#mp-drop .mp-p:hover{background:rgba(255,255,255,0.08)}#mp-list .mp-ai{pointer-events:auto;cursor:pointer;padding:0 8px;border-radius:8px;background:rgba(242,193,78,0.16);color:#f2c14e}#mp-list .mp-ai:hover{background:rgba(242,193,78,0.3)}
    #mp-chat{position:fixed;top:24vh;left:50%;transform:translateX(-50%);z-index:35;width:min(520px,calc(100vw - 24px));display:flex;flex-direction:column;align-items:center;gap:6px;pointer-events:none;font-family:'Segoe UI',Arial,sans-serif}
    .mp-cl{display:flex;flex-direction:column;align-items:center;gap:5px;max-width:100%}
    .mp-cm{background:rgba(10,14,22,0.82);color:#f2f5fa;font-size:16px;line-height:1.35;padding:7px 14px;border-radius:12px;max-width:100%;overflow-wrap:anywhere;text-align:center;box-shadow:0 4px 16px rgba(0,0,0,0.35);transition:opacity 1s}
    .mp-cm.fade{opacity:0}.mp-cm b{font-weight:700}
    .mp-cf{display:none;gap:6px;width:100%;pointer-events:auto}#mp-chat.open .mp-cf{display:flex}
    .mp-cf input{flex:1;min-width:0;padding:10px 12px;border-radius:10px;border:1px solid rgba(255,255,255,0.25);background:rgba(16,22,34,0.95);color:#fff;font-size:16px}
    .mp-cf button{padding:0 16px;border:0;border-radius:10px;background:#f2c14e;color:#1a1408;font-weight:700;font-size:15px;cursor:pointer}`;
  function style() { if (!document.getElementById('mp-css')) { const s = document.createElement('style'); s.id = 'mp-css'; s.textContent = css; document.head.appendChild(s); } }
  const rgb = c => `rgb(${c.join(',')})`;
  // Ask first-time visitors here so an invite keeps its room and seed even if the lobby isn't available.
  function showJoin() {
    style();
    if (!localName()) {
      const box = el(`<div id="mp-ov"><form class="mp-card"><h2>Join the world</h2>
        <label>Your name<input required maxlength="24" autocomplete="nickname"></label>
        <p style="font-size:12px;margin:0;opacity:.75">Your name and how you play are saved for the game's maker. Use a nickname.</p>
        <button class="mp-go">Join</button><button type="button" class="mp-go mp-leave" onclick="location.href='../'">Leave world</button></form></div>`);
      const input = box.querySelector('input');
      for (const ev of ['keydown', 'keyup']) input.addEventListener(ev, e => e.stopPropagation());
      box.querySelector('form').onsubmit = e => {
        e.preventDefault();
        sessionName = input.value.trim();
        if (!sessionName) return input.focus();
        try { localStorage.setItem('mf-mp-name', sessionName); } catch (e) { /* storage blocked */ }
        box.remove();
        showJoin();
      };
      document.body.appendChild(box);
      input.focus();
      return true;
    }
    document.body.appendChild(el(`<div id="mp-ov"><div class="mp-card"><h2>Joining the world…</h2>
      <p>You'll start an empire of your own somewhere on this map, and grow it alongside the others.</p><div class="mp-st" id="mp-st"></div><button class="mp-go mp-leave" onclick="location.href='../'">Leave world</button></div></div>`));   // (stuck? Leave goes back to the home page)
    connect();
    return true;
  }
  function status(t) { const s = document.getElementById('mp-st'); if (s) s.textContent = t; else if (t && S.role === 'guest' && !welcomed && S.debug.joinedAt) toast(t); }
  function hideOverlay() { const o = document.getElementById('mp-ov'); if (o) o.remove(); }
  function refuse(msg) {
    style();
    hideOverlay();
    document.body.appendChild(el(`<div id="mp-ov"><div class="mp-card"><h2>Shared world</h2><p>${msg}</p><button class="mp-go" onclick="location.reload()">Reload</button><button class="mp-go mp-leave" onclick="location.href='../'">Leave world</button></div></div>`));   // (Leave: back to the home page, e.g. to play alone)
  }
  function addLeaveButton() {                      // on the HUD (mouse), the touch bar (tablets) and the Menu tab (phones): back to the home screen
    const leave = () => {
      const others = S.role === 'host' ? members.size : 0;
      if (others && !confirm(`Leave the game? Your world runs on your screen, so ${others === 1 ? 'the friend' : `the ${others} friends`} playing in it will be cut off.`)) return;
      if (S.lobbyClose) { S.lobbyClose(); setTimeout(() => { location.href = '../'; }, 250); }   // (off the joinable list first)
      else location.href = '../';                  // (the game saves itself as the page closes)
    };
    const bar = document.getElementById('hudbtns'), home = document.querySelector('#tbar [data-act="home"]');
    if (bar) {                                     // Chat (also Enter), then Leave game
      const c = document.createElement('button');
      c.className = 'hudbtn'; c.id = 'mp-chat-btn'; c.title = 'Send a message everyone in this world can read (Enter)';
      c.textContent = 'Chat';
      c.addEventListener('click', () => toggleChat());
      bar.appendChild(c);
    }
    if (home) {
      const c = document.createElement('button');
      c.textContent = 'Chat'; c.dataset.act = 'chat';   // (tablets; phones have it in the Players tab)
      c.addEventListener('click', e => { e.stopPropagation(); toggleChat(); });
      home.after(c);
    }
    if (bar) {
      const b = document.createElement('button');
      b.className = 'hudbtn'; b.id = 'mp-btn'; b.title = 'Leave the game and go back to the home screen (your game is saved)';
      b.textContent = 'Leave game';
      b.addEventListener('click', leave);
      bar.appendChild(b);
    }
    if (home) {
      const b = document.createElement('button');
      b.textContent = 'Leave'; b.dataset.act = 'leave';
      b.addEventListener('click', e => { e.stopPropagation(); leave(); });
      home.after(b);
    }
    const menu = document.getElementById('mt-menu');
    if (menu) {
      const b = document.createElement('button');
      b.textContent = 'Leave game';
      b.addEventListener('click', leave);
      menu.appendChild(b);
    }
  }
  function showInvite() {
    style();
    let p = document.getElementById('mp-inv');
    if (p) return p.style.display = '';
    p = el(`<div id="mp-inv"><div class="mp-card"><h2 style="font-size:16px">Your world is open</h2>
      <p>Send this link to a friend. They'll get an empire of their own on your map. The world runs on your screen, so keep this tab open while you play.</p>
      <div class="mp-link"><input readonly value="${inviteLink()}"><button>Copy</button></div>
      <div class="mp-st" id="mp-inv-st"></div>
      <p style="margin:10px 0 4px">Your name in this world</p><input id="mp-myname" maxlength="24" value="${playerName(0).replace(/"/g, '')}">
      <button class="mp-go" style="background:rgba(255,255,255,0.1);color:#e8edf5;margin-top:10px">Close</button></div></div>`);
    document.body.appendChild(p);
    const inp = p.querySelector('input'), st = p.querySelector('#mp-inv-st');
    inp.addEventListener('focus', () => inp.select());
    p.querySelector('.mp-link button').addEventListener('click', () => {
      (navigator.clipboard ? navigator.clipboard.writeText(inviteLink()) : Promise.reject()).then(() => { st.textContent = 'Copied!'; }, () => { inp.select(); st.textContent = 'Select the link and copy it'; });
    });
    p.querySelector('.mp-go').addEventListener('click', () => { p.style.display = 'none'; });
    const nm = p.querySelector('#mp-myname');
    nm.addEventListener('keydown', e => e.stopPropagation());   // (typing a name isn't playing: keep the keys off the map)
    nm.addEventListener('change', () => {
      const v = nm.value.trim().slice(0, 24);
      if (!v) return;
      try { localStorage.setItem('mf-mp-name', v); } catch (e) { /* */ }
      act({ t: 'name', name: v });
      renderPlayers();
    });
  }
  function toggleInvite() { const p = document.getElementById('mp-inv'); if (!p || p.style.display === 'none') showInvite(); else p.style.display = 'none'; }
  // a player's troops: the people of all their countries, short ("12.4k")
  const troops = k => myCountries(k).reduce((n, C) => n + (C.people || 0), 0);
  const shortNum = n => n >= 1e6 ? (n / 1e6).toFixed(n < 1e7 ? 1 : 0) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(n < 1e4 ? 1 : 0) + 'k' : String(Math.floor(n));
  let troopTick = 0;
  function renderPlayers() {
    if (!game.players) return;
    if (!troopTick) troopTick = setInterval(() => { try { if (!document.hidden) renderPlayers(); } catch (e) { /* */ } }, 1000);   // (the troop counts move: refresh the lists each second)
    style();
    let box = document.getElementById('mp-list');
    if (!box) { box = document.createElement('div'); box.id = 'mp-list'; document.body.appendChild(box); }
    if (S.role === 'host' && !box.dataset.host) { box.dataset.host = 1; box.style.pointerEvents = 'auto'; box.style.cursor = 'pointer'; box.title = 'Show the invite link'; }
    // (the ▾ opens the list of every player; anywhere else on the host's list, the invite link)
    if (!box.onclick) box.onclick = e => { const pr = e.target.closest('.mp-p'); if (e.target.closest('.mp-ai')) { e.stopPropagation(); aiDrop(); } else if (pr) { e.stopPropagation(); flyToPlayer(+pr.dataset.p); } else if (S.role === 'host') toggleInvite(); };
    const online = S.role === 'host' ? new Set([0, ...members.values()]) : new Set(S.online || []);
    const bot = k => (game.bots || []).find(B => B.pid === k);
    const rows = game.players.map((p, k) => p && { k, col: rgb(p.col), name: p.name.replace(/</g, '&lt;') + (k === ME ? ' (you)' : '') + (bot(k) ? ' ' + meter(bot(k).skill, true) : ''), out: game.started && !game.lobby && !myCountries(k).length && !p.pick, pick: (!!p.pick || (!!game.lobby && !bot(k))) && !myCountries(k).length, away: !online.has(k) && k !== ME && !bot(k), bot: !!bot(k), n: troops(k) }).filter(Boolean);
    // more than AI_NAMES AI players: the list at the top names the people only, with a chip for the rest (they're all
    // in the Players tab and the ▾ list)
    const bots = rows.filter(r => r.bot), many = bots.length > AI_NAMES;
    const html = (many ? rows.filter(r => !r.bot) : rows).map(r => `<div class="mp-p" data-p="${r.k}" title="Go to ${r.k === ME ? 'your land' : 'their land'}"><i style="background:${r.col}"></i>${r.name}${r.n ? ` <b class="mp-n" title="Troops">${shortNum(r.n)}</b>` : ''}${r.out ? ' <span style="opacity:0.55;color:#ff8a8a">out</span>' : r.pick ? ' <span style="opacity:0.55">choosing a spot</span>' : r.away ? ' <span style="opacity:0.5">away</span>' : ''}</div>`).join('')
      + `<div class="mp-ai" title="See every player">${many ? `+ ${bots.filter(r => !r.out).length} AI ` : ''}▾</div>`;
    if (box.innerHTML !== html) box.innerHTML = html;
    if (document.getElementById('mp-drop')) aiDrop(true);   // (open: keep it up to date)
    // phones: the same list in the Players tab, with the invite link for the host
    const pane = document.getElementById('mt-players'), n = document.querySelector('#mtabs .mt-n');
    if (n) n.textContent = rows.length;
    if (pane) {
      const list = rows.map(r => `<div class="mt-p" data-p="${r.k}"><i style="background:${r.col}"></i><u>${r.name}</u>${r.n ? ` <b class="mp-n">${shortNum(r.n)}</b>` : ''}${r.away ? ' <span>away</span>' : ''}</div>`).join('');
      const btns = (S.chat ? '<button id="mt-chat">Chat</button>' : '') + (S.role === 'host' ? '<button id="mt-invite">Invite a friend</button>' : '');
      const ph = aiCtl() + (many ? btns + list : list + btns);   // (the host's AI controls on top; a long list of AI players: the buttons before it)
      if (pane.dataset.html !== ph) {
        pane.dataset.html = ph; pane.innerHTML = ph;
        if (!pane.dataset.ai) { pane.dataset.ai = 1; pane.addEventListener('click', aiCtlClick); }
        const b = document.getElementById('mt-invite'); if (b) b.onclick = showInvite;
        const c = document.getElementById('mt-chat'); if (c) c.onclick = () => S.chat(true);
      }
    }
  }

  // testing hooks
  Object.assign(S.debug, { worldHash: () => worldHash(), snapshotText: () => snapshotText(), encode, decode, applyRoots, snapRoots,
    takeText: text => { applyRoots(decode(JSON.parse(text))); }, queueLen: () => inq.length, members: () => [...members], renderPlayers });
  return S;
})();
