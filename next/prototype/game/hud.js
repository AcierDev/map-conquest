'use strict';
// ======================================================================
// HUD
// ======================================================================
function iconFill() {
  document.querySelectorAll('[data-icon]').forEach(el => { el.innerHTML = SVG[el.dataset.icon]; });
}
// The build bar: 5 slots on keys 1-5, the same on a phone. The first three are always Settlement, Logger's cabin
// and Miner's camp. The last two are your 2 latest builds of anything else: something new takes the slot you
// built from less recently, so the other one keeps its key. Empty, a slot opens the build menu.
const SLOT_KEYS = ['1', '2', '3', '4', '5'];
const FIXED_SLOTS = ['settlement', 'cabin', 'camp'];
// the E menu's tabs, each a few of the buildings' categories
const BUILD_TABS = [
  { id: 'settle', name: 'Settle', cats: ['Housing'] },
  { id: 'transport', name: 'Transport', cats: ['Transport'] },
  { id: 'mining', name: 'Mining', cats: ['Resources'] },
  { id: 'power', name: 'Power', cats: ['Energy'] },
  { id: 'weapons', name: 'Weapons', cats: ['Military'] },
];
const tabOf = type => BUILD_TABS.find(t => t.cats.includes(CFG.buildings[type].cat)) || BUILD_TABS[0];
const tabTypes = tab => Object.keys(CFG.buildings).filter(t => tab.cats.includes(CFG.buildings[t].cat))
  .sort((a, b) => (CFG.buildings[a].unlock || 0) - (CFG.buildings[b].unlock || 0) || tab.cats.indexOf(CFG.buildings[a].cat) - tab.cats.indexOf(CFG.buildings[b].cat));
// NEW: unlocked by your population, and not looked at in the E menu yet (the starting buildings never are)
const isNewTech = type => isUnlocked(type) && (CFG.buildings[type].unlock || 0) > 0 && !game.seenTech.has(type);
const newCount = types => types.filter(isNewTech).length;
// something was just built from `type`: unless it has its own slot, it goes on one of the two recent slots
function noteBuilt(type) {
  if (!CFG.buildings[type] || PID !== ME) return;   // (a friend's build in a shared world: their bar, not this screen's)
  if (isNewTech(type)) { game.seenTech.add(type); renderNewBadges(); }
  if (!FIXED_SLOTS.includes(type)) {
    let k = game.hotbar.indexOf(type);
    if (k < 3) k = !game.hotbar[3] ? 3 : !game.hotbar[4] ? 4 : game.barUsed[3] <= game.barUsed[4] ? 3 : 4;
    game.hotbar[k] = type;
    game.barUsed[k] = ++game.useTick;
  }
  renderBuildBar();
}
// a build card's picture: the Moon one while the bar shows Moon prices (see MOON_CARD), and why a card is no use up there
const cardIcon = (type, moon) => moon && MOON_CARD[type] && SVG[MOON_CARD[type]] || SVG[type];
const offMoon = (type, moon) => moon && NOT_ON_MOON[type];
function renderBuildBar() {
  const wrap = $('build'), moon = pricesOnMoon();
  wrap.innerHTML = '';
  wrap.classList.toggle('moon', moon);
  game.hotbar.forEach((type, k) => {
    const el = document.createElement('div');
    if (!type || !CFG.buildings[type]) {           // nothing built here yet: a slot that opens the build menu
      el.className = 'bbtn empty';
      el.innerHTML = `<div class="key">${SLOT_KEYS[k]}</div><div class="tile">+</div><div class="name">Build</div>`;
      el.title = 'Your latest builds go here';
      el.addEventListener('click', () => toggleBuildMenu(true));
      return wrap.appendChild(el);
    }
    const b = CFG.buildings[type];
    const off = offMoon(type, moon);
    el.className = 'bbtn' + (game.tool === type ? ' sel' : '') + (k >= 3 ? ' recent' : '') + (off ? ' nomoon' : ''); el.dataset.type = type;
    if (off) el.title = `Not on the Moon: ${off}`;
    const cost = Object.entries(shownCost(type)).map(([r, n]) =>
      `<span data-r="${r}" data-n="${n}">${SVG[RES_ICON[r]]}${n}</span>`).join('');
    el.innerHTML = `<div class="key">${SLOT_KEYS[k]}</div><div class="tile">${cardIcon(type, moon)}</div>
      <div class="name">${b.name}</div>${off ? '<div class="cost off">Not on Moon</div>' : `<div class="cost">${cost}</div>`}`;
    el.addEventListener('click', e => { if (!touchPick(e) || !isUnlocked(type)) setTool(game.tool === type ? null : type); });
    wrap.appendChild(el);
  });
}
function buildMenu() {
  renderBuildBar();
  document.querySelector('#topbar .res.country').addEventListener('click', () => flyToCountry(activeCountry()));
  $('country-pick').addEventListener('click', e => { e.stopPropagation(); toggleCountryList(); });
  $('country-list').addEventListener('click', e => {
    const b = e.target.closest('.cl-item'); if (!b) return;
    const c = myCountries().find(c => c.id === +b.dataset.id);
    toggleCountryList(false);
    if (c) flyToCountry(c);
  });
  // a press anywhere else, or Esc, closes it
  addEventListener('pointerdown', e => { if (countryListOpen && !e.target.closest('#country-list, #country-pick')) toggleCountryList(false); }, true);
  addEventListener('keydown', e => { if (countryListOpen && e.key === 'Escape') { toggleCountryList(false); e.stopImmediatePropagation(); } }, true);
  // close on the press itself: on phones the click after a tap can get lost, so the X seemed to do nothing
  const closeCard = () => { if (camRide && camRide.o === inspected && !game.flying) camRide = null; inspect(null); };
  const ix = document.querySelector('#inspect .ix');
  ix.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); closeCard(); });
  ix.addEventListener('click', closeCard);         // keyboard (Enter on the focused X)
  // buttons on a card (rebuilt as the numbers change, so catch the press itself)
  $('inspect').addEventListener('pointerdown', e => {
    const btn = e.target.closest && e.target.closest('[data-act]'), what = btn && btn.dataset.act, o = inspected;
    if (!what || btn.disabled || !o) return;
    e.preventDefault();
    if (what === 'expand') act({ t: 'expand', n: o.n });
    else if (what === 'truce' && o.rival) act({ t: 'truce', to: o.rival });
    else if (what === 'untruce' && o.rival) act({ t: 'untruce', to: o.rival });
    else if (what === 'war' && o.rival) act({ t: 'war', to: o.rival });
    else if (what === 'upgrade' && (o.type === 'settlement' || o.type === 'turret')) act({ t: 'upgrade', i: o.i });
    else if (what === 'supply') act({ t: 'supply', i: o.i, n: Number(btn.dataset.n) });
    else if (what === 'unsupply') act({ t: 'supply', i: o.i, n: null });
    else if ((what === 'ferryon' || what === 'ferryoff') && o.type === 'pad') act({ t: 'ferry', i: o.i, on: what === 'ferryon' });
    else if (what === 'launch' && (o.type === 'station' || o.type === 'port')) act({ t: 'build', i: o.i, type: o.type === 'port' ? 'boat' : 'truck' });
    else if (what === 'pad' && o.type === 'pad') act({ t: 'pad', i: o.i });
    else if (what === 'padpause' && o.type === 'pad') act({ t: 'padpause', i: o.i });
    else if ((what === 'dockbuild' || what === 'dockpause' || what === 'docklaunch') && o.type === 'dock') act({ t: 'dock', i: o.i, a: what === 'dockbuild' ? 'build' : what === 'docklaunch' ? 'launch' : 'pause' });
    else if (what === 'settle' && game.driving === o) act({ t: 'settle', id: o.id });   // (phones: the truck card's Settle / Park / Drive)
    else if (what === 'park' && game.driving === o) return cancelAll();
    else if (what === 'wheel' && kindOf(o) === 'exp' && !o.done) { game.flying = null; takeWheel(o); }
    else if (what === 'aim') { toggleAim(btn.dataset.n === 'nuke' ? 'nuke' : 'missile'); if (game.aiming) return inspect(null); }   // (phones: the card's Fire / Nuke)
    updateInspect();
  });
}
function setTool(t) {
  if (t && !isUnlocked(t)) return toast(lockedWhy(CFG.buildings[t]));
  game.tool = t;
  game.bridgeStart = null;
  if (t) game.aiming = false;
  tch.pending = null;
  document.querySelectorAll('.bbtn').forEach(el => el.classList.toggle('sel', el.dataset.type === t));
  canvas.classList.toggle('building', !!t);
}
// the bottom bar only shows what you've unlocked
function refreshBuildBar() { renderBuildBar(); }

// ---------- the build menu (E): tabs of buildings, with what's still locked and what's NEW ----------
let menuOpen = false, menuTab = 'settle';
function toggleBuildMenu(force) {
  const was = menuOpen;
  menuOpen = force === undefined ? !menuOpen : force;
  if (menuOpen && !was) {
    if (techOpen) toggleTechTree(false);
    if (bookOpen) toggleTipBook(false);
    const fresh = BUILD_TABS.find(t => newCount(tabTypes(t)));   // open on the tab with something new in it
    if (fresh) menuTab = fresh.id;
  }
  if (!menuOpen && was) markTabSeen();
  $('buildmenu').classList.toggle('show', menuOpen);
  if (menuOpen) renderBuildMenu();
}
// what's new on the tab you're leaving (or closing) has been seen
function markTabSeen() {
  const tab = BUILD_TABS.find(t => t.id === menuTab);
  if (!tab) return;
  for (const t of tabTypes(tab)) if (isUnlocked(t)) game.seenTech.add(t);
  renderNewBadges();
}
// the count of NEW buildings on the Build buttons
function renderNewBadges() {
  const n = newCount(Object.keys(CFG.buildings));
  for (const el of document.querySelectorAll('.newn')) el.textContent = !n ? '' : el.closest('#tbar, #mt-all') ? String(n) : `${n} new`;   // the phone's buttons are tight
}
const bmSub = C => `Your empire: ${fmtNum(game.population)} people (peak ${fmtNum(game.peakPop)}) · building in ${C ? C.short : '-'}`;
const bmToGo = b => b.moon ? '🔒 Land on the Moon to unlock' : `🔒 at ${fmtNum(b.unlock)} people · ${fmtNum(Math.max(1, Math.ceil((b.unlock || 0) - game.peakPop)))} to go`;
// the open menu's live numbers, changed in place (no rebuild, so hover and clicks aren't disturbed)
function updateBuildMenu() {
  const C = activeCountry(), sub = $('bm-sub'), t = bmSub(C);
  if (sub.textContent !== t) sub.textContent = t;
  for (const el of document.querySelectorAll('#bm-grid .bm-card')) {
    const b = CFG.buildings[el.dataset.type];
    for (const c of el.querySelectorAll('.cost span[data-r]')) c.classList.toggle('no', !!C && C.res[c.dataset.r] < +c.dataset.n);
    if (el.classList.contains('locked') && !el.classList.contains('nomoon')) { const st = el.querySelector('.bm-status'), tt = bmToGo(b); if (st.textContent !== tt) st.textContent = tt; }
  }
}
function renderBuildMenu() {
  const C = activeCountry();
  $('bm-sub').textContent = bmSub(C);
  const tabs = $('bm-tabs');
  tabs.innerHTML = '';
  for (const t of BUILD_TABS) {
    const n = newCount(tabTypes(t)), el = document.createElement('button');
    el.className = 'bm-tab' + (t.id === menuTab ? ' on' : '');
    el.innerHTML = `${t.name}${n ? ` <span class="bm-tabn">${n}</span>` : ''}`;
    el.addEventListener('click', () => {
      if (t.id === menuTab) return;
      markTabSeen(); menuTab = t.id; renderBuildMenu();
      $('buildmenu').scrollTop = 0; $('bm-grid').scrollTop = 0;
    });
    tabs.appendChild(el);
  }
  const grid = $('bm-grid'), moon = pricesOnMoon();
  grid.innerHTML = '';
  grid.classList.toggle('moon', moon);
  const sub = document.createElement('div');
  sub.className = 'bm-catgrid';
  grid.appendChild(sub);
  for (const type of tabTypes(BUILD_TABS.find(t => t.id === menuTab) || BUILD_TABS[0])) {
    const b = CFG.buildings[type], open = isUnlocked(type), slot = game.hotbar.indexOf(type);
    const el = document.createElement('div');
    const off = offMoon(type, moon);
    el.className = 'bm-card' + (open ? '' : ' locked') + (off ? ' nomoon' : '') + (game.tool === type ? ' sel' : '') + (isNewTech(type) ? ' new' : '');
    el.dataset.type = type;
    const cost = Object.entries(shownCost(type)).map(([r, n]) =>
      `<span data-r="${r}" data-n="${n}" class="${C && C.res[r] < n ? 'no' : ''}">${SVG[RES_ICON[r]]}${n}</span>`).join('');
    el.innerHTML = `<div class="tile">${cardIcon(type, moon)}</div>
      <div class="bm-body"><div class="bm-name">${b.name}${isNewTech(type) ? ' <span class="tag-new">NEW</span>' : ''}${slot >= 0 ? ` <span class="bm-key" title="on your bar">${SLOT_KEYS[slot]}</span>` : ''}</div>
      <div class="bm-desc">${TOUCH ? (b.desc || '').replace('Press F, then click', 'Tap Fire, then tap') : b.desc || ''}</div>
      <div class="bm-foot"><div class="cost">${cost}</div>
      <div class="bm-status">${off ? `Not on the Moon · ${off}` : open ? (type === 'settlement' ? `houses ${CFG.settlement.levels[0].housing} · ${b.people} settlers` : b.gen ? `+${b.gen} MW` : b.workers ? `${b.workers} workers` : 'Unlocked') : bmToGo(b)}</div></div></div>`;
    if (open) el.addEventListener('click', e => { if (touchPick(e)) toBar(type); else setTool(type); toggleBuildMenu(false); });
    sub.appendChild(el);
  }
}

