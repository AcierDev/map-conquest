'use strict';
// ======================================================================
// input
// ======================================================================
// left-drag = select box · right/middle-drag = pan · plain clicks = actions
const mouse = { x: 0, y: 0, down: -1, sx: 0, sy: 0, dragged: false, selecting: false, camX: 0, camY: 0, in: false };

function hoverTile() {
  const [wx, wy] = toWorld(mouse.x, mouse.y);
  const x = Math.floor(wx), y = Math.floor(wy);
  return inb(x, y) ? { x, y, i: idx(x, y) } : null;
}

canvas.addEventListener('contextmenu', e => e.preventDefault());
// Hold right-click (on a touch screen: keep holding the long press) on one of your buildings to demolish it.
// A ring fills around it while you hold; let go or move away first and nothing happens.
const HOLD_MS = 900;
const hold = { i: -1, t0: 0, fired: 0 };
function startHold(x, y) {
  const b = pickAt(x, y), [wx, wy] = toWorld(x, y);
  if (!b || kindOf(b) !== 'building' || !isMine(b.i) || game.tool || game.aiming || blueprint) return;
  if (Math.max(Math.abs(Math.floor(wx) - b.i % W), Math.abs(Math.floor(wy) - ((b.i / W) | 0))) > 1) return;   // right on it, not just near
  hold.i = b.i; hold.t0 = performance.now();
}
const cancelHold = () => { hold.i = -1; };
function stepHold() {
  if (hold.i < 0) return;
  if (!building[hold.i] || !isMine(hold.i)) return cancelHold();
  if (performance.now() - hold.t0 < HOLD_MS) return;
  const i = hold.i;
  hold.i = -1; hold.fired = performance.now();
  if (navigator.vibrate) navigator.vibrate(25);
  act({ t: 'demolish', i });
}
function drawHold() {                              // the ring that fills while you hold
  if (hold.i < 0) return;
  const f = clamp((performance.now() - hold.t0) / HOLD_MS, 0, 1), [sx, sy] = toScreen(hold.i % W + 0.5, ((hold.i / W) | 0) + 0.5);
  const r = clamp(cam.zoom * 0.9, 14, 40);
  ctx.save(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = '#ff6b5b'; ctx.beginPath(); ctx.arc(sx, sy, r, -Math.PI / 2, -Math.PI / 2 + f * Math.PI * 2); ctx.stroke();
  ctx.font = "700 12px 'Segoe UI', Arial, sans-serif"; ctx.textAlign = 'center'; ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(4,6,12,0.85)'; ctx.strokeText('Demolish', sx, sy - r - 8); ctx.fillStyle = '#ffb3a8'; ctx.fillText('Demolish', sx, sy - r - 8);
  ctx.restore();
}
canvas.addEventListener('mousedown', e => {
  if (performance.now() - lastTouch < 800) return;   // the browser's copy of a tap: the touch code has it
  mouse.x = e.clientX; mouse.y = e.clientY; mouse.in = true;
  mouse.down = e.button; mouse.sx = e.clientX; mouse.sy = e.clientY; cam.anim = null;
  mouse.dragged = false; mouse.selecting = false; mouse.camX = cam.x; mouse.camY = cam.y;
  mouse.offX = cam.offX; mouse.offY = cam.offY;
  if (e.button === 1) e.preventDefault();   // no browser autoscroll on middle-drag
  if (e.button === 2) startHold(e.clientX, e.clientY);
  if (e.button === 0 && laserMode && game.flying && game.flying.ship) { laserHeld = true; mouse.down = -1; }   // firing, not dragging
});
window.addEventListener('mousemove', e => {
  mouse.x = e.clientX; mouse.y = e.clientY;
  if (mouse.down < 0) return;
  const dx = e.clientX - mouse.sx, dy = e.clientY - mouse.sy;
  if (!mouse.dragged && Math.hypot(dx, dy) > 5) {
    mouse.dragged = true; cancelHold();
    if (mouse.down === 0 && !centreAim()) mouse.selecting = true;   // (aiming a missile: a left drag moves the map)
    else canvas.classList.add('dragging');
  }
  if (mouse.dragged && !mouse.selecting) {
    if (cam.follow) { cam.offX = mouse.offX - dx / cam.zoom; cam.offY = mouse.offY - dy / cam.zoom; }
    else { if (camRide && !game.flying) camRide = null; cam.x = mouse.camX - dx / cam.zoom; cam.y = mouse.camY - dy / cam.zoom; clampCam(); }
  }
});
window.addEventListener('mouseup', e => {
  if (e.button === 0 && laserHeld && !fingers.size) { laserHeld = false; return; }
  const wasDrag = mouse.dragged, wasSel = mouse.selecting, btn = mouse.down;
  mouse.down = -1; mouse.dragged = false; mouse.selecting = false; canvas.classList.remove('dragging');
  cancelHold();
  if (btn < 0) return;
  if (btn === 2 && performance.now() - hold.fired < 400) return;   // that hold demolished something: not a right-click too
  mouse.x = e.clientX; mouse.y = e.clientY;
  if (wasSel) { finishSelection(mouse.sx, mouse.sy, e.clientX, e.clientY); return; }
  if (wasDrag || e.target !== canvas) return;
  clickAt(btn, e.clientX, e.clientY);
});
// ======================================================================
// commands: everything a player does to the world goes through applyCommand as a plain object, so the same
// action can come from this screen or (with multiplayer) from another player's screen over the network.
// Checks that a player's own screen can't be trusted with (is that city, pad or station theirs?) live here.
//   build {i, type} · bridge {s, i} · push {x, y, pct} · halt {} (stop your advances) · fire {x, y} · paste {x, y, items} · upgrade {i}
//   pad {i} · supply {i, n} (n = null: stop) · expand {n} (station number) · settle {id} (expedition) · demolish {i}
//   truce {to} · truceAns {from, yes} · untruce {to} (to: 'n' + nation index or 'p' + player id)
// ======================================================================
function applyCommand(pid, cmd) {
  if (NET.on) planCache = { key: null, val: null };   // (a hover cache: every screen plans from scratch)
  const pct0 = cmdPct;
  cmdPct = clamp(+cmd.pct || 25, 1, 100);
  try { return applyAs(pid, cmd); } finally { cmdPct = pct0; }
}
function applyAs(pid, cmd) {
  return asPlayer(pid, () => {
    const b = Number.isInteger(cmd.i) ? buildingAt(cmd.i) : null, own = !!b && isMine(b.i);
    switch (cmd.t) {
      case 'build': return CFG.buildings[cmd.type] ? tryBuild(cmd.i, cmd.type) : undefined;
      case 'bridge': return buildBridge(cmd.s, cmd.i);
      case 'push': return startPush(cmd.x, cmd.y, clamp(+cmd.pct || 25, 1, 100));
      case 'halt': return haltPushes();
      case 'cheat': return cheatAs(PID, cmd);
      case 'fire': return cmd.ship != null ? fireAtShip(+cmd.ship, cmd.w === 'nuke' ? 'nuke' : 'missile') : fireMissile(cmd.x, cmd.y, cmd.w === 'nuke' ? 'nuke' : 'missile');
      case 'laser': return laserCmd(cmd);
      case 'paste': return pasteAt(cmd.x, cmd.y, cmd.items);
      case 'upgrade': return own && b.type === 'settlement' ? upgradeCity(b) : own && b.type === 'turret' ? upgradeTurret(b) : undefined;
      case 'pad': return own && b.type === 'pad' ? padClick(b) : undefined;
      case 'padpause': return own && b.type === 'pad' ? togglePad(b) : undefined;
      case 'dock': return !own || b.type !== 'dock' ? undefined : cmd.a === 'build' ? startShip(b) : cmd.a === 'pause' ? toggleDock(b) : cmd.a === 'launch' ? launchShip(b) : undefined;
      case 'demolish': return own ? demolish(b) : undefined;
      case 'ferry': {                              // a colony's home pad: supply it (on) or build rockets to fly (off)
        if (!own || b.type !== 'pad' || !shuttleOf(b)) return;
        b.launch = !cmd.on;
        return toast(cmd.on ? `This pad now supplies ${shuttleNames(b)}: each full tank sends a shuttle up` : `This pad builds rockets for you to fly again; ${shuttleNames(b)} get${/ and /.test(shuttleNames(b)) ? '' : 's'} no supplies until you switch it back`);
      }
      case 'supply':
        if (!own || b.type !== 'pad') return;
        b.supply = cmd.n ?? null;
        return toast(b.supply != null ? `This pad now keeps Space Station ${b.supply} supplied` : 'This pad builds rockets for you to fly again');
      case 'expand': {
        const st = game.orbitals.find(o => o.n === cmd.n), home = st && liveCountry(st.home ?? -1);
        return st && (home ? home.player : st.player ?? 0) === PID ? expandStation(st) : undefined;
      }
      case 'settle': {
        const e = game.expeditions.find(x => x.id === cmd.id && !x.done && (x.player ?? 0) === PID);
        return e ? settleExpedition(e) : undefined;
      }
      case 'steer': {                              // the keys a player steers their truck, boat or rocket with
        const v = cmd.v === 'f' ? game.flights.find(f => f.n === cmd.id && !f.done) : game.expeditions.find(x => x.id === cmd.id && !x.done);
        if (v && (v.player ?? 0) === PID) v.in = cmd.k & 31;
        return;
      }
      case 'engine': {
        const f = game.flights.find(q => q.n === cmd.id && !q.done);
        if (!f || (f.player ?? 0) !== PID) return;
        if (cmd.on === false) { f.engine = false; return; }
        return toggleEngine(f);
      }
      case 'station': {
        const f = game.flights.find(q => q.n === cmd.id && !q.done);
        return f && !f.ship && (f.player ?? 0) === PID ? makeStation(f) : undefined;
      }
      case 'war': return declareWar(cmd.to);        // declare war on a player ('p1'): mortars open fire
      case 'truce': return offerTruce(cmd.to);   // offer a truce to a nation ('n3') or a player ('p1')
      case 'truceAns': return Number.isInteger(cmd.from) ? answerTruce(cmd.from, !!cmd.yes) : undefined;
      case 'untruce': return breakTruce(cmd.to);
      case 'join': return joinPlayer(PID, cmd);   // (only the host makes these: mp.js drops one sent by a guest)
      case 'rejoin': return rejoin(PID, spotOf(cmd));   // out of the game: a fresh start in the same world (where they tapped)
      case 'spawn': return spawnPlayer(PID, spotOf(cmd));   // a player who just joined: their start, where they tapped
      case 'name': {                               // a player's name in a shared world
        const nm = typeof cmd.name === 'string' ? cmd.name.trim().slice(0, 24) : '';
        if (nm && game.players && game.players[PID]) game.players[PID].name = nm;
        return;
      }
    }
  });
}
// this screen's actions (with multiplayer, a guest's go to the host instead, and come back in the world it sends)
function act(cmd) {
  if (cmd.pct == null) cmd = { ...cmd, pct: game.sendPct };   // every command carries the sender's send-%
  return NET.on ? NET.act(cmd) : applyCommand(ME, cmd);
}

// a click (or a tap: btn 0; a long press: btn 2) at a screen point
function clickAt(btn, x, y) {
  mouse.x = x; mouse.y = y;
  if (picking) { if (btn === 0) { const [wx, wy] = toWorld(x, y); setPickSpot(Math.floor(wx), Math.floor(wy)); } return; }   // choosing where to start
  // a plain click on any body (or your world from far out) locks onto it
  if (btn === 0 && centreAim()) return;           // aiming a missile: drag the map, press Fire
  if (btn === 0 && game.aiming) { const sh = shipAt(x, y); if (sh) { act({ t: 'fire', ship: sh.n, w: game.aimKind || 'missile' }); return; } }
  if (btn === 0 && game.aiming) { const t = hoverTile(); if (t) act({ t: 'fire', x: t.x, y: t.y, w: game.aimKind || 'missile' }); return; }
  if (btn === 2 && game.aiming) { setAiming(false); return; }
  if (camRide && !game.flying && pickAt(x, y) !== camRide.o) camRide = null;   // a click anywhere else lets go of a station
  if (btn === 0 && !game.tool) {
    const fl = pickAt(x, y);
    if (kindOf(fl) === 'orbital') {
      if (camRide && camRide.o === fl) return;
      inspect(fl); rideWith(fl);
      toast(say(`Following Space Station ${fl.n}: click anywhere else, pan, or press Esc to let go`, `Following Space Station ${fl.n}: tap anywhere else or pan to let go`));
      return;
    }
    if (kindOf(fl) === 'flight') { if (game.flying !== fl) { takeRocket(fl); toast(`Flying ${vName(fl).toLowerCase()}. Space: engine on / off · E / Q: throttle · A / D: turn`); } return; }
    const [wx, wy] = toWorld(x, y);
    const body = bodyUnder(wx, wy);
    if (body && cam.follow !== body.id) {
      const pb = body.id === 'moon' ? moonBuildingAt(...worldToMoon(wx, wy)) : null;   // (your building there: its card too, not just the lock)
      followBody(body.id);
      if (pb) inspect(pb);
      return;
    }
    if (!body && worldLockable() && overWorld(wx, wy)) { lockWorld(); return; }
  }
  // a rival's name on the map (or its shield): its card, to offer a truce or break one
  if ((btn === 0 || btn === 2) && !game.tool && !blueprint && !game.over) { const s = labelHit(x, y); if (s && sideAlive(s)) { inspect(rivalObj(s)); return; } }
  const t = hoverTile();
  let pb = null;
  if (!t) return;
  if (game.over) { const d = $('died'); if (d) d.classList.remove('min'); else youDied(); return; }
  if (btn === 0) {
    if (game.tool === 'bridge') bridgeClick(t.i);
    else if (game.tool) act({ t: 'build', i: t.i, type: game.tool });
    else if (blueprint) clearSelection();          // with a selection, a click just deselects
    else if ((pb = pickAt(x, y)) && mineOf(pb)) {   // anything of yours: open its card
      inspect(pb);
      if (kindOf(pb) === 'building') {             // a building: view its country too
        const c = countryAt(pb.i);
        if (c && cam.zoom < CFG.cityZoom) flyToCountry(c);
        else if (c) game.active = c.id;
      }
    }
    else if (truceAt(t.i, ME)) toast(`You have a truce with ${sideName(rivalAt(t.i))}: ${say('click', 'tap')} its name to break it first`);   // never an attack
    else if (owner[t.i] && !isMine(t.i)) { tips.pushed = true; tips.pushes++; act({ t: 'push', x: t.x, y: t.y, pct: game.sendPct }); }   // another player's land: attack it
    else if (owner[t.i]) {                         // clicking inside one of your countries selects it
      inspect(null);
      const c = countryAt(t.i);
      if (c && cam.zoom < CFG.cityZoom) flyToCountry(c);
      else if (c && c.id !== game.active) { game.active = c.id; toast(`Viewing ${c.full}`); }
    } else { tips.pushed = true; tips.pushes++; act({ t: 'push', x: t.x, y: t.y, pct: game.sendPct }); }
  } else if (btn === 2) {
    if (game.tool === 'bridge' && game.bridgeStart != null) game.bridgeStart = null;   // pick another start
    else if (game.tool) setTool(null);
    else if (blueprint) clearSelection();
    else if (rivalAt(t.i) && !TOUCH) inspect(rivalObj(rivalAt(t.i)));   // a rival's land (right-click): its card, to offer a truce
    else if (!owner[t.i]) toast(`Expeditions leave from a station or port: ${say('click', 'tap')} one and launch.`);
  }
}
canvas.addEventListener('mouseenter', () => { mouse.in = true; });
canvas.addEventListener('mouseleave', () => { mouse.in = false; });
canvas.addEventListener('wheel', e => {
  e.preventDefault();
  cam.anim = null;
  // the wheel sets where the zoom is going; stepZoom glides there over a few frames
  const from = zoomGoal && zoomGoal.last === cam.zoom ? zoomGoal.z : cam.zoom;
  zoomGoal = { z: clamp(from * Math.exp(-e.deltaY * 0.0022), CFG.zoomMin, CFG.zoomMax), sx: e.clientX, sy: e.clientY, last: cam.zoom };
}, { passive: false });
let zoomGoal = null;
function stepZoom(dt) {
  const g = zoomGoal;
  if (!g) return;
  if (g.last !== cam.zoom || cam.anim) { zoomGoal = null; return; }   // something else moved the zoom: it wins
  const [bx, by] = toWorldRaw(g.sx, g.sy);
  const k = 1 - Math.exp(-dt * 16);                // about 90% of the way in 0.15 s
  const near = Math.abs(Math.log(g.z / cam.zoom)) < 0.002;
  cam.zoom = near ? g.z : cam.zoom * Math.pow(g.z / cam.zoom, k);
  const [ax, ay] = toWorldRaw(g.sx, g.sy);
  nudgeCam(bx - ax, by - ay);
  if (near) zoomGoal = null; else g.last = cam.zoom;
}

// double-click a body to lock onto it; double-click empty space to let go
canvas.addEventListener('dblclick', e => {
  if (performance.now() - lastTouch < 800) return;
  const [wx, wy] = toWorld(e.clientX, e.clientY);
  const body = bodyUnder(wx, wy);
  if (body) followBody(body.id);
  else if (worldLockable() && overWorld(wx, wy)) lockWorld();
  else if (cam.follow) { stopFollow(); toast('Let go'); }
});

const keys = new Set();
window.addEventListener('keydown', e => {
  // Ctrl / Alt / Cmd combinations belong to the browser (Ctrl+R reloads, Ctrl+C copies): never let them
  // paste a blueprint, aim a missile or lock onto a planet on the way
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  keys.add(e.key.toLowerCase());
  const k = e.key.toLowerCase();
  const slot = SLOT_KEYS.indexOf(k);
  if (slot >= 0 && !e.repeat) {
    if (game.hotbar[slot] && isUnlocked(game.hotbar[slot])) setTool(game.tool === game.hotbar[slot] ? null : game.hotbar[slot]);
    else if (!game.hotbar[slot]) toggleBuildMenu(true);
  }
  if (k === 'escape') cancelAll();
  if (k === ' ' && inspected && kindOf(inspected) === 'building' && inspected.type === 'pad' && isMine(inspected.i) && canFly(inspected) && !game.aiming && !game.driving && !game.flying) {
    e.preventDefault(); if (!e.repeat) act({ t: 'pad', i: inspected.i }); return;   // a ready pad's card open: Space flies its rocket (engine still off)
  }
  else if ((k === ' ' || k === 'enter') && centreAim() && !game.driving && !game.flying) { e.preventDefault(); if (!e.repeat) launchAim(); }
  else if ((k === ' ' || k === 'enter') && !TOUCH && game.aiming && (game.aimKind || 'missile') === 'missile' && !game.driving && !game.flying) {
    e.preventDefault();                            // computers: Space fires a missile at the spot under the mouse
    const t = mouse.in ? hoverTile() : null;
    if (!e.repeat && t) act({ t: 'fire', x: t.x, y: t.y, w: 'missile' });
  }
  if (k === ' ' && game.driving) { e.preventDefault(); if (!e.repeat) act({ t: 'settle', id: game.driving.id }); }
  if (k === 'x' && !e.repeat) nextVehicle();
  if (k === 'l' && !e.repeat && game.flying && game.flying.ship) toggleLaser();
  if (k.startsWith('arrow') && (game.driving || game.flying)) e.preventDefault();
  if (k === ' ' && game.flying) { e.preventDefault(); if (!e.repeat) act({ t: 'engine', id: game.flying.n }); }
  if (k === 'f' && !e.repeat) toggleAim('missile');
  if (k === 'k' && !e.repeat) toggleAim('nuke');
  if (k === 'e' && !e.repeat && !game.flying) toggleBuildMenu();   // flying, E is throttle up
  if (k === 't' && !e.repeat) toggleTechTree();
  if (k === 'c' && !e.repeat) {
    const t = mouse.in ? hoverTile() : null;
    if (t) act({ t: 'paste', x: t.x, y: t.y, items: blueprint ? blueprint.items : null });
  }
  if (k === 'm') toggleMapView();
  // lock-on key: L for the Moon (press again to let go). The other worlds have no key any more (R, V, Z, P, G, U sent
  // players flying off to far planets by accident): click one in space to follow it.
  if (!e.repeat) for (const en of LOCKABLE) {
    if (en.id !== 'moon' || en.key !== k || (k === 'l' && game.flying && game.flying.ship)) continue;   // (flying a warship, L is its laser)
    if (cam.follow === en.id) { stopFollow(); toast(`Let go of ${en.name}`); } else followBody(en.id);
  }
  if (k === 'h') goHome();
  if (k === 'tab') { e.preventDefault(); nextCountry(e.shiftKey ? -1 : 1); }
  if ('wasd'.includes(k) || k.startsWith('arrow')) cam.anim = null;
  if (k === 'backspace' && !e.repeat) { e.preventDefault(); goToLastAlert(); }
  if (k === 'n' && !e.repeat) {
    keys.clear();                                  // the dialog swallows the key-up
    if (confirm('Start a new map? This deletes your saved game.')) newGame();
  }
});
window.addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
// a key held while the window loses focus never sends its key-up: forget held keys, or the camera
// (or the truck you drive) keeps going on its own when you come back
window.addEventListener('blur', () => keys.clear());
document.addEventListener('visibilitychange', () => { if (document.hidden) keys.clear(); });

// Esc: let go of whatever you're doing
function cancelAll() {
  if ((game.tool || game.aiming) && !menuOpen) { setTool(null); setAiming(false); return; }   // (the next Esc lets go of the view)
  if (game.flying && !game.tool && !menuOpen && !game.aiming) {
    parkRocket();
  }
  if (game.driving && !game.tool && !menuOpen && !game.aiming) { game.driving = null; toast(say('Parked. Press X to take the wheel again.', 'Parked. Tap Drive to take the wheel again.')); }
  setTool(null); clearSelection(); stopFollow(); setAiming(false); if (menuOpen) toggleBuildMenu(false); if (techOpen) toggleTechTree(false); if (bookOpen) toggleTipBook(false);
  inspect(null); camRide = null;
  if (logOpen) toggleLog(false);
}
// home: fly back to where you started; from a map or orbit view, come back down to the land too
function goHome() {
  game.driving = null; stopFollow(); camRide = null;
  if (mapStage) { savedView = null; mapStage = 0; }
  // your biggest country (in a shared world your own, not the host's); where you started if you have none
  const big = myCountries().filter(c => c.tiles).sort((a, b) => b.people - a.people)[0];
  if (big) game.active = big.id;
  const [x, y] = big ? [big.lx, big.ly] : [spawn.x + 0.5, spawn.y + 0.5];
  flyCam(x, y, cam.zoom < CFG.cityZoom ? CFG.startZoom * 0.7 : cam.zoom);
}
function nextCountry(dir) {
  const alive = myCountries().filter(c => c.tiles);
  if (!alive.length) return;
  const j = alive.indexOf(activeCountry());
  flyToCountry(alive[(j + (dir < 0 ? alive.length - 1 : 1)) % alive.length]);
}

// ---------- touch: one finger pans, two pinch-zoom, a tap is a click, a long press a right-click ----------
// Building and firing take two taps: the first shows the preview (reach, cost, range), a second tap on
// the same spot builds or fires. Box select and copy-paste stay mouse-only.
let lastTouch = -1e9;
const fingers = new Map();                         // finger id -> its last position
const tch = { drag: false, long: false, sx: 0, sy: 0, timer: 0, pending: null, hints: 0 };
function fingerMid() { const [a, b] = [...fingers.values()]; return [(a.x + b.x) / 2, (a.y + b.y) / 2, Math.hypot(a.x - b.x, a.y - b.y)]; }
canvas.addEventListener('pointerdown', e => {
  if (e.pointerType === 'mouse') return;
  e.preventDefault(); lastTouch = performance.now();
  canvas.setPointerCapture(e.pointerId);
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  cam.anim = null;
  clearTimeout(tch.timer);
  if (fingers.size === 1 && laserMode && game.flying && game.flying.ship) {
    laserHeld = true; laserAt = [e.clientX, e.clientY]; tch.drag = true; tch.long = true; return;
  }
  laserHeld = false;
  if (fingers.size === 1) {
    tch.drag = false; tch.long = false; tch.sx = e.clientX; tch.sy = e.clientY;
    tch.timer = setTimeout(() => {               // held still: a right-click (put the tool down)
      if (fingers.size !== 1 || tch.drag) return;
      tch.long = true; tch.pending = null;
      if (navigator.vibrate) navigator.vibrate(12);
      clickAt(2, tch.sx, tch.sy);
      startHold(tch.sx, tch.sy);                   // keep holding on one of your buildings: demolish it
    }, 500);
  } else tch.drag = true;                          // a second finger: a pinch, never a tap
});
canvas.addEventListener('pointermove', e => {
  const f = e.pointerType !== 'mouse' && fingers.get(e.pointerId);
  if (!f) return;
  lastTouch = performance.now();
  if (fingers.size >= 2) {
    const [mx0, my0, d0] = fingerMid();
    f.x = e.clientX; f.y = e.clientY;
    const [mx1, my1, d1] = fingerMid();
    const [bx, by] = toWorldRaw(mx1, my1);
    if (d0 > 0) cam.zoom = clamp(cam.zoom * d1 / d0, CFG.zoomMin, CFG.zoomMax);
    const [ax, ay] = toWorldRaw(mx1, my1);
    nudgeCam(bx - ax, by - ay);
    nudgeScreen(-(mx1 - mx0) / cam.zoom, -(my1 - my0) / cam.zoom);
    return;
  }
  if (laserHeld && fingers.size === 1) { laserAt = [e.clientX, e.clientY]; f.x = e.clientX; f.y = e.clientY; return; }
  if (!tch.drag && Math.hypot(e.clientX - tch.sx, e.clientY - tch.sy) > 10) { tch.drag = true; clearTimeout(tch.timer); cancelHold(); }
  if (tch.drag && !tch.long) { if (camRide && !game.flying && fingers.size < 2) camRide = null; nudgeScreen(-(e.clientX - f.x) / cam.zoom, -(e.clientY - f.y) / cam.zoom); }
  f.x = e.clientX; f.y = e.clientY;
});
function liftFinger(e, cancelled) {
  if (e.pointerType === 'mouse' || !fingers.delete(e.pointerId)) return;
  lastTouch = performance.now();
  if (!fingers.size) laserHeld = false;
  cancelHold();
  clearTimeout(tch.timer);
  if (fingers.size || cancelled || tch.drag || tch.long) return;
  touchTap(e.clientX, e.clientY);
}
canvas.addEventListener('pointerup', e => liftFinger(e, false));
canvas.addEventListener('pointercancel', e => liftFinger(e, true));
function touchTap(x, y) {
  if (game.aiming && !centreAim()) { const sh = shipAt(x, y); if (sh) { tch.pending = null; act({ t: 'fire', ship: sh.n, w: game.aimKind || 'missile' }); return; } }
  const [wx, wy] = toWorld(x, y), tx = Math.floor(wx), ty = Math.floor(wy);
  if ((game.tool || (game.aiming && !centreAim())) && inb(tx, ty)) {
    const p = tch.pending;
    if (!p || p.tool !== (game.tool || 'aim') || Math.hypot(tx - p.x, ty - p.y) > Math.max(1, 28 / cam.zoom)) {
      tch.pending = { x: tx, y: ty, tool: game.tool || 'aim' };
      mouse.x = x; mouse.y = y; mouse.in = true;    // the preview sits where you tapped
      if (tch.hints++ < 3) toast(game.aiming ? 'Tap again to fire here' : 'Tap again to build here · long-press to put it down');
      return;
    }
    [x, y] = toScreen(p.x + 0.5, p.y + 0.5);       // the second tap acts on the spot you previewed
    tch.pending = null;
    clickAt(0, x, y);
    mouse.in = !!(game.tool || game.aiming);
    return;
  }
  tch.pending = null;
  clickAt(0, x, y);
  mouse.in = !!(game.tool || game.aiming);
}

// ---------- touch screens: drag a building out of the bar onto the map to build it ----------
// Press a building in the bar and drag: a ghost of it follows a little above your finger, with its zone, and the help
// under the top bar says what's wrong with a spot that won't do. Let go on the map to build there; let go on a bad
// spot or back on the bar and nothing is built or spent. Holding the ghost near an edge scrolls the map.
// A bridge: drag from your coast across the water and let go on the far side. A plain tap on a slot says what it is.
// (a mouse on a touch screen still clicks the old way). A click is judged by the press that started it: iPhones can
// report a finger tap's click as a mouse click, which sent menu picks down the mouse path, so a building only reached
// the bar's recent slots once you had built it, and the expensive ones like the nuclear plant or silo never did.
let pressType = TOUCH ? 'touch' : 'mouse';
addEventListener('pointerdown', e => { pressType = e.pointerType || pressType; }, true);
const touchPick = e => TOUCH && (e.type === 'click' ? pressType : e.pointerType) !== 'mouse';
const DRAG_LIFT = 56;                              // the ghost sits this far above the finger, so the finger doesn't hide it
let barDrag = null, barHints = 0;
// a pick from the build menu: onto the first of the bar's two recent slots (unless it's on the bar already)
function toBar(type) {
  let k = game.hotbar.indexOf(type);
  if (k < 0) {
    game.hotbar[4] = game.hotbar[3]; game.barUsed[4] = game.barUsed[3];
    game.hotbar[3] = type; game.barUsed[3] = ++game.useTick; k = 3;
  }
  renderBuildBar();
  const el = $('build').children[k];
  if (el) { el.classList.add('just'); setTimeout(() => el.classList.remove('just'), 900); }
  if (barHints++ < 3) toast(`${CFG.buildings[type].name}: drag it from the bar onto the map to build`);
}
// the map between the bars, where a drop builds
const mapBand = () => [$('topbar').offsetHeight, $('bottom').getBoundingClientRect().top];
function bindBarDrag() {
  const bar = $('build');
  bar.addEventListener('pointerdown', e => {
    const el = e.target.closest('.bbtn[data-type]');
    if (!el || !touchPick(e) || !isUnlocked(el.dataset.type) || barDrag) return;
    e.preventDefault();
    try { bar.setPointerCapture(e.pointerId); } catch (_) {}   // (the bar can be redrawn mid-drag: hold on to the finger here, not on the slot)
    barDrag = { id: e.pointerId, type: el.dataset.type, sx: e.clientX, sy: e.clientY, fx: e.clientX, fy: e.clientY, moved: false, out: false };
  });
  bar.addEventListener('pointermove', e => {
    const d = barDrag;
    if (!d || e.pointerId !== d.id) return;
    d.fx = e.clientX; d.fy = e.clientY;
    if (!d.moved && Math.hypot(d.fx - d.sx, d.fy - d.sy) > 8) {
      d.moved = true; tips.dragged = true;
      if (menuOpen) toggleBuildMenu(false);
      if (techOpen) toggleTechTree(false);
      inspect(null); setAiming(false);
      setTool(d.type);
    }
    if (d.moved) barDragAim();
  });
  const end = cancelled => e => {
    const d = barDrag;
    if (!d || e.pointerId !== d.id) return;
    barDrag = null;
    if (!d.moved) { if (!cancelled) sayBarSlot(d.type); return; }
    const t = !cancelled && mouse.in ? hoverTile() : null;
    if (t && !game.over) dropBuilding(d.type, t.i);
    setTool(null);
    mouse.in = false;
  };
  bar.addEventListener('pointerup', end(false));
  bar.addEventListener('pointercancel', end(true));
  bar.addEventListener('lostpointercapture', end(true));
}
// where the ghost is: above the finger, and only over the map (dragging back onto the bar puts it away)
function barDragAim() {
  const d = barDrag, [top, bot] = mapBand();
  mouse.x = d.fx; mouse.y = d.fy - DRAG_LIFT;
  mouse.in = d.fy < bot && mouse.y > top;
  if (d.fy < bot - 60) d.out = true;               // it has been out on the map: from now on the bottom edge scrolls too
  if (d.type === 'bridge' && mouse.in) {           // a bridge starts at the last tile of your land the ghost crossed
    const t = hoverTile();
    if (t && isMine(t.i)) game.bridgeStart = t.i;
  }
}
// every frame while dragging: near an edge of the map the view scrolls that way, faster the closer you are
function stepBarDrag(dt) {
  const d = barDrag;
  if (!d || !d.moved) return;
  const [top, bot] = mapBand(), E = 44, gy = d.fy - DRAG_LIFT;
  const push = (gap) => gap < E ? (1 - Math.max(0, gap) / E) : 0;
  const vx = push(cw - d.fx) - push(d.fx), vy = push(gy - top) * -1 + (d.out ? push(bot - d.fy) : 0);
  if ((vx || vy) && mouse.in) { const sp = 520 * dt / cam.zoom; nudgeScreen(vx * sp, vy * sp); camRide = null; stopFollow(); }
  barDragAim();
}
// let go on the map: build it there, or say why not
function dropBuilding(type, i) {
  if (type === 'bridge') {
    const st = game.bridgeStart;
    if (st == null || st === i) return toast('Drag the bridge from your coast across the water, and let go on the land on the far side');
    return bridgeClick(i);
  }
  const why = canBuild(i, type);
  if (why) return toast(why.replace(/^Click one of your (\w+)s: a/, 'Drop it on one of your $1s: a'));
  act({ t: 'build', i, type });
}
// a plain tap on a slot: what it is and what it costs
function sayBarSlot(type) {
  const b = CFG.buildings[type], cost = Object.entries(shownCost(type)).filter(([, n]) => n > 0).map(([r, n]) => `${n} ${r}`).join(' · ');
  toast(`${b.name}${cost ? ': ' + cost : ''}. Drag it onto the map to build.`);
}

// on-screen buttons for touch screens: the keys, and a steering pad while you drive
function bindTouchButtons() {
  const onAct = e => {
    const b = e.target.closest('button[data-act]');
    if (!b) return;
    const what = b.dataset.act;
    if (what === 'build') toggleBuildMenu();
    else if (what === 'fire') toggleAim('missile');
    else if (what === 'nuke') toggleAim('nuke');
    else if (what === 'next') nextCountry(1);
    else if (what === 'map') toggleMapView();
    else if (what === 'home') goHome();
    else if (what === 'drive') nextVehicle();
    else if (what === 'cancel') cancelAll();
    else if (what === 'log') toggleLog();
    else if (what === 'tech') toggleTechTree();
    else if (what === 'tips') toggleTipBook();
  };
  bindBarDrag();
  $('tbar').addEventListener('click', onAct);
  $('mt-menu').addEventListener('click', onAct);
  // phones: the menu button at the top right opens more options; picking one closes them again
  const more = on => { $('mt-morepanel').classList.toggle('show', on); $('mt-more').classList.toggle('on', on); };
  $('mt-more').addEventListener('click', () => more(!$('mt-morepanel').classList.contains('show')));
  $('mt-expand').addEventListener('click', () => $('topbar').click());
  document.querySelector('#inspect .imore').addEventListener('click', () => $('inspect').classList.toggle('more'));
  document.querySelector('#inspect .iinfo').addEventListener('click', () => { $('inspect').classList.toggle('more'); updateInspect(); });
  $('mt-morepanel').addEventListener('click', e => { if (e.target.closest('button[data-act]')) { onAct(e); more(false); } });
  // phones: the bottom sheet's tabs; tapping the open one folds the sheet down to the people meter and the tabs
  $('mtabs').addEventListener('click', e => {
    const b = e.target.closest('button[data-tab]');
    if (!b) return;
    const tab = $('bottom').dataset.tab === b.dataset.tab ? '' : b.dataset.tab;
    $('bottom').dataset.tab = tab;
    for (const t of $('mtabs').children) t.classList.toggle('on', t.dataset.tab === tab);
  });
  $('bottom').dataset.tab = 'build';
  $('mt-all').addEventListener('click', () => toggleBuildMenu());
  // phones: the top bar is one row of numbers; a tap opens the full details, another closes them
  $('topbar').addEventListener('click', e => {
    if (innerWidth > 760 || e.target.closest('.res.country')) return;   // (phones: the country's name flies there instead)
    const open = $('topbar').classList.toggle('open');
    $('mt-expand').classList.toggle('on', open);
  });
  $('logbtn')?.addEventListener('click', () => toggleLog());
  $('buildbtn').addEventListener('click', () => toggleBuildMenu());
  $('haltbtn').addEventListener('click', () => { act({ t: 'halt' }); $('haltbtn').hidden = true; });
  $('techbtn')?.addEventListener('click', () => toggleTechTree());
  document.querySelector('#techtree .tt-x').addEventListener('click', () => toggleTechTree(false));
  for (const b of document.querySelectorAll('#dpad [data-key]')) {
    const k = b.dataset.key, up = () => { keys.delete(k); b.classList.remove('on'); };
    b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); keys.add(k); b.classList.add('on'); });
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
  }
  $('dp-settle').addEventListener('click', () => { if (game.flying) act({ t: 'engine', id: game.flying.n }); else if (game.driving) act({ t: 'settle', id: game.driving.id }); });
  $('dp-park').addEventListener('click', () => cancelAll());
  $('tip').addEventListener('click', e => {
    if (e.target.closest('.tip-next')) closeTip(false);
    else if (e.target.closest('.tip-x')) closeTip(true);
  });
  $('bm-tips').addEventListener('click', () => toggleTipBook(true));
  $('tb-onoff').addEventListener('click', () => toggleTips());
  $('tb-again').addEventListener('click', () => restartTips());
  document.querySelector('#tipbook .tt-x').addEventListener('click', () => toggleTipBook(false));
  $('bm-x').addEventListener('click', () => toggleBuildMenu(false));
  renderTipsButton();
  $('bm-new').addEventListener('click', () => { if (confirm('Start a new map? This deletes your saved game.')) newGame(); });
}
// the Stop advance button (on the people panel) shows only while one of your advances is under way
function updateHaltButtons() {
  const on = myPushes();
  const el = $('haltbtn'); if (el.hidden !== !on) el.hidden = !on;
}
// Fire and Nuke show only when a silo of that kind could hit what you're looking at: on phones the crosshair's spot
// (40% down the screen), on computers anywhere on the visible map (aiming follows the mouse there). A silo that's
// reloading still counts: the button stays, dimmed, so it doesn't blink away after every shot. While you're aiming
// that weapon the button always stays (it stops aiming). To stop it flickering at the edge of the range, it comes
// back as soon as you're in reach but goes only once you're 3 tiles past it for half a second.
const reachUI = { missile: { on: false, out: 0 }, nuke: { on: false, out: 0 } };
function weaponReach(kind) {
  const silos = silosOf(kind);
  if (!silos.length) { reachUI[kind].on = false; return { show: false, wait: false }; }
  const st = reachUI[kind], margin = st.on ? 3 : 0, now = performance.now();
  // Everything in drawn-space (where things are on screen, before any Moon tile lookup): each silo, the ground of the
  // body it stands on (your world's disk, or the Moon) and points of the screen. A silo counts when some point on
  // screen is on its body's ground and within its range: so looking at the Moon, space or another planet shows
  // nothing unless a silo up there reaches it. Locked onto a body (the Moon, a planet, the Sun), only silos on that
  // body count, even when your world is a dot in the corner.
  const F = moonFrame();
  const sites = silos.filter(b => !cam.follow || (cam.follow === 'moon' && onMoon(b.i))).map(b => {
    const x = b.i % W + 0.5, y = ((b.i / W) | 0) + 0.5, moon = y >= MOON_Y0;
    const [wx, wy] = moon ? moonToWorld(x, y) : [x, y];
    return { b, wx, wy, R: weaponOf(b).range + margin, gx: moon ? F.x : DISK.cx, gy: moon ? F.y : DISK.cy, gr: moon ? MOON.r : DISK.R };
  });
  const pts = [];
  if (TOUCH) pts.push(toWorldRaw(...aimScreen()));
  else for (let j = 0; j <= 18; j++) for (let k = 0; k <= 14; k++) pts.push(toWorldRaw(cw * j / 18, ch * k / 14));
  let reach = false, ready = false;
  for (const o of sites) {
    let hit = false;
    for (const [px, py] of pts) {
      if ((px - o.wx) ** 2 + (py - o.wy) ** 2 <= o.R * o.R && (px - o.gx) ** 2 + (py - o.gy) ** 2 <= o.gr * o.gr) { hit = true; break; }
    }
    if (hit) { reach = true; if ((o.b.ready || 0) <= game.time) { ready = true; break; } }
  }
  if (reach) { st.on = true; st.out = 0; }
  else if (st.on) { if (!st.out) st.out = now; else if (now - st.out > 500) st.on = false; }
  return { show: st.on, wait: st.on && reach && !ready };
}
function setAimButton(id, show, wait) {
  for (const el of document.querySelectorAll(`#tbar [data-act="${id}"]`)) {
    if (el.hidden !== !show) el.hidden = !show;
    if (el.classList.contains('wait') !== wait) el.classList.toggle('wait', wait);
  }
}
// computers: Fire, Nuke and Drive in a column at the right, under Build / Chat / Leave game, each only while it makes
// sense (the keys F, K and X still work)
function updatePcButtons() {
  const bottomH = $('bottom').offsetHeight, topH = $('topbar').offsetHeight;   // (read first: the menu fits between the bars)
  if (bottomH !== barH.bottom) { barH.bottom = bottomH; document.body.style.setProperty('--bottom-h', bottomH + 'px'); }
  if (topH !== barH.top) { barH.top = topH; document.body.style.setProperty('--top-h', topH + 'px'); }
  const show = (id, on) => { const el = document.querySelector(`#tbar [data-act="${id}"]`); if (el && el.hidden !== !on) el.hidden = !on; };
  const nuking = !!game.aiming && game.aimKind === 'nuke', firing = !!game.aiming && !nuking;
  const rm = weaponReach('missile'), rn = weaponReach('nuke');
  setAimButton('fire', firing || rm.show, !firing && rm.wait);
  setAimButton('nuke', nuking || rn.show, !nuking && rn.wait);
  show('drive', !game.driving && !game.flying && (game.expeditions.some(e => !e.auto && !e.done) || game.flights.some(f => !f.done)));
  show('cancel', false);
  const f = document.querySelector('#tbar [data-act="fire"]'), n = document.querySelector('#tbar [data-act="nuke"]');
  if (f.classList.contains('on') !== firing) f.classList.toggle('on', firing);
  if (n.classList.contains('on') !== nuking) n.classList.toggle('on', nuking);
  const all = $('mt-all'); if (all.classList.contains('on') !== menuOpen) all.classList.toggle('on', menuOpen);   // the All tile beside the build bar
}
// which buttons make sense right now
let barH = { bottom: -1, top: -1 };
function updateTouchButtons() {
  // Runs 10 times a second. Read the bar heights first, while the layout is still clean, and only write
  // what changed: a write followed by a read (or any change to a style on <body>) makes the browser redo
  // the layout and styles of the whole page.
  const bottomH = $('bottom').offsetHeight, topH = $('topbar').offsetHeight;
  let msgB = -1;
  if (innerWidth <= 760) {                         // phones: messages sit just above whatever is at the bottom: the bar, the tip, a card
    let y = $('bottom').getBoundingClientRect().top;
    if (!$('tip').hidden) y = Math.min(y, $('tip').getBoundingClientRect().top);
    if (!$('haltbtn').hidden) y = Math.min(y, $('haltbtn').getBoundingClientRect().top);
    if ($('inspect').classList.contains('open')) y = Math.min(y, $('inspect').getBoundingClientRect().top);
    const padB = Math.round(innerHeight - y + 10);  // aiming a missile: the Fire button sits above all that, and messages above it
    if (padB !== barH.pad) { barH.pad = padB; document.body.style.setProperty('--pad-b', padB + 'px'); }
    if (!$('launchpad').hidden) y = Math.min(y, $('launchpad').getBoundingClientRect().top);
    const dp = $('dpad');                          // flying or driving: above the steering buttons
    if (dp && !dp.hidden && dp.offsetHeight) y = Math.min(y, dp.getBoundingClientRect().top);
    msgB = Math.round(innerHeight - y + 6);
  }
  if (bottomH !== barH.bottom) { barH.bottom = bottomH; document.body.style.setProperty('--bottom-h', bottomH + 'px'); }
  if (topH !== barH.top) { barH.top = topH; document.body.style.setProperty('--top-h', topH + 'px'); }
  if (msgB >= 0 && msgB !== barH.msg) { barH.msg = msgB; document.body.style.setProperty('--msg-b', msgB + 'px'); }
  const tbarB = Math.round($('tbar').getBoundingClientRect().bottom);   // the card sits below the buttons, however many rows they take
  if (tbarB !== barH.tbar) { barH.tbar = tbarB; document.body.style.setProperty('--tbar-b', tbarB + 'px'); }
  const show = (id, on) => { for (const el of document.querySelectorAll(`[data-act="${id}"]`)) if (el.hidden !== !on) el.hidden = !on; };
  const anyOut = game.expeditions.some(e => !e.auto && !e.done) || game.flights.some(f => !f.done);
  const rm = weaponReach('missile'), rn = weaponReach('nuke'), firing = !!game.aiming && game.aimKind !== 'nuke', nuking = !!game.aiming && game.aimKind === 'nuke';
  setAimButton('fire', firing || rm.show, !firing && rm.wait);
  setAimButton('nuke', nuking || rn.show, !nuking && rn.wait);
  show('drive', anyOut && !game.driving && !game.flying);
  show('cancel', !!(game.tool || game.aiming || blueprint || cam.follow || menuOpen));
  show('next', myCountries().filter(c => c.tiles).length > 1);
  document.querySelector('#tbar [data-act="fire"]').classList.toggle('on', !!game.aiming && game.aimKind !== 'nuke');
  document.querySelector('#tbar [data-act="nuke"]').classList.toggle('on', !!game.aiming && game.aimKind === 'nuke');
  document.querySelector('#tbar [data-act="build"]').classList.toggle('on', menuOpen);
  $('mt-all').classList.toggle('on', menuOpen);
  $('dpad').classList.toggle('show', !!(game.driving || game.flying) && !menuOpen);
  // phones: with the truck's short card open (it has Settle and Park), the steering buttons sit just above it
  const onCard = innerWidth <= 760 && !!game.driving && inspected === game.driving && $('inspect').classList.contains('open');
  if ($('dpad').classList.contains('oncard') !== onCard) $('dpad').classList.toggle('oncard', onCard);
  if (onCard) {
    const padB = Math.round(innerHeight - $('inspect').getBoundingClientRect().top + 10);
    if (padB !== barH.pad) { barH.pad = padB; document.body.style.setProperty('--pad-b', padB + 'px'); }
  }
  const fly = !!game.flying, mid = fly ? [game.flying.engine ? 'Engine off' : 'Engine on', 'Let go'] : ['Settle', 'Park'];   // same pad, rocket words
  if ($('dp-settle').textContent !== mid[0]) { $('dp-settle').textContent = mid[0]; $('dp-park').textContent = mid[1]; }
  if (!game.driving && !game.flying) for (const k of ['arrowup', 'arrowdown', 'arrowleft', 'arrowright']) keys.delete(k);
}

