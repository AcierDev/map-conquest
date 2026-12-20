'use strict';
// The catalog page. Everything it shows is in data.js, which catalog/build.js makes from the game.
const C = window.CATALOG, $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const amount = v => v && typeof v === 'object' ? Object.entries(v).map(([k, n]) => `${n} ${k === 'helium' ? 'helium-3' : k}`).join(', ') : String(v);
const codes = list => list.map(x => `<code>${esc(x)}</code>`).join(', ');
const onMoon = l => /^moon/i.test(l.name || l[1]) || /^(dock|warship|extractor|helium)/.test(l.name || l[1]);
// functions, under the file of prototype/ each is in
const functions = names => [...new Set(names.map(n => C.where[n]))].map(f => `prototype/${f}: ${codes(names.filter(n => C.where[n] === f))}`).join('<br>');
let group = 'All';

// ---------- landmarks the game paints by code: its own painters, copied from the game into data.js ----------
const paintLive = (() => {
  const make = new Function('CFG', 'document', C.painting)(C.paintCfg, document);
  return name => {                                  // a copy, because WARSHIP paints into one shared canvas
    const from = make[name](), c = document.createElement('canvas');
    c.width = from.width; c.height = from.height; c.getContext('2d').drawImage(from, 0, 0);
    return c;
  };
})();
function fillLive(root) {
  for (const el of root.querySelectorAll('[data-live]')) {
    try { el.append(paintLive(el.dataset.live)); } catch (e) { console.error(`Can't paint ${el.dataset.live}:`, e); el.textContent = 'Can\'t show this one'; }
  }
}

// ---------- the list ----------
const picture = l => l.svg || `<img src="../${esc(l.file)}" alt="" loading="lazy">`;
const pic = (l, inner) => `<div class="pic${onMoon(l) ? ' moon' : ''}"${inner === undefined ? ` data-live="${esc(l[1])}"` : ''}>${inner || ''}</div>`;
function face(e) {
  if (e.looks.length) return pic(e.looks[0], picture(e.looks[0]));
  if (e.live.length) return pic(e.live[0]);
  return `<div class="pic"><div class="turn" style="animation:none;background-image:url(../${esc(e.fx[0].file)})"></div></div>`;
}
const count = e => e.looks.length + e.angles.length + e.fx.length + e.live.length;
const words = e => [e.id, e.name, e.group, e.about, e.note, ...[...e.looks, ...e.angles, ...e.fx].flatMap(l => [l.label, l.name]), ...e.live.map(l => l[0]), ...e.draw, ...e.code,
  ...e.settings.map(s => s.key), ...(e.table ? e.table.rows.map(r => r.name) : [])].join(' ').toLowerCase();
const index = new Map(C.entries.map(e => [e, words(e)]));

const setting = s => `<div class="setting"><b>${esc(s.key)}</b>${s.about ? `<p>${esc(s.about)}</p>` : ''}<div><code>${esc(s.value)}</code></div></div>`;
function renderList() {
  const find = $('search').value.toLowerCase().split(/\s+/).filter(Boolean), hit = text => find.every(w => text.includes(w));
  let html = '';
  for (const g of C.groups) {
    if (group !== 'All' && group !== g) continue;
    const es = C.entries.filter(e => e.group === g && hit(index.get(e)));
    if (es.length) html += `<h2>${g}</h2><div class="grid">${es.map(e => `<button class="card" data-id="${e.id}">${face(e)}<b>${esc(e.name)}</b><small>${count(e)} ${count(e) === 1 ? 'look' : 'looks'}</small></button>`).join('')}</div>`;
  }
  if (group === 'Settings' || (group === 'All' && find.length)) {
    const ss = C.settings.filter(s => hit(`${s.key} ${s.about} ${s.value}`.toLowerCase()));
    if (ss.length) html += `<h2>Settings</h2>${ss.map(setting).join('')}`;
  }
  $('list').innerHTML = html || '<p class="none">Nothing matches. Try a shorter word, or pick All.</p>';
  fillLive($('list'));
}
function renderGroups() {
  $('groups').innerHTML = ['All', ...C.groups, 'Settings'].map(g => `<button aria-pressed="${g === group}">${g}</button>`).join('');
}