// ---------- the tech tree (T): every building, by the population that unlocks it ----------
// Nothing to click to research: each tier opens by itself when your empire's peak population reaches it,
// and stays open if the population falls back. Tap a building for what it does.
let techOpen = false, techSel = null;
function toggleTechTree(force) {
  techOpen = force === undefined ? !techOpen : force;
  if (techOpen && menuOpen) toggleBuildMenu(false);
  if (techOpen && bookOpen) toggleTipBook(false);
  $('techtree').classList.toggle('show', techOpen);
  for (const el of document.querySelectorAll('#tbar [data-act="tech"], #techbtn')) el.classList.toggle('on', techOpen);
  if (techOpen) { renderTechTree(); scrollTechToNext(); }
}
function scrollTechToNext() {
  const next = $('tt-list').querySelector('.tt-row.next'), box = $('techtree');
  if (next) box.scrollTop = Math.max(0, next.offsetTop - box.clientHeight / 2);
}
function renderTechTree() {
  const peak = game.peakPop, B = CFG.buildings;
  const tiers = [...new Set(Object.values(B).map(b => b.unlock || 0))].sort((a, b) => a - b);
  const total = Object.keys(B).length, have = Object.keys(B).filter(isUnlocked).length;
  $('tt-sub').textContent = `Peak population ${fmtNum(peak)} · ${have} of ${total} buildings unlocked`;
  const list = $('tt-list');
  list.innerHTML = '';
  tiers.forEach((u, j) => {
    const reached = peak >= u, prev = j ? tiers[j - 1] : 0, nextU = tiers[j + 1];
    const isNext = !reached && peak >= prev;
    // the rail down to the next tier fills as the population climbs toward it
    const fill = nextU === undefined ? 0 : peak >= nextU ? 100 : reached ? clamp((peak - u) / (nextU - u), 0, 1) * 100 : 0;
    const types = Object.keys(B).filter(t => (B[t].unlock || 0) === u);
    const row = document.createElement('div');
    row.className = 'tt-row' + (reached ? ' done' : isNext ? ' next' : '');
    row.innerHTML = `<div class="tt-rail"><div class="tt-dot"></div>${nextU === undefined ? '' : `<div class="tt-line"><i style="height:${fill}%"></i></div>`}</div>
      <div class="tt-main"><div class="tt-pop">${u ? `${fmtNum(u)} people` : 'Start'}
        <span class="tt-state">${reached ? '✓ Unlocked' : isNext ? `${fmtNum(Math.ceil(u - peak))} more people` : '🔒 Locked'}</span></div>
        ${isNext ? `<div class="tt-bar"><i style="width:${clamp((peak - prev) / (u - prev), 0, 1) * 100}%"></i></div>` : ''}
        <div class="tt-items"></div></div>`;
    const items = row.querySelector('.tt-items');
    for (const t of types) {
      const el = document.createElement('button');
      el.className = 'tt-item' + (isUnlocked(t) ? '' : ' locked') + (techSel === t ? ' on' : '');
      el.innerHTML = `<span class="tile">${SVG[t]}</span>${B[t].name}${isNewTech(t) ? ' <span class="tag-new">NEW</span>' : ''}`;
      el.addEventListener('click', () => { techSel = techSel === t ? null : t; renderTechTree(); });
      items.appendChild(el);
    }
    if (types.includes(techSel)) {
      const b = B[techSel], d = document.createElement('div');
      d.className = 'tt-detail';
      const cost = Object.entries(shownCost(techSel)).map(([r, n]) => `<span>${SVG[RES_ICON[r]]}${n}</span>`).join('');
      d.innerHTML = `<div class="tt-dhead"><b>${b.name}</b><span class="tt-tab">${tabOf(techSel).name} tab</span></div>
        <div>${TOUCH ? (b.desc || '').replace('Press F, then click', 'Tap Fire, then tap') : b.desc || ''}</div>
        <div class="tt-dfoot"><div class="cost">${cost}</div>${isUnlocked(techSel) ? '<button class="tt-go">Build it</button>' : ''}</div>`;
      const go = d.querySelector('.tt-go');
      if (go) go.addEventListener('click', () => { const t = techSel; toggleTechTree(false); setTool(t); });
      row.querySelector('.tt-main').appendChild(d);
    }
    list.appendChild(row);
  });
}