function clampCam() {
  // you can pan out as far as the edge of the solar system
  const reach = SUN.dist + BODY.seedworld.orbit + BODY.seedworld.r * 6;
  cam.x = clamp(cam.x, DISK.cx - reach, DISK.cx + reach);
  cam.y = clamp(cam.y, DISK.cy - reach, DISK.cy + reach);
}
// M cycles: your view -> whole disk -> moon's orbit -> whole solar system -> back to your view
let mapStage = 0;
const orbitZoom = () => clamp(Math.min(cw, ch - 200) / (2 * (MOON.orbitR + MOON.r)) * 0.96, CFG.zoomMin, CFG.zoomMax);
const systemZoom = () => clamp(Math.min(cw, ch - 200) / (2 * (BODY.seedworld.orbit + BODY.seedworld.r * 2.5)) * 0.96, CFG.zoomMin, CFG.zoomMax);
function toggleMapView() {
  if (!game.flying) camRide = null;                // zooming out to the map lets go of a station
  game.driving = null;
  stopFollow();
  if (mapStage === 0) {
    savedView = { ...cam, anim: null }; mapStage = 1;
    const z = fitZoom(); flyCam(DISK.cx, DISK.cy + 36 / z, z);
  } else if (mapStage === 1) {
    mapStage = 2;
    const z = orbitZoom(); flyCam(DISK.cx, DISK.cy + 36 / z, z);
  } else if (mapStage === 2) {
    cam.anim = null;
    followBody('sun', { zoom: systemZoom(), quiet: true, keepView: true });   // the whole system, centred on the sun
    mapStage = 3;
  } else {
    if (savedView) {                               // glide back down to where you were
      const { x, y, zoom } = savedView;
      Object.assign(cam, savedView, { x: cam.x, y: cam.y, zoom: cam.zoom });
      flyCam(x, y, zoom);
    }
    savedView = null; mapStage = 0;
  }
}
// The camera can ride along with something moving (the rocket you fly, a space station you clicked): locked onto
// where it's drawn, so it holds still in the middle of the view the way a planet does when you lock onto it.
// `ox, oy` is the gap when the ride starts; it closes smoothly instead of jumping.
let camRide = null;
const rideOn = o => o === game.flying || (kindOf(o) === 'orbital' && game.orbitals.includes(o));
function rideWith(o) {
  const [x, y] = ridePos(o);
  camRide = { o, ox: cam.x - x, oy: cam.y - y };
}
const ridePos = o => kindOf(o) === 'orbital' ? shownOrbit(o) : shownFlight(o);
// Coming down over the ground, the camera backs out (never in) until the touchdown X is on screen with the rocket.
function fitLanding(dt) {
  const fp = flyPred, f = game.flying;
  if (!fp || fp.f !== f || !f.over || f.landed || fp.P.end !== 'land' || !fp.P.pts.length || zoomGoal) return;
  if (f.vh > 0) return;                            // (still climbing: the X runs off ahead of a rocket going up, so leave the view be)
  const [px, py] = fp.P.pts[fp.P.pts.length - 1], [wx, wy] = fp.P.grid ? moonToWorld(px, py) : [px, py];
  const [sx, sy] = toScreenRaw(wx, wy), m = Math.min(80, cw * 0.12), hud = document.getElementById('flight-hud');
  const c = hud && hud.style.display !== 'none' ? hud.getBoundingClientRect() : null;   // (and not under the rocket card)
  // (the card's own width plus a margin for the X's label: on a phone the card fills most of the screen's width, so a
  // fixed 200px margin covered the whole screen and the camera backed out forever)
  const underCard = c && sx > c.left - Math.min(200, c.left * 0.25) && sy > c.top - 30 && sy < c.bottom + 30;
  // (an X right by the rocket stays by it however far you back out: zooming out can't help, so don't)
  const [rx, ry] = toScreenRaw(...ridePos(f));
  if (Math.hypot(sx - rx, sy - ry) < 60) return;
  if (sx < m || sy < m + 60 || sx > cw - m || sy > ch - m - 60 || underCard) cam.zoom = Math.max(CFG.zoomMin, cam.zoom * Math.exp(-dt * 2));
}
function panKeys(dt) {
  if (game.flying && !cam.follow && (!camRide || camRide.o !== game.flying)) rideWith(game.flying);
  if (camRide && !cam.follow) {
    if (!rideOn(camRide.o)) camRide = null;
    else {
      const k = Math.exp(-dt * 5), [x, y] = ridePos(camRide.o);
      camRide.ox *= k; camRide.oy *= k;
      cam.x = x + camRide.ox; cam.y = y + camRide.oy;
      if (game.flying && (TOUCH || innerWidth < 700)) cam.y += innerHeight * 0.075 / cam.zoom;   // a phone: the ship sits a little high, below its panel and above the messages and buttons
      if (game.flying) { fitLanding(dt); return; }   // flying: the keys fly
      if (['w', 'a', 's', 'd', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown'].some(q => keys.has(q))) camRide = null;   // panning lets go
      else return;
    }
  }
  if (game.driving) {                              // at the wheel: the keys drive, and the camera rides along
    const e = game.driving, k = Math.min(1, dt * 7), [ex, ey] = shownPos(e);
    cam.x += (ex - cam.x) * k; cam.y += (ey - cam.y) * k;
    return;
  }
  const s = 600 / cam.zoom * dt;
  let dx = 0, dy = 0;
  if (keys.has('arrowleft') || keys.has('a')) dx -= s;
  if (keys.has('arrowright') || keys.has('d')) dx += s;
  if (keys.has('arrowup') || keys.has('w')) dy -= s;
  if (keys.has('arrowdown') || keys.has('s')) dy += s;
  if (dx || dy) nudgeScreen(dx, dy);
}

// ---------- camera follow (lock onto a body) ----------
// Locking onto a body puts the camera in that body's reference frame. For moons and rocky
// planets the camera moves AND turns with it, so the body holds perfectly still on screen (a
// tidally locked moon's planet then hangs in one spot in its sky). For the sun and the gas
// giants the camera just rides along, so you can watch things orbit around them.
function followBody(id, { zoom, quiet, keepView } = {}) {
  const e = LOCK[id];
  game.driving = null;
  cam.follow = id;
  setCamRot(0);
  cam.a0 = e.frame === 'rotating' && id !== 'moon' ? e.pos()[2] : 0;   // the body's spin angle at the moment you lock on (the Moon: square to its tiles)
  cam.zoom = clamp(zoom || (e.zoom ? e.zoom() : Math.min(cw, ch - 200) / (e.r() * 2.4)), CFG.zoomMin, CFG.zoomMax);
  cam.offX = 0; cam.offY = 30 / cam.zoom;              // nudge it up a little, clear of the bottom panels
  if (!keepView) { savedView = null; mapStage = 0; }
  applyFollow();
  if (!quiet) toast(TOUCH ? `Locked onto ${e.name}. Tap Cancel to let go.` : `Locked onto ${e.name}. Press ${e.key ? e.key.toUpperCase() + ' or ' : ''}Esc to let go.`);
}
const followMoon = () => followBody('moon');
const followVulcan = () => followBody('vulcan');
const followSun = () => followBody('sun');

// lock onto your world: back to the normal frame (the game is centred on your world), showing the whole disk
function lockWorld() {
  stopFollow();
  setCamRot(0);
  const z = fitZoom(); flyCam(DISK.cx, DISK.cy + 36 / z, z);
  savedView = null; mapStage = 1;
  toast('Locked onto your world.');
}
// select a country and fly the camera to fit it
function flyToCountry(c) {
  if (!c) return;
  game.active = c.id;
  game.driving = null;
  const [x0, y0, x1, y1] = c.box;
  if (y0 >= MOON_Y0) {                             // a Moon colony: lock the view onto the Moon, over the colony
    viewMoonAt((x0 + x1) / 2 + 0.5, (y0 + y1) / 2 + 0.5);
    return toast(`${c.full} · ${fmtNum(c.people)} people · ${c.tiles} tiles`);
  }
  stopFollow(); camRide = null;                   // (and let go of a station or the map view, so the camera stays on the land)
  if (mapStage) { savedView = null; mapStage = 0; }
  const z = clamp(Math.min(cw / (x1 - x0 + 16), (ch - 230) / (y1 - y0 + 16)), 1.2, 24);
  flyCam((x0 + x1) / 2 + 0.5, (y0 + y1) / 2 + 0.5, z);
  toast(`${c.full} · ${fmtNum(c.people)} people · ${c.tiles} tiles`);
}
// (screen only) the little arrow beside your country's name: a list of all your countries, on Earth and on the Moon.
// Pick one to make it the one the HUD shows and fly there (onto the Moon, or back down to Earth)
let countryListOpen = false;
function toggleCountryList(force) {
  countryListOpen = force === undefined ? !countryListOpen : force;
  const box = $('country-list');
  $('country-pick').classList.toggle('on', countryListOpen);
  box.hidden = !countryListOpen;
  if (!countryListOpen) return;
  const C = activeCountry(), mine = myCountries();
  box.innerHTML = '<div class="cl-head">Your countries</div>' + mine.map(c => {
    const moon = c.box[1] >= MOON_Y0;
    return `<button class="cl-item${c === C ? ' on' : ''}" data-id="${c.id}"><span class="cl-where" title="${moon ? 'On the Moon' : 'On Earth'}">${moon ? '🌙' : '🌍'}</span>`
      + `<span class="cl-name">${esc(c.full)}</span><span class="cl-ppl">${fmtNum(c.people)} people</span></button>`;
  }).join('');
  const r = document.querySelector('#topbar .res.country').getBoundingClientRect();
  box.style.top = Math.round(r.bottom + 6) + 'px';
  box.style.left = Math.round(Math.max(6, Math.min(r.left, innerWidth - box.offsetWidth - 6))) + 'px';
}
// glide the camera to a spot and zoom: eased in and out, longer for a bigger change of scale
function flyCam(x, y, z, dur) {
  zoomGoal = null;
  const zz = clamp(z, CFG.zoomMin, CFG.zoomMax);
  const d = Math.hypot(x - cam.x, y - cam.y), screens = d * Math.min(cam.zoom, zz) / Math.max(cw, ch);
  // far away: rise up mid-flight (zoom out until both ends fit), then come back down, instead of smearing the map past
  const hop = screens > 1.5 ? Math.log(Math.min(cam.zoom, zz) / clamp(Math.max(cw, ch) * 0.9 / d, CFG.zoomMin, CFG.zoomMax)) : 0;
  const span = Math.abs(Math.log(zz / cam.zoom)) + Math.min(screens, 3) + Math.max(0, hop);
  cam.anim = { x0: cam.x, y0: cam.y, z0: cam.zoom, x1: x, y1: y, z1: zz, t: 0, hop: Math.max(0, hop), dur: dur || clamp(0.45 + span * 0.12, 0.45, 1.3) };
}
function stepCamAnim(dt) {
  const a = cam.anim;
  if (!a) return;
  a.t = Math.min(1, a.t + dt / (a.dur || 0.7));
  const e = a.t < 0.5 ? 2 * a.t * a.t : 1 - (-2 * a.t + 2) ** 2 / 2;   // ease in-out
  cam.x = a.x0 + (a.x1 - a.x0) * e; cam.y = a.y0 + (a.y1 - a.y0) * e;
  cam.zoom = a.z0 * Math.pow(a.z1 / a.z0, e) * (a.hop ? Math.exp(-a.hop * Math.sin(Math.PI * e)) : 1);
  if (a.t >= 1) cam.anim = null;
}
function stopFollow() {
  if (!cam.follow) return;
  cam.follow = null;
  setCamRot(0);
}
// move the view by a WORLD-space delta (e.g. zoom-toward-cursor).
// While locked on, offsets live in the moon's frame, so turn the delta into that frame first.
function nudgeCam(dx, dy) {
  if (cam.follow) {
    cam.offX += dx * cam.cos - dy * cam.sin;
    cam.offY += dx * cam.sin + dy * cam.cos;
  } else { cam.x += dx; cam.y += dy; clampCam(); }
}
// move the view by a SCREEN-direction delta (keys), in tiles
function nudgeScreen(dx, dy) {
  if (cam.follow) { cam.offX += dx; cam.offY += dy; }
  else { cam.x += dx; cam.y += dy; clampCam(); }
}
function applyFollow() {
  const e = cam.follow && LOCK[cam.follow];
  if (!e) return;
  const [mx, my, a] = e.pos();
  if (e.frame !== 'rotating') { setCamRot(0); cam.x = mx + cam.offX; cam.y = my + cam.offY; return; }
  const spin = a - cam.a0;
  setCamRot(-spin);
  // the offset is fixed to the moon's surface, so it turns with the moon
  const c = Math.cos(spin), s = Math.sin(spin);
  cam.x = mx + cam.offX * c - cam.offY * s;
  cam.y = my + cam.offX * s + cam.offY * c;
}