// ---------- one item ----------
const caption = l => `<figcaption>${esc(l.label)}<code>${esc(l.svg ? l.name + ' (drawn)' : l.file.split('/').pop())}</code></figcaption>`;
function levels(t) {
  const keys = [...new Set(t.rows.flatMap(Object.keys))].filter(k => k !== 'name');
  const cell = v => v === undefined || v === null ? '' : v === true ? 'yes' : amount(v);
  return `<h3>Levels</h3><div class="scroll"><table><tr><th>name</th>${keys.map(k => `<th>${esc(k)}</th>`).join('')}</tr>
    ${t.rows.map(r => `<tr><td>${esc(r.name)}</td>${keys.map(k => `<td>${esc(cell(r[k]))}</td>`).join('')}</tr>`).join('')}</table></div>`;
}
function open(e) {
  const scripts = [...new Set([...e.looks, ...e.angles, ...e.fx].map(l => l.madeBy).filter(Boolean))];
  const byHand = e.looks.filter(l => l.file && !l.madeBy).map(l => l.name + '.png');
  const rows = [['Defined in', e.define && `prototype/items.js: ${codes([e.define])}`], ['Drawn by', functions(e.draw)], ['Rules in', functions(e.code)],
    ['Pictures made by', codes(scripts)], ['No script makes', codes(byHand)]].filter(r => r[1]);
  $('detail').innerHTML = `<div class="top"><h2 id="dname">${esc(e.name)}</h2><button data-close>Close</button></div><div class="body">
    <p>${esc(e.about)}</p>${e.note ? `<p class="note">${esc(e.note)}</p>` : ''}
    ${e.live.length ? `<h3>Painted by code</h3><div class="looks wide">${e.live.map(l => `<figure>${pic(l)}<figcaption>${esc(l[0])}</figcaption></figure>`).join('')}</div>` : ''}
    ${e.looks.length ? `<h3>Looks</h3><div class="looks">${e.looks.map(l => `<figure>${pic(l, picture(l))}${caption(l)}</figure>`).join('')}</div>` : ''}
    ${e.angles.length ? `<h3>Turning on the map</h3><div class="looks">${e.angles.map(a => `<figure><div class="pic${a.name === 'crawler' ? ' moon' : ''}"><div class="turn" style="--n:${a.frames};background-image:url(../${esc(a.file)})"></div></div>${caption(a)}</figure>`).join('')}</div>` : ''}
    ${e.fx.length ? `<h3>Frames</h3>${e.fx.map(f => `<figure class="strip"><div class="pic"><img src="../${esc(f.file)}" alt=""></div>${caption(f)}</figure>`).join('')}` : ''}
    ${e.facts.length ? `<h3>In the game</h3><dl>${e.facts.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(amount(v))}</dd>`).join('')}</dl>` : ''}
    ${e.table ? levels(e.table) : ''}
    ${e.settings.length ? `<h3>Settings</h3>${e.settings.map(s => setting({ ...s, about: (C.settings.find(x => x.key === s.key) || {}).about })).join('')}` : ''}
    <h3>Where to edit</h3><dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl></div>`;
  fillLive($('detail'));
  if (!$('detail').open) $('detail').showModal();
  $('detail').scrollTop = 0;
}

// ---------- events: the address holds the open item (#fusion), so it can be shared and Back closes it ----------
function route() {
  const e = C.entries.find(x => x.id === location.hash.slice(1));
  if (e) open(e); else if ($('detail').open) $('detail').close();
}
$('groups').addEventListener('click', ev => { const b = ev.target.closest('button'); if (b) { group = b.textContent; renderGroups(); renderList(); scrollTo(0, 0); } });
$('search').addEventListener('input', () => { if (group !== 'All' && $('search').value) { group = 'All'; renderGroups(); } renderList(); });
$('list').addEventListener('click', ev => { const b = ev.target.closest('[data-id]'); if (b) location.hash = b.dataset.id; });
$('detail').addEventListener('click', ev => { if (ev.target === $('detail') || ev.target.closest('[data-close]')) $('detail').close(); });
$('detail').addEventListener('close', () => { if (location.hash) history.replaceState(null, '', location.pathname + location.search); });
addEventListener('hashchange', route);
renderGroups(); renderList(); route();
