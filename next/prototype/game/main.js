'use strict';
// ======================================================================
// main loop
// ======================================================================
// How far (seconds) the picture runs ahead of the last sim step; 0 except while a frame is drawn (see frame()).
let lead = 0;
// where an expedition is on screen: carried on from its last step by its own speed, so it glides between steps
function shownPos(e) {
  if (!lead || e.done) return [e.x, e.y];
  if (e.auto) {
    const dx = e.tx - e.x, dy = e.ty - e.y, d = Math.hypot(dx, dy), s = Math.min(d, CFG.expeditionSpeed * lead);
    return d > 0 ? [e.x + dx / d * s, e.y + dy / d * s] : [e.x, e.y];
  }
  return [e.x + (e.vx || 0) * lead, e.y + (e.vy || 0) * lead];
}

function init() {
  resize();
  window.addEventListener('resize', resize);
  // let the "Generating world" screen paint before the heavy work starts
  setTimeout(start, 40);
}

function start() {
  const t0 = performance.now();
  generateWorld();
  paintTerrain();
  paintSun();
  paintVulcan();
  for (const b of Object.values(BODY)) b.paint(b);
  makeStars();
  iconFill();
  cam.x = spawn.x + 0.5; cam.y = spawn.y + 0.5;
  if (RESUME) {
    try { loadGame(RESUME); }
    catch (e) {                                     // a save from an incompatible version: drop it and start this map fresh
      console.warn('Could not load the save; starting fresh', e);
      noSave = true;
      try { localStorage.removeItem(SAVE_KEY); } catch (e2) { /* storage blocked */ }
      location.reload();
      return;
    }
  }
  if (['garrison', 'cheat', 'name', 'fresh'].some(k => params.has(k))) sendLinkCheat();
  buildMenu();
  bindTouchButtons();
  checkUnlocks(true);
  renderNewBadges();
  // autosave every 10 s, in a moment the browser has nothing else to do (not in the middle of a frame)
  setInterval(() => (window.requestIdleCallback ? requestIdleCallback(saveGame, { timeout: 2000 }) : saveGame()), 10000);
  if (params.has('bot')) {                         // ?bot: a simple AI plays your side (prototype/bot.js), for playtesting
    const sc = document.createElement('script');
    sc.src = 'bot.js?v=3';
    document.body.appendChild(sc);
  }
  window.addEventListener('beforeunload', saveGame);
  document.addEventListener('visibilitychange', () => { if (document.hidden) saveGame(); });
  window.__game.genMs = Math.round(performance.now() - t0);
  const ld = $('loading');
  if (ld) ld.remove();
  if (RESUME && !noSave) toast(`Welcome back: game loaded (seed ${SEED}, ${fmtTime(game.time)} played). It autosaves every 10 s; ${say('N starts a new map', 'New map is in the Build menu')}.`);
  else if (!newPlayer) toast(`Map seed ${SEED} · this seed's far planet: ${SEED_PLANET.name}, a ${SEED_PLANET.kind === 'gas' ? 'gas giant' : 'rocky world'}${say(' (click it in space to visit)', '')}`);

  NET.boot();                                      // a shared world (?host= / ?join=): connect (mp.js)
  if (perfOn()) startPerfMeter();
  const step = 1 / CFG.tickHz;
  let last = performance.now(), acc = 0, hudT = 0, lastDraw = -1e9;
  function frame(now) {
    // ask for the next frame first: a bug in one frame must never stop the game for good
    requestAnimationFrame(frame);
    // phones: 30 frames a second (half the drawing on a 60 Hz screen, a quarter on 120 Hz: less heat and battery),
    // but every frame while a finger is on the screen, just after, or while the camera glides or zooms on its own.
    // The world's steps don't care: the next frame simply runs the steps it is owed.
    if (TOUCH && now - lastDraw < 1000 / PHONE_FPS - 4 && !screenBusy(now)) return;
    lastDraw = now;
    drawnFrames++;
    try { frameBody(now); } catch (err) { reportError(err); }
  }
  function frameBody(now) {
    const dt = Math.min(0.25, (now - last) / 1000);
    last = now;
    acc += dt;
    // catch up at most 3 steps a frame: a slow phone that can't keep up runs the game a little slower,
    // instead of piling up more and more steps each frame until it freezes
    if (NET.on) acc = NET.frame(acc, step);         // a shared world: the host keeps time (mp.js)
    else for (let n = 0; acc >= step && n < 3; n++) { acc -= step; feedSteer(); feedLaser(); simTick(step); }
    if (acc > step) acc = step;
    // The sim steps 20 times a second, the screen 60+. Draw the world `lead` seconds past the last step
    // (game.time moved forward just for the drawing), so the sun, moon, planets, trucks and trains glide
    // instead of hopping 20 times a second. Ticks never see this: game.time goes back right after.
    const simTime = game.time;
    lead = acc; game.time = simTime + lead;
    try {
      panKeys(dt);
      stepCamAnim(dt);
      stepZoom(dt);
      stepBarDrag(dt);
      applyFollow();
      stepHold();
      render();
      drawHold();
    } finally { game.time = simTime; lead = 0; }
    hudT += dt;
    // touch buttons first: they read the layout, which is only clean before the HUD writes into the page
    if (hudT > 0.1) { updateLaunchPad(); if (TOUCH) updateTouchButtons(); else updatePcButtons(); updateHaltButtons(); updateHud(); checkAwaiting(); updateInspect(); truceAskUI(); hudT = 0; }
  }
  requestAnimationFrame(frame);
}

