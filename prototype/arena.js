/*
 * The AI test world: a fresh world with only the AI in it (a new world's AI players), to watch how they grow and fight.
 *
 *   index.html?arena            (&seed=7 for a given map, &speed=20 to start faster, &grow=N: how big a nation may grow)
 *   await Arena.run(30)         from the console: fast-forward 30 game-minutes and get a report back
 *   Arena.report()              the report so far (also the Report button: it copies it)
 *
 * Your country is taken off the map at the start (its land goes back to free land), nothing is saved and nobody can
 * join (game.js and mp.js skip both for ?arena). It doesn't change the game's rules: it only steps the world faster
 * and reads what the nations do (aiFeed, filled by aiNote in countries.js).
 */
(() => {
  const P = new URLSearchParams(location.search);
  const STEP = 1 / CFG.tickHz;
  let speed = Math.max(0, Math.min(200, +P.get('speed') || 10)), paused = false;
  const samples = [];                              // once a game-minute: every nation's numbers
  const fmt = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  const big = v => v >= 1e4 ? Math.round(v / 1e3) + 'k' : v >= 1e3 ? (v / 1e3).toFixed(1) + 'k' : String(Math.round(v));

  // ---- the same seeded dice multiplayer uses (mp.js), so one seed plays out the same way every time
  game.rs = SEED | 0;
  simRand = pushRand = () => {
    const a = game.rs = (game.rs + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  // ---- nations stop growing at CFG.ai.maxTiles (5000 in a normal game: on this map they never meet). Here they keep
  // growing until they run into each other (&grow=N to set the limit; &grow=0 keeps the game's own)
  const grow = P.has('grow') ? +P.get('grow') : 60000;
  if (grow > 0) CFG.ai.maxTiles = grow;
  // ---- no player: your country goes, and the screen stays a spectator's
  for (const c of game.countries) if (c.alive && c.player === ME && c.tiles) { eliminate(null, ME, true); break; }
  // AI players (aiplayer.js), started as small as you. A new world has its own (spawnWorldBots); &bots=1,3,5 adds more
  // of those skills (an old world with nations: default one of each, 1 to 5; &bots=0 for none)
  const botSkills = P.has('bots') ? P.get('bots').split(',').map(Number).filter(k => k >= 1 && k <= 5) : game.bots && game.bots.length ? [] : [1, 2, 3, 4, 5];
  // (spread round the world, as far apart as the nations: the game's own start picker puts newcomers near the others)
  botSkills.forEach((k, j) => {
    const a = (j + simRand() * 0.5) / botSkills.length * Math.PI * 2, r = DISK.R * (0.35 + simRand() * 0.4);
    if (addBot(k, { x: Math.round(DISK.cx + Math.cos(a) * r), y: Math.round(DISK.cy + Math.sin(a) * r) }) < 0) addBot(k);
  });
  game.over = true; game.driving = null; game.tool = null;
  document.body.classList.add('dead', 'arena');
  const died = document.getElementById('died'); if (died) died.remove();
  const tip = document.getElementById('tip'); if (tip) tip.hidden = true;
  // the whole map in view
  cam.x = W / 2; cam.y = CFG.mapH / 2;
  cam.zoom = Math.max(0.2, Math.min(innerWidth / W, innerHeight / CFG.mapH) * 0.95);

  // ---- numbers
  function stats(n) {
    let cities = 0, arms = 0;
    for (const b of game.buildings) {
      if (aiOf[b.i] !== n.id + 1) continue;
      if (b.type === 'settlement') cities++;
      else if (isMilitary(b)) arms++;
    }
    const wars = Object.keys(n.war || {}).filter(k => atWar(n, k)).map(k => k[0] === 'n' ? k : 'p' + k);
    return { id: n.id, name: n.short || n.full, alive: n.alive, people: Math.round(n.people), cap: Math.round(n.cap || 0), tiles: n.tiles,
      cities, arms, iron: Math.round(n.iron || 0), wars, warn: n.warn ? sideKey(n.warn.p) : null, strength: n.alive ? Math.round(strengthOf('n' + n.id)) : 0 };
  }
  function sample() {
    const m = Math.floor(game.time / 60);
    if (samples.length && samples[samples.length - 1].m >= m) return;
    samples.push({ m, nations: game.nations.map(stats), bots: (game.bots || []).map(botStats) });
  }
  const sideLabel = s => s[0] === 'n' ? (game.nations[+s.slice(1)].short || game.nations[+s.slice(1)].full) : playerName(+s.slice(1));
  function report() {
    sample();
    const count = re => aiFeed.filter(e => re.test(e.text)).length;
    return {
      seed: SEED, minutes: +(game.time / 60).toFixed(1),
      counts: {
        warnings: count(/massing troops/), wars: count(/^⚔/), raids: count(/ sends \d+ soldiers/), truces: count(/^Truce:/),
        refused: count(/turns down/), wipedOut: game.nations.filter(n => !n.alive).length,
      },
      nations: game.nations.map(stats),
      players: (game.bots || []).map(botStats).map(b => ({ ...b, firstIron: b.firstIron == null ? null : fmt(b.firstIron) })),
      timeline: samples.map(s => ({ m: s.m, people: s.nations.map(n => n.people), tiles: s.nations.map(n => n.tiles) })),
      events: aiFeed.map(e => `${fmt(e.t)} ${e.text}`),
    };
  }
  // fast-forward, for testing from the console: steps the world `minutes` game-minutes as fast as it can
  async function run(minutes = 10) {
    const end = game.time + minutes * 60;
    paused = true; arenaHold = true;
    while (game.time < end) {
      const t0 = performance.now();
      while (game.time < end && performance.now() - t0 < 40) { simTick(STEP); sample(); }
      await new Promise(r => setTimeout(r, 0));
    }
    paused = false;
    draw();
    return report();
  }

  // ---- stepping faster than the game's own loop (it does 1x: this adds the rest)
  let last = performance.now(), owed = 0;
  function pump() {
    const now = performance.now(), dt = Math.min(0.25, (now - last) / 1000);
    last = now;
    if (paused || speed <= 1) { owed = 0; return; }
    owed += dt * (speed - 1);
    const t0 = performance.now();
    while (owed >= STEP && performance.now() - t0 < 30) { simTick(STEP); owed -= STEP; }
    if (owed > 1) owed = 1;                        // a slow machine runs it slower instead of piling up
    sample();
  }
  (function loop() { pump(); requestAnimationFrame(loop); })();

  // ---- the panel
  const css = document.createElement('style');
  css.textContent = `
    #arena{position:fixed;left:8px;top:8px;z-index:60;width:min(430px,calc(100vw - 16px));max-height:calc(100vh - 16px);overflow:auto;
      background:rgba(14,18,26,.88);color:#e8ecf2;font:12px/1.35 system-ui,sans-serif;border-radius:10px;padding:8px 10px;box-shadow:0 4px 18px rgba(0,0,0,.4)}
    #arena h3{margin:0 0 6px;font-size:13px;display:flex;gap:6px;align-items:center;flex-wrap:wrap}
    #arena h3 b{flex:1}
    #arena button{background:#2a3242;color:#e8ecf2;border:0;border-radius:6px;padding:3px 7px;font:inherit;cursor:pointer}
    #arena button.on{background:#4f7cff}
    #arena table{width:100%;border-collapse:collapse;margin:4px 0}
    #arena td,#arena th{padding:2px 4px;text-align:right;white-space:nowrap}
    #arena th{color:#9aa6b8;font-weight:500}
    #arena td:first-child,#arena th:first-child{text-align:left}
    #arena tr.n,#arena tr.b{cursor:pointer}
    #arena tr.n:hover,#arena tr.b:hover{background:rgba(255,255,255,.06)}
    #arena tr.dead{opacity:.4}
    #arena .sw{display:inline-block;width:9px;height:9px;border-radius:2px;margin-right:5px;vertical-align:-1px}
    #arena .st{color:#ffb4a8;white-space:normal;text-align:left;max-width:120px}
    #arena .st.w{color:#ffd37a}
    #arena .feed div{padding:2px 0;border-top:1px solid rgba(255,255,255,.06);cursor:pointer}
    #arena .feed span{color:#9aa6b8;margin-right:6px}
    #arena.min .body{display:none}
    @media (max-width:600px){#arena{max-height:44vh;font-size:11px;padding:6px 8px}#arena td,#arena th{padding:1px 3px}#arena .feed div:nth-child(n+5){display:none}}`;
  document.head.appendChild(css);
  const box = document.createElement('div');
  box.id = 'arena';
  document.body.appendChild(box);
  const SPEEDS = [1, 5, 20, 60];
  box.innerHTML = `<h3><b>AI test world · seed ${SEED} · <span id="ar-t"></span></b>
    <button id="ar-pause">❚❚</button>${SPEEDS.map(s => `<button data-s="${s}">${s}×</button>`).join('')}
    <button id="ar-rep" title="Copy a report of this world so far">Report</button><button id="ar-min" title="Hide or show">–</button></h3>
    <div class="body"><table${game.nations.length ? '' : ' hidden'}><thead><tr><th>Nation</th><th>People</th><th>Land</th><th>Cities</th><th>Arms</th><th>Iron</th><th>War</th></tr></thead><tbody id="ar-rows"></tbody></table>
    <table><thead><tr><th>AI player</th><th>Skill</th><th>People</th><th>Land</th><th>Cities</th><th>Arms</th><th title="Iron coming in per second">Iron/s</th><th title="When it first mined iron">1st iron</th></tr></thead><tbody id="ar-bots"></tbody></table>
    <div class="feed" id="ar-feed"></div></div>`;
  const fly = at => { if (at && typeof flyToSpot === 'function') flyToSpot(at); };
  box.querySelector('#ar-pause').onclick = () => { paused = !paused; draw(); };
  for (const b of box.querySelectorAll('[data-s]')) b.onclick = () => { speed = +b.dataset.s; paused = false; draw(); };
  box.querySelector('#ar-min').onclick = e => { e.currentTarget.textContent = box.classList.toggle('min') ? '+' : '–'; };   // (+: it opens again)
  box.querySelector('#ar-rep').onclick = () => {
    const r = report(), text = JSON.stringify(r, null, 1);
    console.log('Arena report', r);
    try { navigator.clipboard.writeText(text); toast('Report copied (also in the console)'); } catch (e) { toast('Report is in the console'); }
  };
  let feedShown = -1;
  function draw() {
    arenaHold = paused;                            // (the game's own 1x steps hold too)
    box.querySelector('#ar-t').textContent = fmt(game.time) + (paused ? ' · paused' : '');
    box.querySelector('#ar-pause').classList.toggle('on', paused);
    for (const b of box.querySelectorAll('[data-s]')) b.classList.toggle('on', !paused && +b.dataset.s === speed);
    const meter = k => '▮'.repeat(k) + '<span style="opacity:.25">' + '▮'.repeat(5 - k) + '</span>';
    box.querySelector('#ar-bots').innerHTML = (game.bots || []).map(botStats).sort((a, b) => b.people - a.people).map(s => {
      const col = (game.players[s.pid] || {}).col || [200, 200, 200];
      const at = myCountries(s.pid)[0];
      return `<tr class="b${s.alive ? '' : ' dead'}" data-p="${s.pid}"><td><span class="sw" style="background:rgb(${col.join(',')})"></span>${s.name.replace(/^AI /, '')}</td>
        <td>${meter(s.skill)}</td><td>${s.alive ? big(s.people) : '–'}</td><td>${big(s.tiles)}</td><td>${s.cities}</td><td>${s.arms}</td>
        <td>${s.ironRate}</td><td>${s.firstIron == null ? '–' : fmt(s.firstIron)}</td></tr>`;
    }).join('');
    for (const tr of box.querySelectorAll('tr[data-p]')) tr.onclick = () => { const c = myCountries(+tr.dataset.p)[0]; if (c) fly([c.lx, c.ly]); };
    const rows = game.nations.map(stats).sort((a, b) => (b.alive - a.alive) || b.strength - a.strength);
    box.querySelector('#ar-rows').innerHTML = rows.map(s => {
      const n = game.nations[s.id];
      const st = s.wars.length ? '⚔ ' + s.wars.map(sideLabel).join(', ') : s.warn ? '→ ' + sideLabel(s.warn) : '';
      return `<tr class="n${s.alive ? '' : ' dead'}" data-n="${s.id}"><td><span class="sw" style="background:${n.hex}"></span>${s.name}</td>
        <td>${s.alive ? big(s.people) : '–'}</td><td>${big(s.tiles)}</td><td>${s.cities}</td><td>${s.arms}</td><td>${s.iron}</td>
        <td class="st${s.wars.length ? '' : ' w'}">${s.alive ? st : 'wiped out'}</td></tr>`;
    }).join('');
    for (const tr of box.querySelectorAll('tr.n')) tr.onclick = () => { const n = game.nations[+tr.dataset.n]; fly([n.lx, n.ly]); };
    if (feedShown !== aiFeed.length) {
      feedShown = aiFeed.length;
      const last = aiFeed.slice(-14).reverse();
      const feed = box.querySelector('#ar-feed');
      feed.innerHTML = last.length ? last.map((e, j) => `<div data-j="${j}"><span>${fmt(e.t)}</span>${e.text}</div>`).join('') : `<div><span>–</span>Nothing yet: the ${game.nations.length ? 'nations' : 'AI players'} are growing.</div>`;
      for (const d of feed.querySelectorAll('[data-j]')) d.onclick = () => fly(last[+d.dataset.j].at);
    }
  }
  setInterval(draw, 500);
  draw();

  window.Arena = { run, report, samples, get speed() { return speed; }, set speed(v) { speed = v; }, pause: v => { paused = v ?? !paused; draw(); } };
})();
