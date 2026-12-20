'use strict';
// A look at every card, menu and view on one copy of the game, as a player's clicks would: what throws while being drawn
// or filled in is caught. It looks, but can't judge what it sees: a card that is empty or ugly passes.
async function screens(w, pass) {
  const click = sel => {
    const ok = w.run(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return false; el.click(); return true; })()`);
    if (!ok) throw new Error(`${w.name}: there's no ${sel} on the page any more`);
    w.check();
  };
  const shown = async what => { w.frame(60); await pass(); if (process.env.CHECK_LOUD) console.log(w.name, what); };
  // ---- the card of one building of each kind (theirs and somebody else's), closed and opened out
  const seen = w.call(() => { const m = {}; for (const b of game.buildings) { const k = b.type + (owner[b.i] === ME + 1 ? ', own' : ', foreign'); if (!(k in m)) m[k] = b.i; } return m; });
  for (const k in seen) {
    w.call(i => { const b = buildingAt(i); cam.x = i % W; cam.y = ((i / W) | 0); inspect(b); }, seen[k]);
    await shown('card: ' + k);
    if (!w.run(`!!inspected && document.getElementById('inspect').textContent.trim().length > 3`)) throw new Error(`${w.name}: the card of a ${k} building is empty`);
    click('#inspect .iinfo'); await shown('its details'); w.run('inspect(null)');
  }
  // ---- menus
  for (const act of ['build', 'fire', 'nuke', 'log', 'tech', 'tips']) {
    const fn = { build: 'toggleBuildMenu', fire: 'setAiming', nuke: 'setAiming', log: 'toggleLog', tech: 'toggleTechTree', tips: 'toggleTipBook' }[act];
    w.run(act === 'fire' ? `setAiming(true, 'missile')` : act === 'nuke' ? `setAiming(true, 'nuke')` : `${fn}(true)`);
    await shown('menu: ' + act); await shown(act);
    w.run(act === 'fire' || act === 'nuke' ? 'setAiming(false)' : `${fn}(false)`);
  }
  click('#tbar button[data-act="build"]'); await shown('Build button'); w.run('toggleBuildMenu(false)');
  click('#tbar button[data-act="home"]'); await shown('Home button');
  // ---- placing: every building picked, with the pointer over the map
  for (const t of w.run('Object.keys(CFG.buildings).join()').split(',')) {
    w.call(t => { setTool(t); }, t);
    w.page.dispatch(w.run('canvas'), 'pointermove', { clientX: 300, clientY: 260 }); await shown('placing: ' + t);
  }
  w.run('setTool(null); cancelAll()');
  // ---- clicks and taps on the map and the lists
  w.run('goHome()'); await shown('home'); 
  for (const [x, y] of [[300, 260], [420, 330], [500, 200]]) {
    for (const type of ['pointerdown', 'pointerup', 'click']) w.page.dispatch(w.run('canvas'), type, { clientX: x, clientY: y, buttons: type === 'pointerdown' ? 1 : 0 });
    await shown('click on the map');
  }
  w.run('inspect(null); nextCountry(1)'); await shown('next country'); w.run('toggleCountryList()'); await shown('country list'); w.run('toggleCountryList()'); w.run('cancelAll()');
  // ---- near and far, round the planet and over the Moon
  for (const z of [0.15, 0.5, 1, 3, 8, 24]) { w.run(`cam.zoom = ${z}`); await shown('zoom ' + z); }
  w.run('viewWorldAt(moonGridX, moonGridY)'); await shown('the Moon'); await shown('the Moon again');
  w.run('toggleMapView()'); await shown('the map'); w.run('toggleMapView(); cancelAll(); goHome()'); await shown('home');
}
module.exports = { screens };