// handy for debugging/testing in the browser console
window.__game = { RFX, shuttleAt, padWorld, launchRocket, predictPath, moonAt, flyStep, touchKind, takeRocket, gridToWorldAt, MOON, FLY_HOME, FLY_MOON, moonColony: (x = moonGridX, y = moonGridY, n = 60) => arrive({ tx: x + 0.5, ty: y + 0.5, n, kit: { wood: 150, stone: 150, iron: 150 }, player: PID }), moonGridX, moonGridY, MOON_X0, MOON_Y0, MOON_S, onMoon, simTick, resetSimCaches, joinPlayer, myCountries, applyCommand, act, ME, isMine, asPlayer, TOUCH, DISK, makeStation, orbitOf, inspect, pickAt, updateInspect, touchTap, mouse, nextVehicle, game, cam, CFG, SEED, tick, updateHud, liveCountry, countryAt, activeCountry, nearestCountryTo, countryOf, isUnlocked, toggleBuildMenu, startPush, SEED_PLANET, planetRecipe, BODY, LOCK, followBody, genericPos, genericBiomeAt, moonPos, sunPos, vulcanPos, followVulcan, vulcanBiomeAt, vulcanBiome, followSun, followMoon, lockWorld, moonBiomeAt, moonBiome, applyFollow, toWorld, toScreen, tryBuild, launchExpedition, recomputeNetwork, idx, biome, owner, landmass, isCoastal, OCEAN, depositOf, deposits, canBuild, aiOf, nationAt, defenseAt, fireMissile, setAiming, explode, saveGame, SAVE_KEY, recomputeBuildings, building, buildingAt, freePeople, params, isHarvested, harvestGain, render, recomputeNetwork2: recomputeNetwork, aiTake, stepRaid, tryIntercept, gunStep, yourMortars, underFire, isMilitary, aiThink, aiFire, provoke, pickWeapon, launchShot, keys, settleExpedition, settleSite, takeWheel, settlementGain, settlementCap, settlementLevel, isServed, sideOf, stopSaving: () => { noSave = true; }, bridgePlan, bridgeClick, bridgeAt, setTool, clickAt, supplyWish, shortOf, askFor, placeBuilding, arrive, upgradeCity, upgradeStep, cityLevel, poweredShare, poweredHousing, feedLaser, toggleLaser, fusionBlast, laserState: () => ({ laserMode, laserHeld }) };
init();

// ?perf (remembered on this device until ?perf=0): a speed meter in the corner, to find out what makes a phone lag.
// Frames a second, the slowest frame, and how many ms of each frame go to each part of the game's own work. If the
// frames are slow but the parts add up to little, the time is going to the phone's graphics, not the game's code.
function perfOn() {                               // (a function, not a const: the game boots before this line is reached)
  try { if (params.has('perf')) localStorage.setItem('mc-perf', params.get('perf') === '0' ? '' : '1'); return !!localStorage.getItem('mc-perf'); }
  catch (e) { return params.has('perf') && params.get('perf') !== '0'; }
}
function startPerfMeter() {
  const parts = ['simTick', 'render', 'updateHud', 'updateInspect', 'updateTouchButtons', 'drawSpace', 'drawAtmosphere', 'drawWorldImage',
    'flushLayer', 'drawFar', 'paintFar', 'drawTownCentres', 'drawRoads', 'drawPipes', 'drawBridges', 'drawUraniumGlow', 'strokeRoute',
    'drawDepositsDetail', 'drawVehicles', 'drawFlights', 'drawStations', 'drawPops', 'drawCityLevels', 'drawRingFx', 'drawRings',
    'drawCountryLabels', 'drawMissiles', 'drawClaimFlash', 'drawSun', 'drawMoon', 'drawOuterBodies', 'drawVulcan'];
  const T = {};
  const wrap = (obj, k, label) => {
    const f = obj[k];
    if (typeof f !== 'function') return;
    T[label] = 0;
    obj[k] = function (...a) { const t = performance.now(); try { return f.apply(this, a); } finally { T[label] += performance.now() - t; } };
  };
  for (const k of parts) wrap(window, k, k);
  wrap(NET, 'frame', 'net+sim');
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;left:6px;top:50%;z-index:99;pointer-events:none;background:rgba(0,0,0,0.78);color:#9dff7a;font:11px/1.35 monospace;padding:6px 8px;border-radius:6px;white-space:pre';
  document.body.appendChild(box);
  let frames = 0, worst = 0, slow = 0, prev = performance.now(), from = prev, seen = drawnFrames;
  (function tickMeter(now) {
    requestAnimationFrame(tickMeter);
    if (drawnFrames === seen) return;              // count the frames the game drew (a phone skips some: see frame())
    seen = drawnFrames;
    const gap = now - prev; prev = now; frames++;
    if (gap > worst) worst = gap;
    if (gap > 50) slow++;
    if (now - from < 1000) return;
    const n = frames, top = Object.entries(T).filter(([k]) => k !== 'render').sort((a, b) => b[1] - a[1]).slice(0, 8);
    box.textContent = `${Math.round(n * 1000 / (now - from))} fps · slowest ${Math.round(worst)} ms · ${slow} hitches\n`
      + `zoom ${cam.zoom.toFixed(2)} · dpr ${dpr} · ${canvas.width}x${canvas.height}\n`
      + `render ${(T.render / n).toFixed(1)} ms/frame\n`
      + top.map(([k, v]) => `${k} ${(v / n).toFixed(2)}`).join('\n');
    for (const k in T) T[k] = 0;
    frames = 0; worst = 0; slow = 0; from = now;
  })(performance.now());
}