let toastTimer = 0;
// Messages. A plain toast is a hint: one slot, the next hint replaces it. An alert (war, raids, a fallen
// country) or a good-news event stacks under it, stays for a while, goes into the event log, and when it
// says where it happened, a click on it (or Backspace) flies the camera there.
//   toast('Not enough wood')                                   a hint
//   toast('X sends 40 soldiers!', { alert: true, at: [x, y] })  an alert with a place
//   toast('You conquered X!', { good: true, at: [x, y] })       good news
const eventLog = [];                               // newest last: { msg, kind, at, time }
let logUnseen = 0, logOpen = false;
const lastAlert = { msg: '', t: 0 };
function toast(msg, opt) {
  if (PID !== ME && PID !== SYS) return;           // another player's action: its feedback belongs on their screen
  const box = $('toast');
  if (!opt || !(opt.alert || opt.good)) {
    let el = box.querySelector('.tmsg.hint');
    if (!el) { el = document.createElement('div'); el.className = 'tmsg hint'; box.prepend(el); }
    el.textContent = msg;
    void el.offsetWidth; el.classList.add('show');   // (not on the next frame: in a paused tab that would come after the timer hid it)
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
    return;
  }
  const kind = opt.alert ? 'alert' : 'good', at = opt.at || null;
  const now = performance.now();                   // the same alert again within 8 s: once is enough
  if (lastAlert.msg === msg && now - lastAlert.t < 8000) return;
  lastAlert.msg = msg; lastAlert.t = now;
  eventLog.push({ msg, kind, at, time: game.time });
  if (eventLog.length > 60) eventLog.shift();
  if (!logOpen) logUnseen++;
  renderLog();
  const el = document.createElement('div');
  el.className = `tmsg ${kind}`;
  const tx = document.createElement('span');
  tx.className = 'tx'; tx.textContent = msg;
  el.appendChild(tx);
  if (at) {
    const go = document.createElement('span');
    go.className = 'tgo'; go.textContent = TOUCH ? 'Go ›' : 'Go › ⌫';
    el.appendChild(go);
    el.addEventListener('click', () => { flyToSpot(at); el.classList.remove('show'); });
  }
  box.appendChild(el);
  void el.offsetWidth; el.classList.add('show');
  if (opt.sticky) el.classList.add('sticky');
  const alerts = box.querySelectorAll('.tmsg.alert:not(.sticky), .tmsg.good');
  for (let j = 0; j < alerts.length - 3; j++) alerts[j].remove();   // at most 3 stacked
  if (!opt.sticky) setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 400); }, kind === 'alert' ? 9000 : 6000);
}
// ---------- tips: a box above the people meter ----------
// The first-game tips walk a new player through the opening, one step at a time: each waits until the one before it
// is done, then moves on once you've done what it says (or closed it). Each shows once per browser, so a new map
// or a friend's world doesn't repeat it. A few come up by themselves when their moment arrives (store full, the
// sea, a full city). A building's tip shows while you're placing that building, until you close it with ×.
// "Don't show tips again" turns them all off. Screen-only state: nothing here ever touches the game itself.
const TIP_KEY = 'mc-tips';
const tipStore = (() => { try { return JSON.parse(localStorage.getItem(TIP_KEY)) || {}; } catch (e) { return {}; } })();
const tipSeen = new Set(tipStore.seen || []);      // building tips closed
const tipDone = new Set(tipStore.early || []);     // first-game tips done
// someone who got through the old starting tips already knows the basics
if (!tipStore.early && tipStore.prog && tipStore.prog.step >= 4) for (const id of ['land', 'grow', 'regrow', 'goods', 'wood', 'stone', 'house', 'grew']) tipDone.add(id);
const newPlayer = !tipDone.has('land') && !tipStore.off;
function saveTips() {
  tipStore.seen = [...tipSeen]; tipStore.early = [...tipDone]; delete tipStore.prog;
  try { localStorage.setItem(TIP_KEY, JSON.stringify(tipStore)); } catch (e) { /* storage blocked: tips just come back */ }
}
const tips = { cur: null, began: 0, pushed: false, pushes: 0, had: 0, levels: null, flash: null, shown: '', on: '', full: null, dragged: false, ev: {}, spot: {} };
const myOfType = type => game.buildings.filter(b => b.type === type && owner[b.i] === ME + 1);
const myCityLevels = () => { const m = {}; for (const b of myOfType('settlement')) m[b.i] = cityLevel(b); return m; };
const tipSec = () => (performance.now() - tips.began) / 1000;
// is there a spot in your land where this collector could go right now? (checked at most once a second)
function tipSpot(type) {
  const now = performance.now(), c = tips.spot[type];
  if (c && now - c.t < 1000) return c.v;
  const on = CFG.buildings[type].on;
  let v = false;
  for (const d of deposits) {
    if (!on.includes(d.type)) continue;
    for (const t of d.tiles) if (owner[t] === ME + 1 && !canBuild(t, type)) { v = true; break; }
    if (v) break;
  }
  tips.spot[type] = { t: now, v };
  return v;
}
// does your land reach the sea anywhere? (checked at most every 2 seconds)
function tipCoast() {
  const now = performance.now(), c = tips.spot.coast;
  if (c && now - c.t < 2000) return c.v;
  let v = false;
  for (let i = 0; i < DISK_H * W && !v; i++) if (owner[i] === ME + 1 && isCoastal(i)) v = true;
  tips.spot.coast = { t: now, v };
  return v;
}
const tipFull = () => { const C = activeCountry(); return C && C.people >= C.cap - 0.5; };
const tipPhone = () => innerWidth <= 760;
const tipFits = s => !s.phone || TOUCH;            // phone-only tips (how to drag a building out) don't apply with a mouse
// the opening, in order. info: just read it (closes by itself after a while, no "done!")
const EARLY = [
  { id: 'land', icon: 'settlement', info: true, title: 'This is your land',
    text: () => `The blue area is yours. Your town houses your people.`,
    done: () => tipSec() > 10 || tips.pushed },
  { id: 'grow', icon: 'settlement', title: 'Grow your land',
    text: () => `${say('Click', 'Tap')} just outside the blue border. Some of your people walk out and take the land.`,
    done: () => tips.pushed },
  { id: 'regrow', icon: 'settlement', info: true, title: 'People grow back',
    text: () => `Pushing uses people. They grow back at home: watch the People bar fill, then push again. (Stop advance calls back the ones still walking.)`,
    done: () => tips.pushes >= 3 },
  { id: 'goods', icon: 'camp', info: true, title: 'Your wood and stone',
    text: () => tipPhone() ? `Your first cabin and camp already bring them in. See them at the top: “/ 400” is the most you can hold. Tap the bar for more.`
      : `Your first cabin and camp already bring them in. See them at the top: how much you have, how fast it comes in, and “/ 400”, the most you can hold.`,
    done: () => tipSec() > 20 || $('topbar').classList.contains('open') },
  { id: 'drag', icon: 'cabin', info: true, phone: true, title: 'How to build',
    text: () => `Press a building in the bar at the bottom, drag it up onto your land, and let go. To cancel, drag it back onto the bar.`,
    done: () => tips.dragged || tipSec() > 25 },
  { id: 'wood', icon: 'cabin', book: { title: 'Get wood', text: () => `${say(`Click the Logger's cabin at the bottom, then click`, `Drag the Logger's cabin from the bar onto`)} a forest inside your land. No forest in your land yet? Push toward the dark green trees first.` }, hl: () => tipSpot('cabin') && 'cabin', title: () => tipSpot('cabin') ? 'More wood' : 'Grow toward the trees',
    text: () => tipSpot('cabin') ? say(`There's a forest in your land. Click the Logger's cabin at the bottom, then click the trees.`,
        `There's a forest in your land. Drag the Logger's cabin (lit up below) onto the trees and let go.`)
      : `You can only build on your own land. Push toward a forest (the dark green trees), then build a Logger's cabin there.`,
    start: () => { tips.had = myOfType('cabin').length; }, done: () => myOfType('cabin').length > tips.had },
  { id: 'stone', icon: 'camp', book: { title: 'Get stone', text: () => `${say(`Click the Miner's camp at the bottom, then click`, `Drag the Miner's camp from the bar onto`)} grey rocks inside your land. No rocks yet? Push toward them first.` }, hl: () => tipSpot('camp') && 'camp', title: () => tipSpot('camp') ? 'More stone' : 'Grow toward the rocks',
    text: () => tipSpot('camp') ? say(`There are rocks in your land. Click the Miner's camp at the bottom, then click the grey rocks.`,
        `There are rocks in your land. Drag the Miner's camp (lit up below) onto the grey rocks and let go.`)
      : `Push toward some grey rocks, then build a Miner's camp on them.`,
    start: () => { tips.had = myOfType('camp').length; }, done: () => myOfType('camp').length > tips.had },
  { id: 'house', icon: 'settlement', hl: () => 'settlement', title: 'Your people are full', when: tipFull,
    text: () => `They've stopped growing. ${say('Build', 'Drag')} a new Settlement ${say('', 'onto your land ')}at least ${CFG.settlement.spacing} tiles from your town to house more. Push out there first.`,
    start: () => { tips.had = myOfType('settlement').length; }, done: () => myOfType('settlement').length > tips.had },
  { id: 'grew', icon: 'settlement', info: true, title: 'Your country grew',
    text: () => `More people, more storage, and a road joins your cities.`,
    done: () => tipSec() > 15 },
];
// these come up by themselves when their moment arrives (after: which opening tip must be done first)
const EVENT_TIPS = [
  { id: 'store', icon: 'camp', info: true, title: 'Your store is full', after: 'grow',
    book: { text: () => `When wood or stone reaches its limit (the “/ 400” at the top), the rest is wasted. Spend it, or build a new Settlement: each one stores more.` },
    when: () => { const C = activeCountry(), full = C && ['wood', 'stone'].some(r => C.res[r] >= storeOf(C, r) - 0.5);
      if (!full) { tips.full = null; return false; } if (tips.full == null) tips.full = game.time; return game.time - tips.full > 10; },
    text: () => { const C = activeCountry(), r = C && C.res.wood >= storeOf(C, 'wood') - 0.5 ? 'wood' : 'stone';
      return `You can't hold more ${r}, so the rest is wasted. “/ ${C ? fmtNum(storeOf(C, r)) : ''}” is the most you can hold. Spend it, or build a new Settlement: each one stores more.`; },
    done: e => game.time - e.at > 15 },
  { id: 'sea', icon: 'port', hl: () => 'port', title: 'The sea', after: 'stone', when: tipCoast,
    text: () => `You can't push over water. ${say('Build', 'Drag')} a Port onto your coast, then ${say('click', 'tap')} it and press Launch to send a boat.`,
    start: () => { tips.ev.ports = myOfType('port').length; }, done: () => myOfType('port').length > tips.ev.ports },
  { id: 'upgrade', icon: 'settlement', title: 'Upgrade a full city', after: 'grew',
    when: () => myOfType('settlement').some(b => (b.pop || 0) >= settlementCap(b) - 0.5),
    text: () => `A city is full. ${say('Click', 'Tap')} it and press Upgrade to fit more people.`,
    start: () => { tips.levels = myCityLevels(); },
    done: () => { const now = myCityLevels(); return Object.keys(now).some(i => tips.levels[i] && now[i] > tips.levels[i]); } },
];
// one tip per thing you can place: what it's for and how to put it down
const BUILD_TIPS = {
  settlement: () => `Houses more people. Must be 10 tiles from your other cities.`,
  cabin: () => `Put it in a forest. Cuts wood within 4 tiles.`,
  camp: () => `Put it on rocks. Mines stone, iron or uranium within 4 tiles.`,
  extractor: () => `Put it on the Moon's glittering helium-3 dust. Needs 2,400 MW: a whole nuclear plant.`,
  station: () => `Launch a truck from it. Where the truck settles, rail runs back here.`,
  port: () => `Goes on the coast. Launch a boat from it. Where it lands, ships run back here.`,
  bridge: () => `${say('Click', 'Tap')} your coast, then the land across the water.`,
  burner: () => `Burns wood for power. Bigger cities need power to fill up.`,
  rig: () => `Put it on stone, iron or uranium, or ${say('click', 'tap')} a camp to upgrade it: 3x output, runs on power.`,
  solar: () => `Free power, forever.`,
  nuclear: () => `Huge power from uranium. Goes on the coast, or anywhere on the Moon.`,
  fusion: () => `Vast power from the Moon's helium-3. Goes anywhere.`,
  mortar: () => `Shells enemies at war with you, by itself.`,
  turret: () => `Guns down enemy soldiers pushing into your land, ${CFG.turret.levels[0].kills} a second. Upgrade it on its card.`,
  airdef: () => `Shoots down shells and missiles near it.`,
  silo: () => `${say('Press F, then click', 'Tap Fire, then tap')} a target to fire a missile.`,
  nuke: () => `${say('Press K, then click', 'Tap Nuke, then tap')} a target. Wipes out everything nearby, yours too.`,
  drill: () => `Goes on polar ice or Moon ice. Makes rocket fuel for a launch pad.`,
  pad: () => `Builds rockets. Ice drills fuel them.`,
  dock: () => `The late-game goal: builds fusion warships. Only on the Moon, once you have a fusion plant, on a clear patch of your land ${2 * DOCK_SPAN.w + 1} tiles across and ${2 * DOCK_SPAN.h + 1} deep.`,
};
const tipTitle = s => typeof s.title === 'function' ? s.title() : s.title;
function tipFinish(s, key) {
  if (!s.info && tips.on === key) tips.flash = { title: tips.onTitle, until: performance.now() + 1400 };   // (the title you saw, even if it would read differently now)
  tipDone.add(s.id); saveTips();
}
// which tip to show right now, or null
function currentTip() {
  if (tipStore.off || game.over || !game.started || !activeCountry()) return null;
  let s;                                           // the opening: move on past every step that's done
  while ((s = EARLY.find(x => !tipDone.has(x.id) && tipFits(x)))) {
    if (tips.cur !== s.id) { tips.cur = s.id; tips.began = performance.now(); if (s.start) s.start(); }
    if (!s.done()) break;
    tipFinish(s, 'e' + s.id);
  }
  let ev = null;                                   // the ones that come up by themselves
  for (const e of EVENT_TIPS) {
    if (tipDone.has(e.id) || !tipDone.has(e.after)) continue;
    if (!tips.ev[e.id]) { if (!e.when()) continue; tips.ev[e.id] = { at: game.time }; if (e.start) e.start(); }
    if (e.done(tips.ev[e.id])) { tipFinish(e, 'v' + e.id); continue; }
    if (!ev) ev = e;
  }
  if (tips.flash && performance.now() < tips.flash.until) return { key: 'f' + tips.flash.title, done: true, title: tips.flash.title, icon: null };
  tips.flash = null;
  const t = game.tool, fits = x => !t || t === x.icon;
  if (ev && ev.id === 'store' && fits(ev)) return { key: 'vstore', title: tipTitle(ev), icon: ev.icon, text: ev.text() };
  if (s && (!s.when || s.when()) && fits(s)) return { key: 'e' + s.id, start: true, info: s.info, n: EARLY.filter(tipFits).indexOf(s) + 1, title: tipTitle(s), icon: s.icon, text: s.text(), hl: s.hl && s.hl() };
  if (ev && fits(ev)) return { key: 'v' + ev.id, title: tipTitle(ev), icon: ev.icon, text: ev.text(), hl: ev.hl && ev.hl() };
  if (t && BUILD_TIPS[t] && !tipSeen.has(t)) return { key: 'b' + t, type: t, title: CFG.buildings[t].name, icon: t, text: BUILD_TIPS[t]() };
  return null;
}
function updateTips() {
  const tip = currentTip(), box = $('tip');
  for (const el of $('build').children) el.classList.toggle('tipme', !!(tip && tip.hl && el.dataset.type === tip.hl && !game.tool));
  const key = tip ? tip.key + '|' + tip.title + '|' + tip.text : '';   // (a tip's words can change: "grow toward the trees" becomes "more wood")
  if (key === tips.shown) return;
  tips.shown = key; tips.on = tip ? tip.key : ''; tips.onTitle = tip ? tip.title : '';
  box.hidden = !tip;
  if (!tip) return;
  box.classList.toggle('done', !!tip.done);
  box.classList.remove('pop'); void box.offsetWidth; box.classList.add('pop');
  box.innerHTML = tip.done
    ? `<div class="tip-ok">✓</div><div class="tip-main"><div class="tip-t">${tip.title}: done!</div></div>`
    : `<div class="tip-ic">${SVG[tip.icon] || ''}</div>
      <div class="tip-main">
        <div class="tip-t"><span class="tip-n">${tip.start ? `Tip ${tip.n} of ${EARLY.filter(tipFits).length}` : tip.type ? 'How to build' : 'Tip'}</span>${tip.title}</div>
        <div class="tip-d">${tip.text}</div>
        <div class="tip-btns">${tipButton(tip)}</div>
      </div>
      <button class="tip-x" title="Hide tips (bring them back under ${say('Build menu', 'Menu')} → Tips)">×</button>`;
  box.dataset.key = tip.key;
}
// the tip's own button: read it and move on ("Next tip"), or skip a step you'd rather not do now. (× hides tips altogether)
function tipButton(tip) {
  const last = tip.start && tip.n >= EARLY.filter(tipFits).length;
  return tip.start && !tip.info ? `<button class="tip-next quiet">Skip</button>`
    : `<button class="tip-next">${tip.start && !last ? 'Next tip' : 'Got it'}</button>`;
}
function closeTip(all) {
  const key = $('tip').dataset.key || '';
  if (all) {
    tipStore.off = true; saveTips();
    toast(`Tips hidden. Bring them back any time: ${say('Build menu', 'Menu')} → Tips.`, { good: true });
  } else if (key[0] === 'e' || key[0] === 'v') { tipDone.add(key.slice(1)); saveTips(); }
  else if (key[0] === 'b') { tipSeen.add(key.slice(1)); saveTips(); }
  tips.shown = null; updateTips(); renderTipsButton();
}
function renderTipsButton() { if (bookOpen) renderTipBook(); }
// tips on or off: back on carries on from where you were
function toggleTips() {
  tipStore.off = !tipStore.off;
  saveTips(); tips.shown = null; updateTips(); renderTipsButton();
}
// every tip again, from the first one
function restartTips() {
  tipStore.off = false; tipSeen.clear(); tipDone.clear(); tips.cur = null; tips.ev = {}; tips.pushed = false; tips.pushes = 0;
  saveTips(); tips.shown = null; updateTips(); renderTipsButton();
  toast('Tips start again from the first one');
}
// ---------- the tips book: every tip by topic (done, showing now, or still to come), every building you can build, and the on/off switch ----------
let bookOpen = false;
const BOOK = [['First minutes', ['land', 'grow', 'regrow', 'goods', 'drag', 'wood', 'stone']], ['People and storage', ['house', 'grew', 'store', 'upgrade']], ['The sea', ['sea']]];
function toggleTipBook(force) {
  bookOpen = force === undefined ? !bookOpen : force;
  if (bookOpen) { if (menuOpen) toggleBuildMenu(false); if (techOpen) toggleTechTree(false); $('mt-morepanel')?.classList.remove('show'); renderTipBook(); $('tipbook').scrollTop = 0; }
  $('tipbook').classList.toggle('show', bookOpen);
}
function renderTipBook() {
  const all = [...EARLY, ...EVENT_TIPS].filter(tipFits), done = all.filter(s => tipDone.has(s.id)).length;
  $('tb-sub').textContent = `${done} of ${all.length} tips done`;
  const sw = $('tb-onoff');
  sw.textContent = tipStore.off ? 'Tips are off: turn on' : 'Tips are on: turn off';
  sw.classList.toggle('on', !tipStore.off);
  const row = (state, label, title, text) => `<div class="tb-tip ${state}"><div class="tb-t">${title}${label ? `<span>${label}</span>` : ''}</div><div class="tb-d">${text}</div></div>`;
  let html = '';
  for (const [name, ids] of BOOK) {
    const list = ids.map(id => all.find(s => s.id === id)).filter(Boolean);
    if (!list.length) continue;
    html += `<div class="tb-sec">${name}</div>`;
    for (const s of list) {
      const now = !tipDone.has(s.id) && (tips.on === 'e' + s.id || tips.on === 'v' + s.id);
      const state = tipDone.has(s.id) ? 'done' : now ? 'now' : 'later';
      html += row(state, { done: '✓ done', now: 'now', later: 'later' }[state], (s.book && s.book.title) || tipTitle(s), ((s.book && s.book.text) || s.text)());
    }
  }
  const types = Object.keys(BUILD_TIPS).filter(t => CFG.buildings[t] && isUnlocked(t));
  html += `<div class="tb-sec">How to build</div>` + types.map(t => row('', '', CFG.buildings[t].name, BUILD_TIPS[t]())).join('');
  html += `<div class="tt-note" style="margin:10px 0 8px">More buildings join this list as they unlock: see the Tech tree.</div>`;
  $('tb-list').innerHTML = html;
}
// fly the camera to a spot on the disk, close enough to see what's happening there
function flyToSpot([x, y]) {
  game.driving = null; stopFollow(); camRide = null;
  if (mapStage) { savedView = null; mapStage = 0; }
  flyCam(x, y, Math.max(cam.zoom, CFG.cityZoom * 1.6));
}
function goToLastAlert() {
  for (let j = eventLog.length - 1; j >= 0; j--) if (eventLog[j].at && eventLog[j].kind === 'alert') return flyToSpot(eventLog[j].at);
  for (let j = eventLog.length - 1; j >= 0; j--) if (eventLog[j].at) return flyToSpot(eventLog[j].at);
  toast('Nothing has happened yet that you could fly to.');
}
// the event log: a button in the top bar with a count of new alerts, and a list that opens under it
function renderLog() {
  const list = $('loglist');
  if (!list) return;
  const hot = logUnseen > 0 && eventLog.slice(-logUnseen).some(e => e.kind === 'alert');
  for (const btn of [$('logbtn'), document.querySelector('#tbar [data-act="log"]')]) {
    if (!btn) continue;
    btn.querySelector('.logn').textContent = logUnseen ? String(logUnseen) : '';
    btn.classList.toggle('hot', hot);
  }
  if (!logOpen) return;
  list.innerHTML = TOUCH ? '<div class="lhead"><b>Alerts</b><button class="lx" aria-label="Close">&times;</button></div>' : '';
  if (TOUCH) list.querySelector('.lx').onclick = () => toggleLog(false);
  if (!eventLog.length) { list.insertAdjacentHTML('beforeend', '<div class="lempty">Nothing yet. Wars, raids, conquests and lost countries show up here.</div>'); return; }
  for (let j = eventLog.length - 1; j >= 0; j--) {
    const e = eventLog[j], row = document.createElement('div');
    row.className = `lrow ${e.kind}${e.at ? ' go' : ''}`;
    row.innerHTML = `<span class="lt">${fmtTime(e.time)}</span><span class="lm"></span>${e.at ? '<span class="tgo">Go ›</span>' : ''}`;
    row.querySelector('.lm').textContent = e.msg;
    if (e.at) row.addEventListener('click', () => flyToSpot(e.at));
    list.appendChild(row);
  }
}
function toggleLog(on = !logOpen) {
  logOpen = on; logUnseen = 0;
  $('loglist').classList.toggle('show', on);
  renderLog();
}
// a bug shouldn't freeze the game without a word: say so once, keep running, and log the details
let errShown = false;
function reportError(err) {
  console.error(err);
  if (errShown) return;
  errShown = true;
  const el = document.createElement('div');
  el.id = 'errbar';
  el.textContent = `Something went wrong (${(err && err.message) || err}). The game keeps running; reload the page if it misbehaves. Click to hide.`;
  el.addEventListener('click', () => el.remove());
  document.body.appendChild(el);
}

