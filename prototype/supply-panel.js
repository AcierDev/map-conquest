'use strict';

// The panel stays on the selected country even if the camera follows a ship to a different world.
// Keep live readings separate from the form so a HUD refresh never disturbs an edit.
let supplyEditor = null;
function openSupplyPanel(C = activeCountry()) {
  if (!C || C.player !== ME || !C.alive) return;
  if (!supplyEditor) supplyEditor = makeSupplyEditor();
  supplyEditor.open(C);
}
function supplyPanelTick(C) {
  $('supplybtn').classList.toggle('planned', !!(C.supplyPlan || C.orders));
  if (supplyEditor) supplyEditor.refresh();
}
document.getElementById('supplybtn').addEventListener('click', () => openSupplyPanel());

function makeSupplyEditor() {
  const panel = $('supply-panel'), form = $('supply-form'), country = $('supply-country'), hub = $('supply-hub');
  const fields = { targets: 'Target', reserves: 'Reserve', request: 'Order once' };
  let current, dirty, nextUpdate = 0;
  const owned = () => current && current.alive && current.player === ME && game.countries[current.id] === current;
  const input = (field, r) => $('sp-' + field + '-' + r);
  $('supply-goods').innerHTML = CARGO_RES.map(r => {
    const name = Cap(resWord(r));
    return `<div class="sp-grid sp-good">
      <div class="sp-stock"><span class="ic">${SVG[RES_ICON[r]]}</span><span><b>${name}</b><small id="sp-stock-${r}"></small></span></div>
      <div class="sp-in"><small>Incoming</small><span id="sp-in-${r}"></span></div>
      <div class="sp-order"><small>Ordered</small><span id="sp-order-${r}"></span></div>
      ${Object.entries(fields).map(([field, label]) => `<label><small>${label}</small>
        <input id="sp-${field}-${r}" aria-label="${name} ${label}" type="number" inputmode="numeric" min="0" max="${CFG.orderMax}" step="1" placeholder="${field === 'request' ? '0' : 'Auto'}"></label>`).join('')}
      </div>`;
  }).join('');
  $('supply-limit').textContent = 'Up to ' + fmtNum(CFG.orderMax) + ' units per field';
  function fill(plan = {}) {
    for (const field in fields) for (const r of CARGO_RES) input(field, r).value = plan[field]?.[r] || '';
    hub.checked = !!plan.hub;
  }
  function select(C) {
    current = C; dirty = false;
    fill(C.supplyPlan || {});
    refresh(true);
  }
  function close() {
    if (panel.close) panel.close(); else panel.removeAttribute('open');
    current = null;
  }
  function open(C) {
    keys.clear();
    select(C);
    if (panel.showModal) { if (!panel.open) panel.showModal(); }
    else panel.setAttribute('open', '');
    panel.querySelector('.sp-body').scrollTop = 0;
  }
  function routes(C) {
    const lines = carriers(C);
    if (!lines.length) return 'No supply line yet. Orders wait here. ' + esc(Cap(lineAdvice(C))) + '.';
    const notes = ['Connected by ' + lines.join(' · ')];
    for (const L of game.links) {
      if (!shuttleGrounded(L) || (countryAt(L.a) !== C && countryAt(L.b) !== C)) continue;
      const pad = buildingAt(L.a);
      if (pad?.type !== 'pad' || !isMine(L.a)) continue;
      const wait = shuttleLeaves(pad);
      if (!Number.isFinite(wait) || !pad.rocket) {
        const [, issue, help] = shuttleHeld(pad);
        notes.push(esc(issue + '. ' + help));
      } else if (wait > 0) notes.push('Fueling shuttle · about ' + wayEta(wait) + ' until launch');
      break;
    }
    if (C.orders) notes.push(orderWhen(C, C.orders) || orderHold(C, C.orders));
    return notes.filter(Boolean).join(' · ');
  }
  function refresh(force = false) {
    if (!current) return;
    if (!owned()) return close();
    if (!force && game.time < nextUpdate) return;
    nextUpdate = game.time + 0.5;
    const C = current, list = myCountries(), other = list.find(c => c !== C && c.supplyPlan?.hub), inc = incomingTo(C);
    const opts = list.map(c => `<option value="${c.id}">${esc(countryWorld(c).name)} · ${esc(c.full)}${c.supplyPlan?.hub ? ' ★' : ''}</option>`).join('');
    if (country.dataset.options !== opts) {
      country.innerHTML = opts; country.dataset.options = opts;
    }
    country.value = String(C.id);
    setHudText($('supply-hub-note'), 'Pulls spare goods up to storage capacity.' + (other ? ' Replaces ' + other.full + '.' : ' One hub per empire.'));
    const held = [];
    for (const r of CARGO_RES) {
      setHudText($('sp-stock-' + r), fmtNum(Math.floor(C.res[r] || 0)) + ' / ' + fmtNum(Math.floor(storeOf(C, r))));
      setHudText($('sp-in-' + r), inc[r] ? '+' + fmtNum(inc[r]) : '—');
      setHudText($('sp-order-' + r), orderOf(C, r) ? fmtNum(Math.ceil(orderOf(C, r))) : '—');
      if (heldOf(C, r) >= 1) held.push(fmtNum(Math.floor(heldOf(C, r))) + ' ' + resWord(r));
    }
    setHudHTML($('supply-route'), routes(C), false);
    $('supply-route').classList.toggle('offline', !carriers(C).length);
    $('supply-outstanding').hidden = !C.orders;
    setHudText($('supply-clear'), CARGO_RES.some(r => orderOf(C, r)) ? 'Cancel orders & release stock' : 'Release held stock');
    setHudText($('supply-holds'), (held.length ? 'Held for orders · ' + held.join(', ') + '. ' : '') + (CARGO_RES.some(r => orderOf(C, r)) ? 'Shipments in transit still arrive.' : 'Release to allow exports.'));
  }
  for (const ev of ['keydown', 'keypress', 'keyup']) panel.addEventListener(ev, e => {
    e.stopPropagation();
    if (ev === 'keydown' && e.key === 'Escape') { e.preventDefault(); close(); }
  });
  panel.addEventListener('cancel', e => { e.preventDefault(); close(); });
  panel.addEventListener('click', e => { if (e.target === panel) close(); });
  $('supply-close').addEventListener('click', close);
  $('supply-cancel').addEventListener('click', close);
  form.addEventListener('input', e => { if (e.target !== country) dirty = true; });
  country.addEventListener('change', () => {
    const C = game.countries[+country.value];
    if (C?.alive && C.player === ME && (!dirty || confirm('Discard unsaved supply changes for ' + current.short + '?'))) select(C);
    else country.value = String(current.id);
  });
  for (const [id, share] of [['supply-half', 0.5], ['supply-full', 1]]) $(id).addEventListener('click', () => {
    for (const r of CARGO_RES) input('targets', r).value = Math.min(CFG.orderMax, Math.floor(storeOf(current, r) * share));
    dirty = true;
  });
  $('supply-auto').addEventListener('click', () => { fill(); dirty = true; });
  $('supply-clear').addEventListener('click', () => {
    if (!owned()) return close();
    act({ t: 'clearOrders', c: current.id });
    refresh(true);
  });
  form.addEventListener('submit', e => {
    e.preventDefault();
    if (!owned()) return close();
    const cmd = { t: 'supply', id: current.id, hub: hub.checked };
    for (const field in fields) {
      cmd[field] = {};
      for (const r of CARGO_RES) {
        const n = Number(input(field, r).value);
        if (!Number.isSafeInteger(n) || n < 0 || n > CFG.orderMax) return;
        if (n) cmd[field][r] = n;
      }
    }
    close();
    act(cmd);
  });
  return { open, refresh };
}