// The resource numbers roll toward their new value instead of jumping, and the whole cell gives a little
// bump when a lump arrives (a shipment, a harvest) or flashes red when you spend.
const hudShown = {};
function shownRes(C, r) {
  const v = C.res[r] || 0, prev = hudShown['p' + r];
  if (hudShown['c' + r] !== C.id) { hudShown['c' + r] = C.id; hudShown[r] = v; hudShown['p' + r] = v; return v; }   // another country: no roll
  const d = v - prev, steady = Math.abs(C.rates[r] || 0) * 0.1;
  const cell = $('val-' + r) && $('val-' + r).closest('.res');
  if (cell && cell.animate) {
    if (d > Math.max(6, steady * 3 + 4)) cell.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.07)', filter: 'brightness(1.5)' }, { transform: 'scale(1)' }], { duration: 380, easing: 'ease-out' });
    else if (d < -Math.max(3, steady * 3 + 2)) $('val-' + r).animate([{ color: '#ff7a6b' }, { color: '#eef2f8' }], { duration: 600, easing: 'ease-out' });
  }
  hudShown['p' + r] = v;
  let sh = hudShown[r] + (v - hudShown[r]) * 0.45;
  if (Math.abs(v - sh) < 1) sh = v;
  hudShown[r] = sh;
  return sh;
}
// (computers only, screen only) a soft line under each resource with goods on a train, ship or shuttle heading to C:
// "🚂 +60 on the way", and on hover how much, from where, by what and about how soon. One pass over the links.
const WAY_RES = ['wood', 'stone', 'iron', 'uranium', 'helium'];
const WAY_ICON = { rail: '🚂', sea: '🚢', rocket: '🚀' }, WAY_BY = { rail: 'train', sea: 'ship', rocket: 'supply shuttle' };
const wayShown = {};                              // resource -> what the line and its tooltip last said
const wayEta = e => e < 10 ? `${Math.max(1, Math.ceil(e))} s` : (e = Math.round(e / 5) * 5) < 60 ? `${e} s` : secs(e);   // rounded to 5 s so it doesn't flicker
function showOnWay(C) {
  const by = {};
  for (const L of game.links) {
    if (!L.cargo || liveCountry(L.to) !== C) continue;
    const from = liveCountry(L.cargo.from ?? -1), eta = Math.abs((L.dir > 0 ? L.path.length - 1 : 0) - L.t) / linkSpeed(L);
    for (const r of WAY_RES) if (L.cargo[r] >= 1) (by[r] || (by[r] = [])).push({ n: L.cargo[r], from, kind: L.kind, eta });
  }
  for (const r of WAY_RES) {
    const el = $('way-' + r);
    if (!el) continue;
    const list = by[r];
    let text = '', tip = '';
    if (list) {
      list.sort((a, b) => a.eta - b.eta);
      const n = list.reduce((a, s) => a + s.n, 0), kinds = new Set(list.map(s => s.kind));
      text = `${kinds.size === 1 ? WAY_ICON[list[0].kind] : '📦'} +${fmtNum(n)} on the way`;
      tip = list.map(s => `${fmtNum(s.n)} ${r} from ${s.from ? s.from.short : 'another country'} by ${WAY_BY[s.kind] || 'ship'}, about ${wayEta(s.eta)}`).join('\n');
    }
    const key = text + '|' + tip;
    if (wayShown[r] === key) continue;
    wayShown[r] = key;
    el.textContent = text; el.title = tip;
    el.classList.toggle('on', !!text);
  }
}
let shownMoon = false;
function updateHud() {
  const C = activeCountry();
  if (!C) return;                                  // game over: nothing left to show
  const moonPrices = pricesOnMoon();               // Earth or Moon prices: redraw the bar (and menu) when that flips
  if (moonPrices !== shownMoon) { shownMoon = moonPrices; renderBuildBar(); if (menuOpen) renderBuildMenu(); }
  if (menuOpen) updateBuildMenu();
  updateTips();
  const mine = myCountries(), alive = mine.length;
  $('val-country').textContent = C.full;
  $('country-count').textContent = alive > 1 ? `${mine.indexOf(C) + 1} of ${alive}` : '';
  const inc = incomingTo(C);
  const fromTxt = [...inc.bySrc].map(([s, n]) => `${s.short} (${fmtNum(n)})`).join(', ');
  if (!TOUCH) showOnWay(C);
  for (const r of ['wood', 'stone', 'iron']) {
    $('val-' + r).innerHTML = fmtNum(shownRes(C, r)) + (inc[r] >= 1 && TOUCH ? `<span class="incoming" title="On its way by ship or train${fromTxt ? ' from ' + fromTxt : ''}">+${fmtNum(inc[r])}</span>`
      : askOf(C, r) >= 1 ? `<span class="incoming" style="color:var(--bad)" title="${C.short} asked your empire for ${Math.ceil(askOf(C, r))} ${r}: ships and trains bring it as soon as a country can spare it">asked</span>` : '');
    {                                               // every store has a ceiling: show it, and how full it is
      $('val-' + r).style.whiteSpace = 'nowrap';
      const cap = C.store ? C.store[r] : CFG.storage[r].base, f = clamp(C.res[r] / cap, 0, 1);
      $('val-' + r).innerHTML += `<span style="font-size:12px;font-weight:600;opacity:0.65"> / ${cap >= 10000 ? (cap / 1000).toFixed(1) + 'k' : fmtNum(cap)}</span>
        <div title="Storage: grows with the people your settlements can house" style="height:4px;width:100%;min-width:70px;background:rgba(255,255,255,0.14);border-radius:2px;margin-top:3px">
        <div style="height:100%;width:${(f * 100).toFixed(0)}%;background:${f >= 0.999 ? '#f2c14e' : { wood: '#56963f', stone: '#9aa1a8', iron: '#bd7b56' }[r]};border-radius:2px"></div></div>`;
    }
    const rate = C.rates[r];
    const el = $('rate-' + r);
    el.textContent = `${rate < 0 ? '' : '+'}${rate.toFixed(1)}/s`;
    el.classList.toggle('zero', rate === 0);
    el.classList.toggle('neg', rate < 0);
  }
  {                                                 // helium-3 shows up once this country has some or mines it
    const u = C.res.helium || 0, rate = (C.rates || {}).helium || 0, show = u >= 0.01 || (C.prod && C.prod.helium > 0) || C.pw.rigDep.helium > 0 || C.pw.fusions > 0;
    $('res-helium').style.display = show ? '' : 'none';
    if (show) {
      const cap = storeOf(C, 'helium'), f = cap ? clamp(u / cap, 0, 1) : 0;
      $('val-helium').style.whiteSpace = 'nowrap';
      $('val-helium').innerHTML = `${u < 10 ? u.toFixed(2) : fmtNum(u)}<span style="font-size:12px;font-weight:600;opacity:0.65"> / ${fmtNum(cap)}</span>
        <div title="Helium-3: from the Moon's glittering deposits" style="height:4px;width:100%;min-width:70px;background:rgba(255,255,255,0.14);border-radius:2px;margin-top:3px">
        <div style="height:100%;width:${(f * 100).toFixed(0)}%;background:${f >= 0.999 ? '#f2c14e' : '#dfe6f5'};border-radius:2px"></div></div>`;
      const el = $('rate-helium');
      el.textContent = `${rate < 0 ? '' : '+'}${rate.toFixed(3)}/s`;
      el.classList.toggle('zero', Math.abs(rate) < 0.0005);
      el.classList.toggle('neg', rate < -0.0005);
    }
  }
  {                                                 // uranium shows up once this country has some, mines it, or runs a plant
    const u = C.res.uranium || 0, rate = (C.rates || {}).uranium || 0, show = u >= 0.05 || (C.prod && C.prod.uranium > 0) || C.pw.nukes > 0;
    $('res-uranium').style.display = show ? '' : 'none';
    if (show) {
      const cap = storeOf(C, 'uranium'), f = cap ? clamp(u / cap, 0, 1) : 0;
      $('val-uranium').style.whiteSpace = 'nowrap';
      $('val-uranium').innerHTML = `${u < 10 ? u.toFixed(1) : fmtNum(u)}<span style="font-size:12px;font-weight:600;opacity:0.65"> / ${fmtNum(cap)}</span>
        <div title="Uranium: mined from rare dark deposits, burned by nuclear plants" style="height:4px;width:100%;min-width:70px;background:rgba(255,255,255,0.14);border-radius:2px;margin-top:3px">
        <div style="height:100%;width:${(f * 100).toFixed(0)}%;background:${f >= 0.999 ? '#f2c14e' : '#9dff7a'};border-radius:2px"></div></div>`;
      const el = $('rate-uranium');
      el.textContent = `${rate < 0 ? '' : '+'}${rate.toFixed(2)}/s`;
      el.classList.toggle('zero', Math.abs(rate) < 0.005);
      el.classList.toggle('neg', rate < -0.005);
    }
  }
  flightHud();
  const M = C.mw, short = M.machines > 0 && C.sat < 0.999;
  const cityShort = C.pw.capPow > 0.5 && poweredShare(C) < 0.995;
  // Shown as "used / can make" with a fill bar, and the spare MW beside the label, so 4 / 48 reads as plenty, not a shortage.
  if (M.need || M.max || C.pw.capPow > 0.5) {
    const f = M.max ? clamp(M.need / M.max, 0, 1) : 1, bad = short || cityShort;
    const col = bad ? '#ff6b6b' : f > 0.85 ? '#f2c14e' : '#9dff7a';
    $('val-power').style.whiteSpace = 'nowrap';
    $('val-power').innerHTML = `${fmtNum(M.need)}<span style="font-size:12px;font-weight:600;opacity:0.65"> / ${fmtNum(M.max)} MW used</span>
      <div style="height:4px;width:100%;min-width:70px;background:rgba(255,255,255,0.14);border-radius:2px;margin-top:3px">
      <div style="height:100%;width:${(f * 100).toFixed(0)}%;background:${col};border-radius:2px"></div></div>`;
  } else $('val-power').textContent = '-';
  $('val-power').title = `Using ${fmtNum(M.need)} of the ${fmtNum(M.max)} MW ${C.short} can make (machines ${fmtNum(M.machines || 0)}, cities ${fmtNum(M.city || 0)})`;
  $('val-power').classList.toggle('short', short || cityShort);
  $('rate-power').textContent = short ? `${Math.round(C.sat * 100)}% POWERED` : cityShort ? `CITIES ${Math.round(poweredShare(C) * 100)}%` : M.max > M.need ? `${fmtNum(M.max - M.need)} SPARE` : M.need ? 'OK' : '';
  $('rate-power').classList.toggle('neg', short || cityShort);
  $('val-terr').textContent = (game.ownedCount / game.landTiles * 100).toFixed(1) + '%';
  $('val-time').textContent = fmtTime(game.time);
  $('save-note').textContent = game.savedAt != null && game.time - game.savedAt < 2.5 ? 'SAVED' : '';
  $('val-view').textContent = cam.follow ? (mapStage === 3 ? 'Solar system' : LOCK[cam.follow].short)
    : cam.zoom < orbitZoom() * 0.6 ? 'Solar' : cam.zoom >= CFG.detailZoom ? 'Detail' : cam.zoom >= CFG.cityZoom ? 'Region'
    : cam.zoom > fitZoom() * 0.8 ? 'Map' : 'Orbit';
  $('people-lbl').textContent = alive > 1 ? `PEOPLE · EMPIRE ${fmtNum(game.population)}` : 'PEOPLE';
  $('val-people').textContent = `${fmtNum(C.people)} / ${fmtNum(C.cap)}`;
  $('val-people').title = `${C.short}'s ${C.pw.cities} ${C.pw.cities === 1 ? 'city houses' : 'cities house'} ${fmtNum(C.capBase)} without power, plus ${fmtNum(C.powCap || 0)} of up to ${fmtNum(C.pw.capPow)} more on power (${CFG.settlement.perMW} people per spare MW). Keeps a crew of ${fmtNum(crewOf(C))}: trains and ships bring people when it's short.`;
  $('people-fill').style.width = (C.cap ? clamp(C.people / C.cap, 0, 1) * 100 : 0) + '%';
  $('people-rate').innerHTML = (inc.people >= 1 ? `<span class="incoming">+${fmtNum(inc.people)} arriving</span> ` : '') + (C.growth > 0 ? `+${C.growth.toFixed(1)} / sec` : C.growth < 0 ? `<span style="color:var(--bad)"><span class="rlbl">Overcrowded: </span>${C.growth.toFixed(1)} / sec</span>` : (C.people > C.cap + 0.5 ? 'Crew on hand' : C.people >= C.cap - 0.5 ? 'Full' : '')) + (C.fireCap > 0 ? ` <span class="rfire" style="color:var(--bad)">Under fire</span>` : '');
  $('bar-note').textContent = C.pw.workers
    ? `${fmtNum(Math.min(C.people, C.pw.workers))} at work${C.staff < 0.999 ? ` (need ${C.pw.workers})` : ''} · regrows fastest at half full`
    : 'regrows fastest at half full';
  $('bar-note').classList.toggle('neg', C.staff < 0.999);
  document.querySelectorAll('.bbtn .cost span').forEach(el => {
    el.classList.toggle('no', C.res[el.dataset.r] < +el.dataset.n);
  });
  updateHover();
}

// the tooltip while the bridge tool is out: [html, bad]
function bridgeTip(t) {
  const B = CFG.bridge, st = game.bridgeStart, back = say('Right-click', 'Tap Cancel');
  if (st == null) {
    const ok = !!owner[t.i];
    return [`<div class="t">Bridge: ${say('click', 'tap')} your coast to start</div>
      <div class="${ok ? 'g' : 'r'}">${ok ? `Start here, then ${say('click', 'tap')} the land across the water` : 'Start on your own land'}</div>
      <div class="d">Stone for every tile of water, each tile ${B.grow} more than the last: 10 tiles cost ${bridgeCost(10).stone}, 20 cost ${bridgeCost(20).stone}, 30 cost ${bridgeCost(30).stone}. At most ${B.maxLen} tiles.</div>`, !ok];
  }
  const p = bridgePlan(st, t.i), C = p.s != null && owner[p.s] ? countryAt(p.s) : null;
  const miss = !p.why && C ? missingFor(p.cost, C) : null;
  let html = `<div class="t">Bridge${p.len ? `: ${p.len} tile${p.len > 1 ? 's' : ''} of water` : ''}</div>`;
  if (!p.why) {
    const there = countryAt(p.b);
    html += !there ? `<div class="g">Lands on free land and claims it for ${C.short}</div>`
      : there !== C ? `<div class="g">Joins ${there.short} and ${C.short} into one country</div>`
      : `<div class="g">A shortcut across the water within ${C.short}</div>`;
    html += `<div class="d">Trucks drive over it and rail follows it</div>`;
  }
  if (p.cost) html += `<div class="d">Cost: ${fmtNum(p.cost.stone)} stone${C ? `, paid by ${C.short} (has ${fmtNum(C.res.stone)})` : ''}</div>`;
  if (p.why) html += `<div class="r">${p.why}</div>`;
  else if (miss) html += `<div class="r">Not enough ${miss}</div>`;
  html += `<div class="d">${back} to start somewhere else</div>`;
  return [html, !!(p.why || miss)];
}

function updateHover() {
  updateHoverTip();
  if (TOUCH) touchTip();
}
// touch screens: the help next to what you're aiming or placing speaks of taps, and leaves out the keyboard keys
const TAP_WORDS = { click: 'tap', clicks: 'taps', clicked: 'tapped', clicking: 'tapping' };
function touchTip() {
  const tip = $('tooltip');
  if (tip.style.display === 'none' || tip.dataset.done === tip.innerHTML) return;
  for (const d of tip.querySelectorAll('div:not(.t)')) if (/\bEsc\b|\bpress [A-Z0-9⌫]\b|right-click/i.test(d.textContent)) d.remove();
  tip.innerHTML = tip.innerHTML.replace(/\b(c)(lick(?:s|ed|ing)?)\b/gi, (m, c) => { const w = TAP_WORDS[m.toLowerCase()]; return c === 'C' ? w[0].toUpperCase() + w.slice(1) : w; });
  tip.dataset.done = tip.innerHTML;
}
function updateHoverTip() {
  const tip = $('tooltip');
  if (mouse.in) {
    const [wx, wy] = toWorld(mouse.x, mouse.y);
    const body = bodyUnder(wx, wy);
    if (body) {
      $('hover-info').textContent = body.info(wx, wy) + (cam.follow === body.id ? '' : ' · click to lock on');
      tip.style.display = 'none';
      return;
    }
    if (worldLockable() && overWorld(wx, wy)) {
      $('hover-info').textContent = 'Your world · click to lock on';
      tip.style.display = 'none';
      return;
    }
  }
  const t = mouse.in ? hoverTile() : null;
  if (!t) { $('hover-info').innerHTML = '&nbsp;'; tip.style.display = 'none'; return; }
  const b = biome[t.i];
  let info = nuked[t.i] ? 'Nuked wasteland' : onMoon(t.i) ? `Moon · ${MOON_BIOME_NAME[moonBiome[(((t.i / W) | 0) - MOON_Y0) * MOON_S + t.i % W - MOON_X0]] || 'Highlands'}` : BIOME_NAME[b];
  if (b === WALL) info += ' · the edge of the world';
  if (onBridge(t.i)) info += ' · bridge';
  if (isLand(t.i)) {
    const foe = nationAt(t.i);
    info += foe ? ` · ${foe.full} (AI)${truceNP(foe.id, ME) ? ' · truce' : ' · click its name: truce'} · ${fmtNum(foe.people)} people · ${Math.floor(foe.iron || 0)} / ${Math.round(foe.ironCap || 0)} iron · ${tileCost(t.i).toFixed(1)} people/tile to take${defenseAt(t.i) >= 0.5 ? ` · defended by ${fmtNum(defenseAt(t.i))} people of its city` : ''}`
      : ` · ${tileCost(t.i)} people/tile`;
    if (depositOf[t.i] >= 0) info += ` · ${deposits[depositOf[t.i]].type}`;
    if (building[t.i] === BLD_CODE.settlement) {
      const sb = buildingAt(t.i);
      info += ` · ${cityName(sb)} · ${fmtNum(sb.pop || 0)} / ${Math.round(settlementCap(sb))} people · protects land within ${zoneOf(sb)} tiles${underFire(sb) ? ` · under attack: not growing for ${fireLeft(sb)}s` : ''}`;
    } else if (building[t.i]) {
      const hb = buildingAt(t.i);
      info += ` · ${CFG.buildings[hb.type].name}`;
      if (HARVESTS[hb.type] && hb.work) info += ` · works ${DEP_TYPES.filter(k => hb.work[k]).map(k => `${hb.work[k]} ${k} tiles`).join(', ') || 'nothing in reach'}`;
      const hc = owner[t.i] ? countryAt(t.i) : null;
      if (hb.type === 'drill' && hc) {
        const net = pipeNetOf(t.i), rate = drillRate(t.i);
        info += net ? (rate > 0 ? ` · pumping ${rate.toFixed(2)} fuel/s${hc.sat < 0.999 ? ` (${Math.round(hc.sat * 100)}% powered)` : ''}` : ' · waiting for a rocket to fuel') + ` · on a pipe network of ${net.drills.length} drills and ${net.pads.length} pad${net.pads.length === 1 ? '' : 's'}`
          : ` · no launch pad or pipe within ${CFG.buildings.drill.reach} tiles: build one and the pipe lays itself`;
      }
      if (hb.type === 'pad' && hc) {
        const R = CFG.rocket, st = rocketState(hb), k = hb.rocket;
        info += st === 'none' ? ` · waiting for iron: a rocket costs ${R.iron} (it keeps ${R.ironReserve} back)`
          : st === 'fuelling' || st === 'building' ? ` · fuelling: ${Math.floor(k.fuel / R.tank * 100)}% (${Math.floor(k.fuel)} / ${R.tank}) at ${(hb.useFuel || 0).toFixed(2)} fuel/s from its pipe network`
          : st === 'ready' ? ` · rocket ready: ${say('click', 'tap')} the pad, then Fly the rocket` : '';
        if (hb.paused) info += ' · paused';
      }
    }
    else if (depositOf[t.i] >= 0 && owner[t.i] && !isHarvested(t.i))
      info += ` · nobody works this tile: put a ${deposits[depositOf[t.i]].type === 'forest' ? "logger's cabin" : "miner's camp"} on this deposit`;
    if (owner[t.i]) { const c = countryAt(t.i); if (c) info += ` · ${c.full}`; }
  }
  $('hover-info').textContent = info;

  // `ring` [x, y, r] (screen): sit the card beside that ring, not on top of it (the other side if there's no room)
  const placeTip = (html, bad, ring) => {
    tip.innerHTML = html;
    tip.classList.toggle('bad', bad);
    tip.style.display = 'block';
    if (ring) {
      const [rx, ry, rr] = ring, w = tip.offsetWidth, h = tip.offsetHeight;
      const left = rx + rr + 12 + w <= cw - 8 ? rx + rr + 12 : rx - rr - 12 - w;
      tip.style.left = clamp(left, 8, cw - w - 8) + 'px';
      tip.style.top = clamp(ry - h / 2, 8, ch - h - 8) + 'px';
      return;
    }
    tip.style.left = Math.min(mouse.x + 18, cw - 290) + 'px';
    tip.style.top = Math.min(mouse.y + 18, ch - 120) + 'px';
  };

  if (centreAim()) { tip.style.display = 'none'; return; }
  if (game.aiming) {
    const kind = game.aimKind || 'missile', nuke = kind === 'nuke';
    const { inR, ready } = pickWeapon(t.x, t.y, kind), o = ready || inR[0], foe = nationAt(t.i), mine = countryAt(t.i);
    const cost = o ? Object.entries(shotCost(o.Wp, o.b.i)).map(([r, n]) => `${n} ${r}`).join(' · ') : '';
    placeTip(`<div class="t">${o ? 'Fire a ' + o.Wp.name.toLowerCase() : 'Fire'}: click</div>
      <div class="${ready ? 'g' : 'r'}">${ready ? `${Math.round(o.d)} tiles from your ${CFG.buildings[o.b.type].name.toLowerCase()}` : o ? `Reloading: ${Math.ceil(o.b.ready - game.time)}s` : `Out of range (${CFG.buildings[AIMED[kind]].name.toLowerCase()}s reach ${CFG.weapons[kind].range} tiles)`}</div>
      ${nuke ? `<div class="r">Destroys everything within ${CFG.weapons.nuke.radius} tiles: cities, people, buildings. Air defense can't stop it.</div>` : ''}
      ${foe ? `<div class="d">Target: ${foe.full} · ${fmtNum(foe.people)} people${foe.hostile ? '' : ' · not at war with you yet'}</div>` : mine ? `<div class="r">That's your own land!</div>` : ''}
      ${o ? `<div class="d">Cost: ${cost} · blast radius ${o.Wp.radius}</div>` : ''}
      <div class="d">${nuke ? 'K' : 'F'} or Esc to stop aiming${!nuke && silosOf('nuke').length ? ' · K for a nuclear bomb' : ''}</div>`, !ready);
    return;
  }
  if (!game.tool && blueprint) {
    const plan = pastePlan(t.x, t.y), n = blueprint.items.length;
    const costTxt = Object.entries(plan.cost).map(([r, v]) => `${v} ${resWord(r)}`).join(' · ') || 'nothing';
    const miss = missingFor(plan.cost, countryAt(t.i) || activeCountry());
    placeTip(`<div class="t">Paste ${n} building${n > 1 ? 's' : ''}: press C</div>
      <div class="${plan.fit === n ? 'g' : 'r'}">${plan.fit} of ${n} fit here</div>
      <div class="d">Cost: ${costTxt}</div>
      ${miss ? `<div class="r">Not enough ${miss} for all of them</div>` : ''}
      <div class="d">Click or Esc to clear the selection</div>`, plan.fit === 0 || !!miss);
    return;
  }

  if (!game.tool) {                                // pointing at a building: a card saying what it's up to
    const hb = building[t.i] && building[t.i] !== BLD_CODE.settlement && !mouse.dragged ? buildingAt(t.i) : null;
    if (hb && hb !== inspected && CFG.buildings[hb.type] && !pointingAtBody()) {
      const [html, bad] = buildingCard(hb), [gx, gy, gr] = ringGeom(hb, cam.zoom), [sx, sy] = toScreen(gx, gy);
      placeTip(html, bad, [sx, sy, gr + 3]);
      return;
    }
    tip.style.display = 'none'; return;
  }
  if (TOUCH && !barDrag) { tip.style.display = 'none'; return; }   // touch: the card shows only while you drag a building out of the bar
  if (game.tool === 'bridge') { const [html, bad] = bridgeTip(t); placeTip(html, bad); return; }
  const type = game.tool, bdef = CFG.buildings[type];
  const why = canBuild(t.i, type);
  const plan = planFor(t.i, type);
  const cost = totalCost(type, plan, t.i);
  const TC = countryAt(t.i);
  const miss = missingFor(cost, TC || activeCountry());
  const costTxt = Object.entries(cost).map(([r, n]) => `${n} ${resWord(r)}`).join(' · ');
  const have = !why && building[t.i] ? buildingAt(t.i).type : null;
  let html = `<div class="t">${bdef.vehicle ? `Launch a ${bdef.name.toLowerCase()}` : have ? `Upgrade ${CFG.buildings[have].name} → ${bdef.name}` : `Place ${bdef.name}`}</div>`;
  if (why) {                                       // can't go here: just say why, nothing about what it would have done
    tip.innerHTML = html + `<div class="r">${why}</div>`;
    tip.classList.add('bad'); tip.style.display = 'block';
    tip.style.left = Math.min(mouse.x + 18, cw - 290) + 'px';
    tip.style.top = Math.min(mouse.y + 18, ch - 120) + 'px';
    return;
  }
  if (bdef.vehicle) {
    const n = TC ? crewFor(TC) : 0, kit = TC ? kitFor(TC, cost) : {};
    const load = Object.entries(kit).filter(([, v]) => v > 0).map(([r, v]) => `${v} ${r}`).join(', ');
    html += `<div class="${n >= 2 ? 'g' : 'r'}">${n >= 2 ? `Carries ${n} people${load ? ', ' + load : ''}` : `No free people to crew it${TC ? ' in ' + TC.short : ''}`}</div>`;
    html += `<div class="d">Crew and cargo: a quarter of ${TC ? TC.short + "'s" : 'the'} free people and stock, at least ${CFG.drive.minCrew} people and ${CFG.expeditionKit.wood} wood and ${CFG.expeditionKit.stone} stone when it has them</div>`;
    html += `<div class="d">You drive it to free land and settle a colony there. The colony gets its own ${bdef.vehicle}, linked home along the way it came.</div>`;
  } else if (type === 'settlement') {
    const S = CFG.settlement, V = S.levels[0];
    html += `<div class="g">A village: ${bdef.people} settlers move in from your other cities, and it houses ${V.housing}${TC ? ' in ' + TC.short : ''}</div>`;
    html += `<div class="d">Stores ${fmtNum(CFG.storage.wood.city * V.store)} wood and stone, ${fmtNum(CFG.storage.iron.city * V.store)} iron. Protects the land within ${V.zone} tiles while it has people.</div>`;
    html += `<div class="d">${say('Click', 'Tap')} it later to upgrade it: Town, then City and up.</div>`;
  } else if (plan) {
    html += type === 'station'
      ? `<div class="g">Rail along the road your truck took: ${plan.tiles} tiles to ${plan.homeName}</div>`
      : `<div class="g">Shipping lane along your boat's course: ${plan.tiles} tiles to ${plan.homeName}</div>`;
  } else if (bdef.gen) {
    html += `<div class="g">+${bdef.gen} MW power${TC ? ' for ' + TC.short : ''}</div>`;
    if (type === 'burner') html += `<div class="d">Burns up to ${CFG.power.burnerWood} wood/s, only as much as is needed</div>`;
    if (type === 'fusion') html += `<div class="d">Burns up to ${CFG.power.fusionHelium} helium-3/s, only as much as is needed${TC ? ` · ${TC.short} has ${fmtNum(TC.res.helium || 0)} helium-3` : ''}</div>`;
    if (type === 'nuclear') html += `<div class="d">Burns up to ${CFG.power.nukeUranium} uranium/s, only as much as is needed${TC ? ` · ${TC.short} has ${fmtNum(TC.res.uranium || 0)} uranium` : ''}.${onMoon(t.i) ? '' : ' Must be on the coast.'}</div>`;
  } else if (type === 'rig' || bdef.on) {
    const R = CFG.collectorReach, rate = w => DEP_TYPES.filter(k => w[k]).map(k => `${(w[k] * CFG.prodPerTile[k] * (POWERED(type) ? CFG.power.rigMult : 1)).toFixed(type === 'extractor' ? 2 : 1)} ${DEP_RES[k]}/s`).join(' · ');
    if (type === 'rig' && !onMoon(t.i) && building[t.i]) {
      const old = buildingAt(t.i);
      if (old && old.work) html += `<div class="g">${rate(old.work) || 'nothing in reach'} from the ${tilesWorked(old.work)} tiles it works</div>`;
      html += `<div class="d">Uses ${bdef.use} MW and frees the workers; no power, no output</div>`;
    } else {
      const g = owner[t.i] ? harvestGain(t.i, type) : { fresh: { forest: 0, stone: 0, iron: 0, uranium: 0, helium: 0 }, shared: 0 }, n = tilesWorked(g.fresh);
      const on = bdef.on || rigOn(t.i);
      html += `<div class="${n ? 'g' : 'r'}">${n ? `+${rate(g.fresh)} from ${n} tiles in reach` : `No ${on.join(' or ')} to work within ${R} tiles`}</div>`;
      if (g.shared) html += `<div class="d">${g.shared} more tiles here are already worked by another collector</div>`;
      html += `<div class="d">Works ${on.join(' and ')} within ${R} tiles · ${bdef.workers ? `employs ${bdef.workers} people` : `uses ${bdef.use} MW; no power, no output`}</div>`;
    }
  } else if (bdef.gun) {
    const T = CFG.turret, L0 = T.levels[0];
    html += `<div class="g">Guns down enemy soldiers within ${L0.range} tiles: ${L0.kills} a second</div>`;
    html += `<div class="d">Fires by itself at an attack's front · soldiers cross its reach twice as slowly · ${T.iron} iron per soldier · upgrades to ${T.levels.slice(1).map(l => `${l.name} (${l.kills}/s)`).join(' and ')}</div>`;
  } else if (bdef.defense) {
    const A = CFG.airDefense;
    html += `<div class="g">Covers everything within ${A.range} tiles</div>`;
    html += `<div class="d">Shoots down shells and missiles aimed there: ${A.cost.iron} iron each, then ${A.reload}s to reload · uses ${bdef.use} MW</div>`;
  } else if (bdef.weapon) {
    const Wp = CFG.weapons[bdef.weapon];
    html += `<div class="g">Reaches ${Wp.range} tiles · reloads in ${Wp.reload}s · blast radius ${Wp.radius}</div>`;
    html += `<div class="d">Each shot costs ${Object.entries(shotCost(Wp, t.i)).map(([r, n]) => `${n} ${r}`).join(' and ')}${bdef.use ? ` · uses ${bdef.use} MW` : ''}. ${bdef.weapon === 'missile' ? say('Press F to aim.', 'Tap Fire to aim.') : bdef.weapon === 'nuke' ? say('Press K to aim.', 'Tap Nuke to aim.') : 'Fires by itself at nations you are at war with.'}</div>`;
  } else if (type === 'drill') {
    html += `<div class="g">+${bdef.fuel} fuel/s on full power · uses ${bdef.use} MW</div>`;
    html += `<div class="d">${TC && TC.pw.pads ? `Joins the nearest pipe or launch pad within ${bdef.reach} tiles by itself` : 'No launch pad in this country yet: the fuel needs one to go to'}</div>`;
  } else if (type === 'pad') {
    html += `<div class="g">Holds ${CFG.rocket.tank} rocket fuel and builds rockets</div>`;
    html += `<div class="d">Ice drills within ${CFG.buildings.drill.reach} tiles of its pipes join its network and pump fuel here. Each rocket takes ${CFG.rocket.iron} iron, then ${CFG.rocket.tank} fuel.</div>`;
  } else if (type === 'port') html += `<div class="d">Must be on the coast. Launch boats from it.</div>`;
  else if (type === 'dock') html += `<div class="d">Builds fusion warships and refuels them with helium-3. Needs a clear patch of your own land ${2 * DOCK_SPAN.w + 1} tiles across and ${2 * DOCK_SPAN.h + 1} deep, and a fusion plant.</div>`;
  else if (type === 'station') html += `<div class="d">Links to your nearest station by rail.</div>`;
  html += `<div class="d">Cost: ${costTxt}${bdef.people ? ` · ${bdef.people} people` : ''}${plan && plan.extra ? ' (incl. track)' : ''}${TC ? ', paid by ' + TC.short : ''}</div>`;
  if (miss) html += `<div class="r">Not enough ${resWord(miss)}</div>`;
  else if (bdef.people && TC && freePeople(TC) < bdef.people) html += `<div class="r">Needs ${bdef.people} free people</div>`;
  tip.innerHTML = html;
  tip.classList.toggle('bad', !!(why || miss));
  tip.style.display = 'block';
  tip.style.left = Math.min(mouse.x + 18, cw - 290) + 'px';
  tip.style.top = Math.min(mouse.y + 18, ch - 120) + 'px';
}

const WEAPON_RING = { shell: 'rgba(255,170,70,0.9)', missile: 'rgba(255,122,107,0.85)', nuke: 'rgba(255,211,107,0.9)' };
function drawMissiles(z) {
  // burnt ground where something landed, fading over time
  for (const sc of game.scorch) {
    const [sx, sy] = toScreen(sc.x, sc.y), r = Math.max(5, sc.R * z * 0.95);
    if (FX.scorch) {                               // a crater with soot streaks, each one turned its own way
      drawFx(FX.scorch, 0, sx, sy, r * 2.4, 0.5, hash2(Math.floor(sc.x * 7), Math.floor(sc.y * 7), 66) * 6.283, 0.9 * Math.min(1, (1 - sc.t) * 1.6));
      continue;
    }
    ctx.beginPath(); ctx.ellipse(sx, sy, r, r * 0.8, 0, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(22,18,16,${0.42 * (1 - sc.t)})`; ctx.fill();
  }
  // a nuclear crater: blackened ground with a sickly green glow that pulses and fades over two minutes
  for (const f of game.fallout || []) {
    const [sx, sy] = toScreen(f.x, f.y), r = Math.max(10, f.R * z);
    if (sx < -r || sy < -r || sx > cw + r || sy > ch + r) continue;
    const a = (1 - f.t) * (0.75 + 0.25 * Math.sin(game.time * 2.2));
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
    g.addColorStop(0, `rgba(20,16,12,${0.75 * (1 - f.t)})`); g.addColorStop(0.55, `rgba(40,50,24,${0.55 * (1 - f.t)})`);
    g.addColorStop(0.85, `rgba(140,230,80,${0.28 * a})`); g.addColorStop(1, 'rgba(140,230,80,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(sx, sy, r, r * 0.85, 0, 0, Math.PI * 2); ctx.fill();
  }
  // reload bars under every weapon that's reloading (yours and theirs)
  if (z >= CFG.cityZoom * 0.5) for (const b of game.buildings) {   // a damaged city (or one under attack): its hit points
    if (b.type !== 'settlement' || !(b.harm > 0.005 || underFire(b))) continue;
    const [sx, sy] = toScreen(...tileCenter(b.i)), w = Math.max(36, z * 2.4), f = cityHp(b), up = Math.max(18, z * 2.6) + 15;   // (just over its name tag)
    ctx.fillStyle = 'rgba(20,26,37,0.9)'; ctx.fillRect(sx - w / 2 - 1, sy - up - 1, w + 2, 7);
    ctx.fillStyle = '#5a2320'; ctx.fillRect(sx - w / 2, sy - up, w, 5);
    ctx.fillStyle = f > 0.5 ? '#7bd389' : f > 0.2 ? '#f2c14e' : '#ff7a6b'; ctx.fillRect(sx - w / 2, sy - up, w * f, 5);
    {                                              // and the number beside it
      ctx.font = '600 10px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(20,26,37,0.9)'; ctx.strokeText(hpPct(b), sx + w / 2 + 4, sy - up + 2.5);
      ctx.fillStyle = '#e8edf5'; ctx.fillText(hpPct(b), sx + w / 2 + 4, sy - up + 2.5);
    }
  }
  if (z >= CFG.cityZoom) for (const b of game.buildings) {      // how much more a damaged building can take
    if (!b.dmg || b.type === 'settlement') continue;
    const [sx, sy] = toScreen(...tileCenter(b.i)), w = Math.max(22, z * 1.6), f = clamp(1 - b.dmg / hpOf(b), 0, 1), up = b.type === 'settlement' ? z * 1.7 : z * 0.95;
    ctx.fillStyle = 'rgba(20,26,37,0.9)'; ctx.fillRect(sx - w / 2 - 1, sy - up - 1, w + 2, 6);
    ctx.fillStyle = '#7a2a25'; ctx.fillRect(sx - w / 2, sy - up, w, 4);
    ctx.fillStyle = f > 0.5 ? '#7bd389' : '#f2c14e'; ctx.fillRect(sx - w / 2, sy - up, w * f, 4);
  }
  if (z >= CFG.cityZoom) for (const b of game.buildings) {
    if (!(CFG.buildings[b.type].weapon || CFG.buildings[b.type].defense) || (b.ready || 0) <= game.time || !b.rd) continue;
    const [sx, sy] = toScreen(...tileCenter(b.i)), w = Math.max(20, z * 1.5), f = clamp(1 - (b.ready - game.time) / b.rd, 0, 1);
    ctx.fillStyle = 'rgba(20,26,37,0.9)'; ctx.fillRect(sx - w / 2 - 1, sy + z * 0.75 - 1, w + 2, 6);
    ctx.fillStyle = owner[b.i] ? '#7bd389' : '#ff7a6b'; ctx.fillRect(sx - w / 2, sy + z * 0.75, w * f, 4);
  }
  // how far up the screen something `s` of the way up an arc `H` tiles high is drawn (never flatter than 26 px)
  const liftPx = (s, H) => s * Math.max(26, H * z);
  const lifted = (x, y, air) => { const [sx, sy] = toScreen(x, y); return [sx, sy - (air ? liftPx(air.s, air.H) : 0)]; };
  for (const b of game.buildings) {                // a turret that's firing: flickering tracers and a muzzle flash
    if (b.type !== 'turret' || !b.aim || game.time - (b.fire || -9) > 0.12) continue;
    let [ax, ay] = toScreen(...tileCenter(b.i)), flash = Math.max(3, z * 0.35);
    const [bx, by] = toScreen(b.aim[0], b.aim[1]);
    if (z >= CFG.detailZoom && b.topA != null) {   // close up, the fire comes out of the barrels' ends, a smaller flash
      const a = b.topA + cam.rot;
      ax += Math.cos(a) * z * 0.52; ay += Math.sin(a) * z * 0.52; flash = Math.max(3, z * (0.12 + Math.random() * 0.1));
    }
    for (let j = 0; j < 3; j++) {
      const jx = (Math.random() - 0.5) * z * 1.6, jy = (Math.random() - 0.5) * z * 1.6, f0 = Math.random() * 0.6, f1 = f0 + 0.25;
      ctx.beginPath(); ctx.moveTo(lerp(ax, bx + jx, f0), lerp(ay, by + jy, f0)); ctx.lineTo(lerp(ax, bx + jx, f1), lerp(ay, by + jy, f1));
      ctx.strokeStyle = 'rgba(255,236,150,0.95)'; ctx.lineWidth = 1.6; ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(ax, ay, flash, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,220,120,0.9)'; ctx.fill();
  }
  for (const tr of game.tracers) {                 // an interceptor's streak up to where it met the shot
    const [ax, ay] = toScreen(tr.x0, tr.y0), [bx, by] = lifted(tr.x1, tr.y1, tr.air, z);
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by);
    ctx.strokeStyle = `rgba(190,245,255,${0.9 * (1 - tr.t)})`; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.strokeStyle = `rgba(255,255,255,${1 - tr.t})`; ctx.lineWidth = 1; ctx.stroke();
  }
  if (game.aiming) {
    // their air defense: shots aimed inside this area get knocked down (one shape for all of them)
    const ring = (b, R) => { const [sx, sy] = toScreen(...tileCenter(b.i)); return [sx, sy, R * z]; };
    if (game.aimKind !== 'nuke') unionRings(game.buildings.filter(b => b.type === 'airdef' && aiOf[b.i]).map(b => ring(b, CFG.airDefense.range)),
      { color: 'rgba(120,200,255,0.85)', dash: [3, 5], width: 2, fill: 'rgba(120,200,255,0.07)' });
    // your reach: every silo's range merged into one outline, one per weapon kind
    const byKind = {};
    for (const b of silosOf()) { const kind = CFG.buildings[b.type].weapon; (byKind[kind] = byKind[kind] || []).push(ring(b, CFG.weapons[kind].range)); }
    for (const kind in byKind) unionRings(byKind[kind], { color: WEAPON_RING[kind], dash: kind === 'shell' ? [4, 5] : [8, 6], width: 2, fill: 'rgba(255,122,107,0.05)' });
    if (centreAim()) {                             // a crosshair fixed in the middle of the screen, turning slowly
      const s = launchState(), [x, y] = aimScreen(), r = Math.max(14, (CFG.weapons.missile.radius + 0.5) * z), col = s.ok ? '#ff4b3a' : 'rgba(210,210,210,0.8)', rot = performance.now() / 1600;
      ctx.lineWidth = 2; ctx.strokeStyle = col; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 3; for (let j = 0; j < 4; j++) { const a = rot + j * Math.PI / 2; ctx.beginPath(); ctx.arc(x, y, r + 7, a, a + 0.7); ctx.stroke(); }
      ctx.lineWidth = 2; ctx.beginPath();
      ctx.moveTo(x - r - 16, y); ctx.lineTo(x - 6, y); ctx.moveTo(x + 6, y); ctx.lineTo(x + r + 16, y);
      ctx.moveTo(x, y - r - 16); ctx.lineTo(x, y - 6); ctx.moveTo(x, y + 6); ctx.lineTo(x, y + r + 16); ctx.stroke();
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, 2.5, 0, Math.PI * 2); ctx.fill();
    }
    const t = mouse.in && !centreAim() ? hoverTile() : null;
    if (t) {
      const { inR, ready } = pickWeapon(t.x, t.y, game.aimKind || 'missile'), o = ready || inR[0];
      const [sx, sy] = toScreen(t.x + 0.5, t.y + 0.5), r = Math.max(8, ((o ? o.Wp.radius : 1.5) + 0.5) * z);
      if (game.aimKind === 'nuke') { ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,211,107,0.12)'; ctx.fill(); }
      ctx.lineWidth = 2; ctx.strokeStyle = game.aimKind === 'nuke' ? (ready ? '#ffd36b' : 'rgba(255,211,107,0.45)') : ready ? '#ff7a6b' : 'rgba(255,122,107,0.45)';
      ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(sx - r - 6, sy); ctx.lineTo(sx + r + 6, sy); ctx.moveTo(sx, sy - r - 6); ctx.lineTo(sx, sy + r + 6); ctx.stroke();
    }
  }
  drawMyTargets(z);                                // the spots you fired missiles at, until they land
  // smoke: the trails shots leave in the air (they stay where they were left), launch billows, smoke over craters
  const ks = clamp(z / 9, 0.75, 2.4);
  drawRocketTrails(z, liftPx, ks);                 // missiles' and nukes' lingering smoke trails
  for (const p of game.smoke || []) {
    const age = p.t, [sx, sy0] = toScreen(p.x, p.y);
    const sy = sy0 - liftPx(p.s, p.H) - age * p.life * p.rise * ks;
    const r = (p.big ? 2.2 : 1.7) * p.size * ks * (1 + age * (p.big ? 2.6 : 2));
    if (sx < -r || sy < -r || sx > cw + r || sy > ch + r) continue;
    let c = p.dark ? [72, 67, 64] : p.big ? [230, 230, 228] : [170, 170, 168];
    const heat = p.hot && age < 0.2 ? (1 - age / 0.2) * p.hot : 0;       // fresh exhaust still glows
    if (heat) c = [lerp(c[0], 255, heat), lerp(c[1], 185, heat), lerp(c[2], 90, heat)];
    const a = (p.dark ? 0.6 : p.big ? 0.5 : 0.5) * Math.pow(1 - age, 1.3) * Math.min(1, age * 12 + 0.4);
    ctx.beginPath(); ctx.arc(sx + Math.sin(p.seed + age * 4) * ks * age * 3, sy, r, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`; ctx.fill();
  }
  for (const m of game.missiles) {
    const Wp = CFG.weapons[m.w], big = isRocketShot(m.w), nuke = m.w === 'nuke';
    const mt = Math.min(1, m.t + lead / m.dur);       // its flight carried on past the last sim step, so it glides
    const at = e => { const f = flight(m, e), [sx, sy] = toScreen(f.x, f.y); return [sx, sy - liftPx(f.s, f.H), sx, sy, f.s]; };
    const [hx, hy, gx, gy, s] = at(mt), [px, py] = at(Math.max(0, mt - 0.01)), [qx, qy] = at(Math.min(1, mt + 0.01));
    const ang = Math.atan2(qy - py, qx - px);
    const k = clamp(z / 9, 0.75, 2.4) * (nuke ? 1.6 : big ? 1 : 0.8) * (1 + 0.4 * s);   // it looms larger high up, nearer the eye
    // where it will land: a ring that fills in as it comes down, flashing in the last moments
    const [tx, ty] = toScreen(m.x1, m.y1), rr = Math.max(7, Wp.radius * z), foe = m.ai >= 0;
    const blink = mt > 0.8 && Math.floor(game.time * 8) % 2 === 0;
    if (nuke) drawNukeWarning(m, mt, tx, ty, z);   // a nuke: hazard ring, quickening pulse, countdown
    else if (m.w === 'missile' && !foe && owner[idx(Math.floor(m.x0), Math.floor(m.y0))] === ME + 1) {}   // yours: drawMyTargets marks it
    else {
      ctx.lineWidth = blink ? 2.5 : 1.5; ctx.strokeStyle = foe ? 'rgba(255,90,70,0.95)' : 'rgba(255,122,107,0.7)';
      ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.arc(tx, ty, rr, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      ctx.beginPath(); ctx.arc(tx, ty, rr * mt, 0, Math.PI * 2); ctx.fillStyle = `rgba(255,90,70,${0.08 + 0.17 * mt})`; ctx.fill();
    }
    // a missile or a nuke: a glowing comet, the rocket itself only when zoomed in close (see drawRocket)
    if (big) { drawRocket(m, mt, hx, hy, gx, gy, s, ang, z); continue; }
    // its shadow on the ground under it: small and faint while it's high up
    ctx.beginPath(); ctx.ellipse(gx, gy, 5 * k * (1 - 0.5 * s), 2.5 * k * (1 - 0.5 * s), 0, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(0,0,0,${0.32 * (1 - 0.55 * s)})`; ctx.fill();
    ctx.save(); ctx.translate(hx, hy); ctx.rotate(ang); ctx.scale(k, k);
    {                                                // a finned mortar bomb, nose first
      ctx.fillStyle = '#3a4048';
      ctx.beginPath(); ctx.moveTo(-3, -1); ctx.lineTo(-6.5, -2.8); ctx.lineTo(-6.5, 2.8); ctx.lineTo(-3, 1); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.ellipse(0.6, 0, 4, 2.6, 0, 0, Math.PI * 2); ctx.fillStyle = '#2b3038'; ctx.fill();
      ctx.beginPath(); ctx.ellipse(1.4, -0.9, 1.8, 0.8, 0, 0, Math.PI * 2); ctx.fillStyle = '#8d969e'; ctx.fill();
    }
    ctx.restore();
  }
  // a nuclear blast: a fireball many tiles across, white hot, then orange, swelling as it cools
  for (const b of game.blasts) {
    if (!b.nuke) continue;
    const [sx, sy] = toScreen(b.x, b.y), secs = b.t * b.life, R = b.R * z;
    const fr = R * (0.35 + 0.75 * Math.min(1, secs / 1.2)), fa = Math.max(0, 1 - secs / 3.2);
    const g = ctx.createRadialGradient(sx, sy - fr * 0.2, 0, sx, sy, fr);
    g.addColorStop(0, `rgba(255,255,235,${fa})`); g.addColorStop(0.35, `rgba(255,214,110,${0.95 * fa})`);
    g.addColorStop(0.75, `rgba(255,110,40,${0.7 * fa})`); g.addColorStop(1, 'rgba(160,40,20,0)');
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(sx, sy, fr, 0, Math.PI * 2); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    const te = Math.min(1, secs / 2.4), rw = R * (0.3 + 2.4 * (1 - (1 - te) ** 3));   // the shockwave, far past the blast
    if (te < 1) { ctx.beginPath(); ctx.ellipse(sx, sy, rw, rw * 0.8, 0, 0, Math.PI * 2); ctx.strokeStyle = `rgba(255,250,235,${0.8 * (1 - te)})`; ctx.lineWidth = 8 * (1 - te) + 1; ctx.stroke(); }
  }
  // explosions: a flash, a fireball, a shockwave ring, sparks, then smoke that hangs and rises
  for (const b of game.blasts) {
    const [sx, sy] = lifted(b.x, b.y, b.air, z), r0 = Math.max(b.big ? 16 : 9, (b.R + 1) * z);
    const fx = FX[b.air ? 'blastA' : b.big ? 'blastM' : 'blastS'];
    if (fx) {                                      // the pixel strip: flash, fireball, smoke, one frame per slice of its life
      const secs = b.t * b.life;
      if (!b.air) {
        if (secs < 0.5) {                          // the ground lit up round it
          const gl = r0 * (b.big ? 3.2 : 2.2), g = ctx.createRadialGradient(sx, sy, 0, sx, sy, gl);
          g.addColorStop(0, `rgba(255,200,110,${0.55 * (1 - secs / 0.5) ** 2})`); g.addColorStop(1, 'rgba(255,140,60,0)');
          ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(sx, sy, gl, 0, Math.PI * 2); ctx.fill();
          ctx.globalCompositeOperation = 'source-over';
        }
        const te = Math.min(1, secs / (b.big ? 0.7 : 0.45));
        if (te < 1) {                              // a shockwave racing out over the ground
          const rw = r0 * (0.4 + (b.big ? 2.8 : 1.8) * (1 - (1 - te) ** 3));
          ctx.beginPath(); ctx.ellipse(sx, sy, rw, rw * 0.8, 0, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(255,245,225,${0.75 * (1 - te)})`; ctx.lineWidth = (b.big ? 5 : 3) * (1 - te) + 0.5; ctx.stroke();
        }
      }
      drawFx(fx, Math.min(fx.frames - 1, Math.floor(b.t * fx.frames)), sx, sy, r0 * (b.air ? 1.9 : 2.5), 0.56);
      if (b.debris) {                              // dirt, stones and embers thrown up and falling back
        const px = Math.max(2, Math.round(z * 0.14)) * (b.big ? 1.4 : 1);
        for (let j = 0; j < (b.big ? 18 : 9); j++) {
          const T = 0.45 + hash2(b.seed, j, 81) * 0.5;            // how long this bit is in the air
          if (secs > T) continue;
          const e = secs / T, a = hash2(b.seed, j, 82) * Math.PI * 2, d = r0 * (b.big ? 1.6 : 1.1) * (0.4 + hash2(b.seed, j, 83)) * e;
          const up = r0 * (b.big ? 1.5 : 1) * (0.5 + hash2(b.seed, j, 84)) * 4 * e * (1 - e);
          const ember = hash2(b.seed, j, 85) < 0.35;
          ctx.fillStyle = ember ? `rgba(255,${170 + j * 5},70,${1 - e * 0.6})` : j % 2 ? '#4a3a2c' : '#6b6359';
          ctx.fillRect(sx + Math.cos(a) * d - px / 2, sy + Math.sin(a) * d * 0.7 - up - px / 2, px, px);
        }
      }
      continue;
    }
    const tf = Math.min(1, b.t * 2.2), ease = 1 - (1 - tf) * (1 - tf);     // the fire is over in under half the blast's life
    for (let j = 0; j < (b.big ? 7 : 4); j++) {                           // smoke
      const a = hash2(b.seed, j, 61) * Math.PI * 2, d = hash2(b.seed, j, 62) * r0 * 0.6;
      const qx = sx + Math.cos(a) * d * (0.5 + b.t), qy = sy + Math.sin(a) * d * 0.6 - b.t * r0 * (0.5 + hash2(b.seed, j, 63) * 0.5);
      ctx.beginPath(); ctx.arc(qx, qy, r0 * (0.22 + b.t * 0.35), 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${60 + j * 9},${58 + j * 9},${58 + j * 9},${0.5 * Math.pow(1 - b.t, 1.4)})`; ctx.fill();
    }
    if (tf < 1) {
      const fr = r0 * (0.35 + 0.75 * ease), g = ctx.createRadialGradient(sx, sy, 0, sx, sy, fr);
      g.addColorStop(0, `rgba(255,250,220,${1 - tf})`);
      g.addColorStop(0.35, `rgba(255,170,50,${0.9 * (1 - tf)})`);
      g.addColorStop(0.75, `rgba(215,70,25,${0.6 * (1 - tf)})`);
      g.addColorStop(1, 'rgba(90,20,10,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx, sy, fr, 0, Math.PI * 2); ctx.fill();
      ctx.lineCap = 'round';
      for (let j = 0; j < (b.big ? 14 : 7); j++) {                         // sparks flying outward
        const a = hash2(b.seed, j, 64) * Math.PI * 2, v = 0.7 + hash2(b.seed, j, 65) * 0.9;
        const d0 = r0 * ease * v * 0.9, d1 = r0 * ease * v * 1.25;
        ctx.beginPath(); ctx.moveTo(sx + Math.cos(a) * d0, sy + Math.sin(a) * d0 * 0.8); ctx.lineTo(sx + Math.cos(a) * d1, sy + Math.sin(a) * d1 * 0.8);
        ctx.strokeStyle = `rgba(255,${200 + j * 3},120,${1 - tf})`; ctx.lineWidth = b.big ? 2.2 : 1.5; ctx.stroke();
      }
      ctx.lineCap = 'butt';
      ctx.beginPath(); ctx.ellipse(sx, sy, r0 * (0.3 + 1.5 * ease), r0 * (0.3 + 1.5 * ease) * 0.8, 0, 0, Math.PI * 2);   // shockwave
      ctx.strokeStyle = `rgba(255,255,255,${0.75 * (1 - tf)})`; ctx.lineWidth = (b.big ? 5 : 3) * (1 - tf) + 0.5; ctx.stroke();
    }
    if (b.t < 0.07) { ctx.beginPath(); ctx.arc(sx, sy, r0 * 1.3, 0, Math.PI * 2); ctx.fillStyle = `rgba(255,255,255,${0.85 * (1 - b.t / 0.07)})`; ctx.fill(); }
  }
  for (const f of game.fallout || []) drawMushroom(f, z);   // the mushroom cloud over a fresh nuclear crater
  // while a nuclear bomb is in the air, the edges of the screen pulse red
  const up = game.missiles.find(m => m.w === 'nuke' && !m.done);
  if (up) {
    const mt = Math.min(1, up.t + lead / up.dur), pu = 0.5 + 0.5 * Math.sin(nukePhase(up, mt) * Math.PI * 2);
    const g = ctx.createRadialGradient(cw / 2, ch / 2, Math.min(cw, ch) * 0.45, cw / 2, ch / 2, Math.max(cw, ch) * 0.75);
    g.addColorStop(0, 'rgba(200,20,10,0)'); g.addColorStop(1, `rgba(200,20,10,${0.08 + 0.14 * pu * mt})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, cw, ch);
  }
  // a nuclear blast lights up the whole screen white for a moment
  if (game.flash > 0) { ctx.fillStyle = `rgba(255,252,240,${0.85 * game.flash ** 2})`; ctx.fillRect(0, 0, cw, ch); }
}

