'use strict';
/*
 * The panels around the map: an open building's card, the build bar and menu, the tech tree, messages, tips, the top
 * bar and the tooltip.
 */

// The hover card for a building: what it is and what it's doing right now. [html, bad]
function buildingCard(b) {
  const def = CFG.buildings[b.type], c = owner[b.i] ? game.countries[countryOf[b.i]] : null;
  const rows = [`<div class="t">${def.name}</div>`], line = (cls, s) => rows.push(`<div class="${cls}">${s}</div>`);
  let bad = false;
  const verb = def.doing;
  if (verb) {
    const tiles = DEP_TYPES.filter(k => b.work && b.work[k]).map(k => `${b.work[k]} ${k}`).join(', ');
    if (!tiles) { line('r', 'Nothing in reach to work'); bad = true; }
    else {
      line('d', `${verb} ${tiles} tile${tiles === '1 forest' || tiles === '1 stone' || tiles === '1 iron' ? '' : 's'}`);
      const out = outputOf(b);
      for (const r in out) {
        const full = isFull(c, r);
        line(full ? 'r' : 'g', full ? `${r}: storage full, nothing coming in` : `+${out[r].toFixed(2)} ${r} / sec`);
        if (full) bad = true;
      }
      if (c && def.workers) {
        if (c.staff < 0.999) { line('r', `Short of people: working at ${Math.round(c.staff * 100)}%`); bad = true; }
        else line('d', `${siteWorkers(b)} of ${c.short}'s people at work here`);
      }
      if (c && POWERED(b.type)) {
        if (satOf(b, c) < 0.999) { line('r', `${lowPowerText(lowPowerOf(b, c) || { have: machineMW(b) * satOf(b, c), need: machineMW(b) })}: running at ${pctShort(satOf(b, c))}%`); bad = true; }
        else line('d', `Fully powered · ${machineMW(b)} MW`);
      }
    }
  } else if (b.type === 'burner' && c && c.mw) {
    const per = c.pw.burners ? c.mw.burn / c.pw.burners : 0, load = per / CFG.power.burnerWood;
    if (per > 0.001) {
      line('g', `Burning ${per.toFixed(2)} wood / sec for ${(load * def.gen).toFixed(1)} MW`);
      line('d', `Running at ${Math.round(load * 100)}%`);
    } else if (c.res.wood < 1 && c.mw.need > c.mw.gen) { line('r', 'Out of wood: the fire is out'); bad = true; }
    else line('d', 'Idle: nothing needs its power right now');
  } else if (b.type === 'charcoal' && c && c.mw) {
    const per = c.pw.charcoals ? (c.mw.burnC || 0) / c.pw.charcoals : 0, load = per / CFG.power.charcoalWood;
    if (per > 0.001) {
      line('g', `Burning ${per.toFixed(2)} wood / sec for ${fmtNum(load * def.gen)} MW`);
      line('d', `Running at ${Math.round(load * 100)}%`);
    } else if (c.res.wood < 1 && c.mw.need > c.mw.gen) { line('r', 'Out of wood: the kilns are out'); bad = true; }
    else line('d', 'Idle: nothing needs its power right now');
  } else if (b.type === 'solar') line('g', `Making ${genOn('solar', worldOf(b.i))} MW from the sun, for free`);
  else if (def.desc) line('d', descOf(b.type).split('. ')[0] + '.');
  return [rows.join(''), bad];
}
// ?smoke (or ?smoke=30): a slider in the corner to try lengths of the charcoal plants' smoke live. Drawing only, this
// screen only, until reload: to keep a length, write it into CFG.charcoalSmoke.length in config.js.
function smokeTuner(start) {
  if (start >= 3) CFG.charcoalSmoke.length = Math.min(120, start);
  const box = document.createElement('label');
  box.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:50;display:flex;gap:8px;align-items:center;padding:6px 10px;border-radius:8px;background:rgba(15,18,24,0.88);color:#f2d98a;font:600 13px sans-serif';
  const say = document.createElement('span'), r = document.createElement('input');
  r.type = 'range'; r.min = 3; r.max = 120; r.step = 1; r.value = CFG.charcoalSmoke.length; r.style.width = '160px';
  const show = () => { say.textContent = `Smoke ${CFG.charcoalSmoke.length} tiles`; };
  r.oninput = () => { CFG.charcoalSmoke.length = +r.value; show(); };
  show(); box.append(say, r); document.body.appendChild(box);
}
// wood a second one wood burner or charcoal plant of country c burns now (undefined for any other plant)
function woodBurnOf(type, c) {
  const M = c.mw || {};
  if (type === 'burner') return c.pw.burners ? (M.burn || 0) / c.pw.burners : 0;
  if (type === 'charcoal') return c.pw.charcoals ? (M.burnC || 0) / c.pw.charcoals : 0;
  return undefined;
}
// open (or close, with null) a card
let cityPage = 'Homes';
function inspect(o) {
  if (inspected !== o) cityPage = 'Homes';
  if (o && o.rival && o !== inspected) { o.wasAt = undefined; o.sentAt = 0; o.calmUntil = 0; }   // (a rival's card starts fresh)
  inspected = kindOf(o) === 'flight' ? null : o;   // a warship has its own readout while you fly it
  if (inspected && logOpen) toggleLog(false);      // a card and the Messages history never stay open together
  updateInspect();
  if (inspected && phoneUI()) keepAboveCard(inspected);
}
// phones: the card covers the bottom of the screen; if what you tapped is under it, slide the map up so it shows above the card
function keepAboveCard(o, top = $('inspect').getBoundingClientRect().top) {   // (top: or above a tip sitting on the card)
  const p = Number.isInteger(o.i) ? [o.i % W + 0.5, ((o.i / W) | 0) + 0.5] : Number.isFinite(o.x) && Number.isFinite(o.y) ? [o.x, o.y] : null;
  if (!p) return;
  const [sx, sy] = toScreen(p[0], p[1]);
  if (sideUI()) {                                  // (sideways the card is at the left: slide the map right)
    const r = $('inspect').getBoundingClientRect();
    if (sx < r.right + 30 && sy > r.top - 30) flyCam(cam.x + (sx - (r.right + cw) / 2) / cam.zoom, cam.y, cam.zoom, 0.35);
    return;
  }
  if (sy < top - 30) return;
  const want = ($('topbar').offsetHeight + top) / 2;   // halfway between the top bar and the card
  flyCam(cam.x, cam.y + (sy - want) / cam.zoom, cam.zoom, 0.35);
}
const resWord = r => (r === 'helium' ? 'helium-3' : r);   // a resource as players read it
const secs = s => s >= 60 ? `${Math.floor(s / 60)}m ${Math.round(s % 60)}s` : `${Math.ceil(s)}s`;
const listRes = (o, keys = ['wood', 'stone', 'iron', 'people']) => keys.filter(r => (o[r] || 0) >= 1).map(r => `${Math.floor(o[r])} ${r}`).join(' · ');
// a big number for the top bar, short enough for its box: 16.9k from `from` up
const BAR_FULL = TOUCH ? 10000 : 1e5;                 // (what you hold is spelled out up to here: a phone's bar has no room for 99,999)
const barNum = (n, from = 10000) => n >= from ? (Math.floor(n / 100) / 10).toFixed(1) + 'k' : fmtNum(n);
// The card: everything there is to know about the thing you clicked, refreshed ten times a second.
// Each builder fills `rows` and returns [title, icon, subtitle].
function updateInspect() {
  const el = $('inspect');
  if (!el) return;
  const o = inspected;
  // (a building whose land was just lost, say to a nuke, has no country to show: close its card)
  if (!o || !stillThere(o) || (kindOf(o) === 'building' && !o.rival && !countryAt(o.i))) { inspected = null; el.classList.remove('open'); return; }
  const rows = [];
  const row = (k, v, cls = '') => rows.push(`<div class="ir"><span>${k}</span><b class="${cls}">${v}</b></div>`);
  const bar = (f, cls = '') => rows.push(`<div class="ibar ${cls}"><i style="width:${(clamp(f, 0, 1) * 100).toFixed(1)}%"></i></div>`);
  const note = (s, cls = 'd') => rows.push(`<div class="in ${cls}">${s}</div>`);
  const sep = () => rows.push('<div class="isep"></div>');
  const button = (label, act, ok = true, n = '') => rows.push(`<button class="ibtn" data-act="${act}" data-n="${n}"${ok ? '' : ' disabled'}>${label}</button>`);
  const hero = (k, v, cls = '', side = '') => rows.push(`<div class="ihero"><span>${k}</span><b class="${cls}">${v}</b>${side ? `<em>${side}</em>` : ''}</div>`);
  const warn = s => rows.push(`<div class="iwarn">${s}</div>`);
  const raw = h => rows.push(h);
  const ui = { row, bar, note, sep, button, hero, warn, raw };
  const kind = kindOf(o);
  if (el.classList.contains('rival') !== (kind === 'rival')) el.classList.toggle('rival', kind === 'rival');
  const [title, icon, sub] = kind === 'rival' ? cardRival(o, ui) : kind === 'exp' ? cardExpedition(o, ui) : kind === 'link' ? cardLink(o, ui) : kind === 'bridge' ? cardBridge(o, ui) : kind === 'wall' ? cardWall(o, ui) : cardBuilding(o, ui);
  const key = `${kind}:${o.i ?? ''}:${icon}`;
  if (el.dataset.key !== key) {                    // something new (or a settlement that levelled up): redo the icon
    el.dataset.key = key;
    el.querySelector('.iicon').innerHTML = SVG[icon] || '';
    el.classList.remove('more');                   // (phones: a new card starts short)
  }
  el.querySelector('.it').textContent = title;
  el.querySelector('.isub').textContent = sub;
  // phones: the short card (numbers in a line, one main button); the full card below opens with (i)
  const cc = phoneUI() ? compactCard(o) : null;
  if (el.classList.contains('compact') !== !!cc) el.classList.toggle('compact', !!cc);
  if (cc) {
    const ist = el.querySelector('.istats'), iac = el.querySelector('.iact');
    if (ist.dataset.html !== cc.stats) { ist.innerHTML = cc.stats; ist.dataset.html = cc.stats; }
    if (iac.dataset.html !== cc.btn) { patchHTML(iac, cc.btn); iac.dataset.html = cc.btn; }
    const inf = el.querySelector('.iinfo'), on = el.classList.contains('more');
    if (inf.classList.contains('on') !== on) inf.classList.toggle('on', on);
  }
  const body = rows.join(''), ib = el.querySelector('.ibody');
  if (ib.dataset.html !== body) {                 // only touch the page when something changed
    patchHTML(ib, body); ib.dataset.html = body;
    const mb = el.querySelector('.imore'), extra = !!ib.querySelector('.ichips, .upg-h, .upg-gain, .in, .idet');
    if (mb.hidden !== !extra) mb.hidden = !extra;
  }
  const ml = el.classList.contains('more') ? 'Less' : 'Details';
  if (el.querySelector('.imore').textContent !== ml) el.querySelector('.imore').textContent = ml;
  el.classList.add('open');
}
// Put new HTML into a card in place: elements that are still there stay the same elements, only their changed
// text and attributes are rewritten. (Rewriting innerHTML swapped the button under your mouse or finger for a new
// one several times a second as the numbers ticked: its hover glow and pressed look restarted, so it blinked.)
function patchHTML(el, html) {
  const t = document.createElement('template');
  t.innerHTML = html;
  patchKids(el, t.content);
}
function patchKids(a, b) {
  const an = [...a.childNodes], bn = [...b.childNodes];
  bn.forEach((y, k) => {
    const x = an[k];
    if (!x) return a.appendChild(y);
    if (x.nodeType !== y.nodeType || x.nodeName !== y.nodeName) return a.replaceChild(y, x);
    if (x.nodeType !== 1) { if (x.nodeValue !== y.nodeValue) x.nodeValue = y.nodeValue; return; }
    for (const at of [...x.attributes]) if (!y.hasAttribute(at.name)) x.removeAttribute(at.name);
    for (const at of y.attributes) if (x.getAttribute(at.name) !== at.value) x.setAttribute(at.name, at.value);
    patchKids(x, y);
  });
  for (let k = an.length - 1; k >= bn.length; k--) a.removeChild(an[k]);
}
// a rival's card: another player, with Offer truce or Break truce
const RIVALS = {};
const rivalObj = s => RIVALS[s] || (RIVALS[s] = { rival: s });
SVG.truce = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-15 -15 30 30" width="64" height="64"><path d="M0 -11 L9 -7.5 V0 Q8.5 7.5 0 12 Q-8.5 7.5 -9 0 V-7.5 Z" fill="#3fae5a" stroke="#1d5a2c" stroke-width="1.8" stroke-linejoin="round"/><path d="M-4 0.5 L-1 3.8 L4.5 -3" fill="none" stroke="#eafbe9" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
SVG.trucebroken = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-15 -15 30 30" width="64" height="64"><defs><clipPath id="tbL"><path d="M-14 -14 H0.5 L-1.5 -6 L1.5 -1 L-1 4 L1 14 H-14 Z"/></clipPath><clipPath id="tbR"><path d="M14 -14 H0.5 L-1.5 -6 L1.5 -1 L-1 4 L1 14 H14 Z"/></clipPath></defs><g transform="translate(-2 0.5) rotate(-8)"><path clip-path="url(#tbL)" d="M0 -11 L9 -7.5 V0 Q8.5 7.5 0 12 Q-8.5 7.5 -9 0 V-7.5 Z" fill="#d9453a" stroke="#6e1a14" stroke-width="1.8" stroke-linejoin="round"/></g><g transform="translate(2 -0.5) rotate(8)"><path clip-path="url(#tbR)" d="M0 -11 L9 -7.5 V0 Q8.5 7.5 0 12 Q-8.5 7.5 -9 0 V-7.5 Z" fill="#d9453a" stroke="#6e1a14" stroke-width="1.8" stroke-linejoin="round"/></g></svg>`;
function cardRival(o, ui) {
  const phone = phoneUI();
  // phones: one line of numbers and small buttons side by side, instead of a row each and full-width slabs
  let line = null, btns = null, after = null;
  const note = phone ? (t, cls = 'd') => after.push(`<div class="in ${cls}">${t}</div>`) : ui.note;
  const warn = phone ? t => line.push(`<span class="r">${t}</span>`) : ui.warn;
  const row = phone ? (k, v, cls = '') => line.push(`<span class="${cls}">${k === 'People' ? `${v} people` : k === 'Strength' ? v : `${k} ${v}`}</span>`) : ui.row;
  const hero = phone ? (k, v, cls = '') => line.push(`<b class="${cls}">${v}</b>`) : ui.hero;
  const button = phone ? (label, act, ok = true) => btns.push(`<button class="ibtn" data-act="${act}"${ok ? '' : ' disabled'}>${label}</button>`) : ui.button;
  if (phone) { line = []; btns = []; after = []; }
  const r = cardRivalRows(o, { row, note, button, warn, hero });
  if (phone) ui.raw(`<div class="rv-line">${line.join('<i>·</i>')}</div><div class="rv-btns">${btns.join('')}</div>${after.join('')}`);
  return r;
}
function cardRivalRows(o, { row, note, button, warn, hero }) {
  const s = o.rival, me = 'p' + ME;
  const name = playerName(+s.slice(1)), at = inTruce(me, s);
  const ys = strengthOf(me), ts = strengthOf(s);
  const broke = !at && game.truceBroken[tkey(me, s)];
  const war = !at && !!game.pwar[tkey(me, s)];
  hero('Status', at ? 'Truce' : broke ? 'Truce broken' : war ? 'At war' : 'Rival', at ? 'g' : broke || war ? 'r' : '');
  if (broke) row('Broken by', broke === me ? 'you' : Cap(sideName(broke)), 'r');
  row('People', fmtNum(myCountries(+s.slice(1)).reduce((a, c) => a + c.people, 0)));
  { const cap = capitalOf(+s.slice(1)); if (cap) row('Capital', `★ ${capitalName(cap)}, ${cityName(cap)}`); }
  row('Strength', `you ${fmtNum(ys)} · them ${fmtNum(ts)}`, ys >= ts ? 'g' : 'r');
  if (at) {
    note('Neither of you can attack the other while the truce holds.');
    // (just after you offered, Break truce lands where you pressed: wait a moment so a second tap can't break it)
    if (o.wasAt === false) o.calmUntil = performance.now() + 1500;
    button('Break truce', 'untruce', performance.now() >= (o.calmUntil || 0));
  } else {
    const threat = (game.bots || []).find(B => B.pid === +s.slice(1))?.warn;
    if (!war && threat?.k === ME) {
      const secsLeft = Math.max(0, Math.ceil(threat.at + WAR.warnSec - game.time));
      warn(`${threat.why === 'coalition' ? 'Coalition attack' : 'Attack'} in ${secsLeft} s`);
      if (threat.why === 'coalition') note('Your recent conquests united smaller neighbours. A truce takes this rival out of the attack.');
    }
    const ask = game.offers.find(q => q.from === ME && 'p' + q.to === s), wait = (game.truceCool[me + '>' + s] || 0) - game.time;
    if (ask) warn(`Waiting for ${name} to answer: ${Math.ceil(ask.until - game.time)} s`);
    const sent = !ask && wait <= 0 && performance.now() - (o.sentAt || 0) < 2000;   // pressed, the answer not back yet
    button(ask ? 'Truce offered' : wait > 0 ? `Offer truce (wait ${Math.ceil(wait)} s)` : sent ? 'Offering truce…' : 'Offer truce', 'truce', !ask && wait <= 0 && !sent);
    if (!war) button('Declare war', 'war');
    else if (war) note('At war: your mortars fire at their weapons and cities in range, and theirs at yours.');
    const T = CFG.truce, mins = v => v % 60 ? `${v} seconds` : `${v / 60} minute${v === 60 ? '' : 's'}`;
    note(`${name} gets ${T.answerSec} seconds to say yes or no. After a no, wait ${mins(T.coolSec)} to ask again.`);
  }
  o.wasAt = at;
  return [Cap(name), at ? 'truce' : broke ? 'trucebroken' : 'truce', 'Player'];
}
// a truce offer from another player: Accept / Decline, small at the side of the screen it was made to (and in Messages)
let truceAsked = '', truceDone = '';
function truceAskUI() {
  const o = game.offers.find(q => q.to === ME);
  let el = $('truce-ask');
  if (el && el.classList.contains('done')) return;  // (answered: it stays a moment to say so, and to catch a second tap)
  if (!o || truceDone === o.from + '@' + o.until) { if (el) el.remove(); return; }
  if (!el) {
    el = document.createElement('div'); el.id = 'truce-ask'; el.className = 'tmsg alert urgent show';
    el.innerHTML = '<span class="ti">⚔</span><div class="ta-in"><div class="ta-t"></div><div class="ta-bar"><i></i></div><div class="ta-b"><button class="ibtn ta-yes">Accept</button><button class="ibtn ta-no">Decline</button></div></div>';
    $('toast').prepend(el);
    const k = o.from + '@' + o.until;
    if (truceAsked !== k) { truceAsked = k; logMsg(`${playerName(o.from)} offers you a truce`, 'alert', { cat: 'war', offer: o.from }); }
    // answered once, on the press (or Enter): the buttons go, it says what you chose, and it fades out a moment later.
    // Until then it still covers its spot, so a quick second tap lands on it, never on the map underneath.
    const answer = yes => e => {
      e.preventDefault(); e.stopPropagation();
      if (el.classList.contains('done')) return;
      const q = game.offers.find(x => x.to === ME);
      if (q) { act({ t: 'truceAns', from: q.from, yes }); truceDone = q.from + '@' + q.until; }
      el.style.minHeight = el.offsetHeight + 'px';  // (same size: the spot the buttons were on stays covered)
      el.classList.add('done'); el.classList.remove('urgent');
      el.querySelector('.ta-t').textContent = !q ? 'That truce offer has ended' : yes ? `Truce accepted with ${playerName(q.from)}` : `You turned down ${playerName(q.from)}'s truce`;
      el.querySelector('.ta-b').remove(); el.querySelector('.ta-bar').remove();
      setTimeout(() => { el.style.opacity = '0'; }, 700);
      setTimeout(() => el.remove(), 1000);
    };
    for (const [b, yes] of [['.ta-yes', true], ['.ta-no', false]]) {
      el.querySelector(b).addEventListener('pointerdown', answer(yes));
      el.querySelector(b).addEventListener('click', answer(yes));   // (keyboard; after a press it's already gone)
    }
    el.addEventListener('pointerdown', e => e.stopPropagation());   // (a tap on the card itself is the card's, not the map's)
  }
  const left = Math.max(0, o.until - game.time), t = `${playerName(o.from)} offers you a truce (${Math.ceil(left)} s)`;
  const tt = el.querySelector('.ta-t');
  if (tt.textContent !== t) tt.textContent = t;
  el.querySelector('.ta-bar i').style.width = (left / CFG.truce.answerSec * 100).toFixed(1) + '%';
}
// reloading weapons: ready, or how long until they are, with a bar
function reloadRows(b, { row, bar }) {
  const left = (b.ready || 0) - game.time;
  if (left > 0.05 && b.rd) { row('Status', `Reloading · ${left.toFixed(1)}s`, 'r'); bar(1 - left / b.rd, 'gold'); }
  else row('Status', 'Loaded', 'g');
}
// A city's power badge: green Powered (its whole power boost), yellow Low power (part of it), red No power (only its
// base homes). `cls`: g, y or r
function powerState(powered, maxPow) {
  const f = maxPow > 0 ? clamp(powered / maxPow, 0, 1) : 1;
  return maxPow - powered <= 0.5 ? { text: 'Powered', cls: 'g', f } : f > 0.01 ? { text: `Low power · ${Math.round(f * 100)}%`, cls: 'y', f } : { text: 'No power', cls: 'r', f };
}
// A city's people bar: it runs from 0 to the most the city can hold with full power. The base homes are the first part;
// past the tick is the power boost, and whatever of it the city has no power for is hatched off. People in base
// homes are green, people in powered homes blue.
function popBar(pop, unp, powered, maxPow) {
  const top = unp + maxPow, pc = v => (top > 0 ? clamp(v / top, 0, 1) * 100 : 0).toFixed(1) + '%';
  if (maxPow <= 0.5) return `<div class="ibar pop"><i style="width:${pc(pop)}"></i></div>`;
  const split = pop > unp ? (unp / pop * 100).toFixed(1) + '%' : '100%';
  return `<div class="ibar pop boost"><b style="left:${pc(unp)}"></b><i style="width:${pc(pop)};--split:${split}"></i>` +
    (maxPow - powered > 0.5 ? `<s style="left:${pc(unp + powered)}"></s>` : '') + `<u style="left:${pc(unp)}"></u></div>`;
}
// A city's Upgrade panel: the next level and the homes it adds, the cost as chips (green: you have it, red: short)
// and the button. Short of something, the button still works: it asks your other countries to ship it.
function upgradePanel(b, c) {
  const lvl = cityLevel(b), step = upgradeStep(lvl, b.i), S = CFG.settlement;
  const ic = l => SVG[settleSprite(b, l - 1)] || '';
  if (!step) return `<div class="upg max"><div class="upg-lv">${ic(lvl)}<span>${levelName(lvl, b.i)}</span></div><div class="upg-maxt">As big as a city gets</div></div>`;
  const miss = missingFor(step.cost, c);
  const chips = Object.entries(step.cost).filter(([, n]) => n > 0).map(([r, n]) => {
    const have = Math.floor(c.res[r] || 0);
    return `<span class="uc ${have >= n ? 'ok' : 'no'}" title="${r === 'helium' ? 'helium-3' : r}">${SVG[RES_ICON[r]] || ''}<b>${fmtNum(n)}</b><i>${r === 'helium' ? 'helium-3' : r}</i></span>`;   // just the price (red: you haven't got it)
  }).join('');
  // (it must have its power first, so all its homes are lit: one number says it. A bigger city uses its power better)
  const homesPer = l => poweredHousing(l, b.i) > 0 ? Math.round(levelPerMW(l, b.i)) : 0, perMW = homesPer(lvl + 1), was = homesPer(lvl);
  const next = `<div class="upg-n">${ic(lvl + 1)}<div><b>${levelName(lvl + 1, b.i)}</b><span>+${fmtNum(step.add)} homes</span><span class="pw">uses ${fmtMW(step.mw)} MW more</span>${perMW > was ? `<span class="eff">${perMW} people a MW${was ? ` (was ${was})` : ''}</span>` : ''}</div></div>`;
  if (step.lock) return `<div class="upg">
    ${next}
    <div class="upg-maxt">🔒 ${step.lock}</div>
  </div>`;
  if (step.power) return `<div class="upg">
    ${next}
    <div class="upg-cost">${chips}</div>
    <button class="upg-go" disabled>${powerLack(step.power)}</button>
  </div>`;
  const label = miss ? `Need ${fmtNum(Math.ceil(step.cost[miss] - (c.res[miss] || 0)))} more ${miss} · ask your empire` : 'Upgrade';
  return `<div class="upg${miss ? '' : ' ready'}">
    ${next}
    <div class="upg-cost">${chips}</div>
    <button class="upg-go" data-act="upgrade">${label}</button>
  </div>`;
}
// A turret's Upgrade panel, dressed like a city's: this level → the next, what it brings, the cost as chips and the button
const turretIcon = (b, l) => pictureFor('turret', worldAt(b.i), l ? 'far' : 'card', SVG, l);
function turretPanel(b, c) {
  const lvl = b.lvl || 0, L = turLv(b), nx = CFG.turret.levels[lvl + 1], lv = (l, to = '') => `<div class="upg-lv${to}">${SVG[turretIcon(b, l)] || ''}<span>${CFG.turret.levels[l].name}</span></div>`;
  if (!nx) return `<div class="upg max">${lv(lvl)}<div class="upg-maxt">As strong as a turret gets</div></div>`;
  const locked = peakOf(PID) < nx.unlock, miss = missingFor(nx.cost, c);
  const gains = [nx.stops ? 'No troops get past' : `Guns down ${Math.round(nx.pct * 100)}% a second`, `Ring: ${L.range} → ${nx.range} tiles`];
  const chips = Object.entries(nx.cost).map(([r, n]) => `<span class="uc ${Math.floor(c.res[r] || 0) >= n ? 'ok' : 'no'}">${SVG[RES_ICON[r]] || ''}<b>${fmtNum(n)}</b><i>${r}</i></span>`).join('');
  const label = miss ? `Need ${fmtNum(Math.ceil(nx.cost[miss] - (c.res[miss] || 0)))} more ${miss} · ask your empire` : `Upgrade to ${nx.name}`;
  return `<div class="upg${locked || miss ? '' : ' ready'}">
    <div class="upg-h">${lv(lvl)}<div class="upg-ar">➜</div>${lv(lvl + 1, ' to')}</div>
    <div class="upg-gain">${gains.map(g => `<span>${g}</span>`).join('')}</div>
    ${locked ? `<div class="upg-maxt">🔒 Unlocks at ${fmtNum(nx.unlock)} people</div>` : `<div class="upg-cost">${chips}</div>
    <button class="upg-go" data-act="upgrade">${label}</button>`}
  </div>`;
}
// how many soldiers a country's iron pays a turret to shoot, in round numbers
const ironShoots = (L, c) => +((c.res.iron || 0) / (L.iron ?? CFG.turret.iron)).toPrecision(2);
// how many hits are left before it falls, in mortar shells for a weapon (see WEAPONS.shell.weaponHits), and out of how many
function hitsLeft(b) {
  const hp = hpOf(b), per = isMilitary(b) ? Math.ceil(hp / CFG.weapons.shell.weaponHits) : 1;
  return { left: Math.ceil((hp - b.dmg) / per - 1e-6), of: Math.ceil(hp / per), what: isMilitary(b) ? 'mortar shells' : 'hits' };
}
// a vehicle's picture for the HUD: one frame of its angle skin (turned a little toward you), else its old sprite
const angIcons = {};
function angIcon(name) {
  const A = ANG[name];
  if (!A) return SVG[name] || '';
  if (!angIcons[name]) {
    const c = document.createElement('canvas'), k = Math.round(A.frames / 12) % A.frames;   // facing 30 degrees down-right
    c.width = c.height = A.n;
    c.getContext('2d').drawImage(A.img, k * A.n, 0, A.n, A.n, 0, 0, A.n, A.n);
    angIcons[name] = `<img src="${c.toDataURL()}" alt="">`;
  }
  return angIcons[name];
}
// Send pressed on station or port b: pick where it goes. Short of something: the rest of your empire is asked for it
function launchFrom(b) {
  const kind = b.type === 'port' ? 'boat' : 'truck', C = countryAt(b.i);
  if (missingFor(costAt(kind, b.i), C)) return act({ t: 'send', i: b.i, type: kind, to: b.i });
  if (crewFor(C, kind) < 2) return toast(`${C.short} has no free people to crew a ${kind}. Wait for it to grow`);
  openDest(kind, b);
}
// Send, on a station's or port's card, dressed like a city's Upgrade: from this depot to its vehicle, who goes and
// what they take, the cost, and the big button
function launchPanel(b, c) {
  const veh = b.type === 'station' ? 'truck' : 'boat', V = { ...CFG.buildings[veh], cost: costAt(veh, b.i) }, miss = missingFor(V.cost, c), crew = crewFor(c, veh);
  const chips = Object.entries(V.cost).filter(([, n]) => n > 0).map(([r, n]) => {
    const have = Math.floor(c.res[r] || 0);
    return `<span class="uc ${have >= n ? 'ok' : 'no'}" title="${r === 'helium' ? 'helium-3' : r}">${SVG[RES_ICON[r]] || ''}<b>${fmtNum(n)}</b><i>${r === 'helium' ? 'helium-3' : r}</i></span>`;   // just the price (red: you haven't got it)
  }).join('');
  const load = listRes(kitFor(c, V.cost), ['wood', 'stone', 'iron']), gains = crew >= 2 ? [`${crew} settlers`, ...(load ? [load] : [])] : [];
  const ready = !miss && crew >= 2;
  const label = miss ? `Need ${fmtNum(Math.ceil(V.cost[miss] - (c.res[miss] || 0)))} more ${miss} · ask your empire`
    : crew < 2 ? `No free people to crew a ${veh}` : `Send ${veh}`;
  return `<div class="upg launch${ready ? ' ready' : ''}">
    <div class="upg-h"><div class="upg-lv">${cardIcon(b.type, worldAt(b.i)) || ''}<span>${CFG.buildings[b.type].name}</span></div><div class="upg-ar">➜</div><div class="upg-lv to">${angIcon(veh)}<span>${V.name}</span></div></div>
    ${gains.length ? `<div class="upg-gain">${gains.map(g => `<span>${g}</span>`).join('')}</div>` : ''}
    <div class="upg-cost">${chips}</div>
    <button class="upg-go" data-act="launch">${label}</button>
  </div>`;
}
// ---------- a launch pad's card ----------
// What pad b's fuel is doing: how fast its own share of the ice drills fills it (a second), and how long until it is full.
function padFuel(b) {
  const c = countryAt(b.i), net = pipeNetOf(b.i), drills = net ? net.drills.length : 0, on = net ? net.pads.filter(p => !p.paused).length : 0;
  const rate = c && drills && on ? drills * CFG.buildings.drill.fuel * (c.sat ?? 1) / on : 0, left = CFG.rocket.tank - (b.rocket ? b.rocket.fuel : 0);
  return { drills, rate, share: clamp((b.rocket ? b.rocket.fuel : 0) / CFG.rocket.tank, 0, 1), wait: left <= 0.01 ? 0 : rate > 0 ? left / rate : Infinity };
}
// seconds until pad b's next shuttle leaves (Infinity: nothing will leave as things are)
function shuttleLeaves(b) {
  if (b.paused || !ferrying(b)) return Infinity;
  const home = game.links.filter(L => L.kind === 'rocket' && L.a === b.i).map(L => (L.dir > 0 ? L.t > 0 ? 2 - L.t : 0 : L.t) / linkSpeed(L));
  return Math.max(Math.min(...home), padFuel(b).wait);
}
// what holds pad b's supplies back, and what would help: [its look, the headline, what to do]
function shuttleHeld(b) {
  const F = padFuel(b), own = game.links.filter(L => L.kind === 'rocket' && L.a === b.i), C = countryAt(b.i);
  if (b.paused) return ['bad', 'This pad is paused', 'Resume it to send shuttles again.'];
  if (!ferrying(b)) return ['', 'No supplies are leaving', `This pad is set to New rockets. Switch it back to supply ${shuttleNames(b)}.`];
  if (!b.rocket) return ['bad', 'Waiting for iron', `A shuttle needs ${CFG.rocket.iron + CFG.rocket.ironReserve} iron in ${C.short} before it can fill up.`];
  if (!F.drills) return ['bad', 'No fuel, so nothing can leave', `Build ice drills on polar ice, within ${CFG.buildings.drill.reach} tiles of the pad's pipes.`];
  if (!(F.rate > 0)) return ['bad', 'No fuel, so nothing can leave', 'Its ice drills have no power.'];
  if (CFG.rocket.tank / F.rate > 2 / linkSpeed(own[0]) / own.length) return ['', 'Fuel is holding them back', `Build more ice drills in ${C.short} to send them more often. Another pad won't help yet.`];
  return ['good', 'Fuel to spare', 'Another launch pad, here or at the other end, adds a shuttle.'];
}
const heldBox = ([look, head, text]) => `<div class="held ${look}"><b>${head}</b>${text}</div>`;
const countOf = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
const inTime = s => s < Infinity ? s <= 0.5 ? 'now' : mmss(s) : 'Not yet';
function cardPad(b, c, { row, bar, note, button, raw }) {
  const R = CFG.rocket, V = CFG.vehicles.rocket, makes = makesFuel(worldOf(b.i)), F = padFuel(b), mine = isMine(b.i);
  const out = game.links.filter(L => L.kind === 'rocket' && L.a === b.i), into = game.links.filter(L => L.kind === 'rocket' && L.b === b.i), fer = ferrying(b);
  const big = (k, v) => raw(`<div class="ir big"><span>${k}</span><b>${v}</b></div>`);
  const tank = (G, where) => { bar(G.share, 'gold'); row(`${where} ${Math.floor(G.share * 100)}%`, countOf(G.drills, 'ice drill')); };
  if (out.length) {                                // it sends shuttles: what its fuel is for, when the next leaves, what holds it back
    const names = shuttleNames(b);
    if (mine) raw(`<div class="use"><span>Use this pad's fuel for</span><div class="seg"><button type="button" class="${fer ? 'on' : ''}" data-act="ferryon">Supplying ${esc(names)}</button><button type="button" class="${fer ? '' : 'on'}" data-act="ferryoff">New rockets</button></div></div>`);
    const n = padsShuttles(out[0].a, out[0].b).length;
    if (fer) big(`${countOf(Math.max(n, out.length), 'shuttle')}. Next leaves in`, inTime(shuttleLeaves(b)));
    else big('Rocket ready in', F.wait <= 0 && b.rocket ? 'Ready' : b.paused ? 'Paused' : inTime(F.wait));
    tank(F, 'Fuel tank');
    raw(heldBox(shuttleHeld(b)));
    if (!fer && mine) button('Send rocket', 'pad', canFly(b));
    if (mine && fer) shuttleButtons(b, button);
    note(`Shuttles to ${names} all fuel up here, and fly home free. Each carries up to ${fmtNum(V.cargo)} goods and ${V.people} people.`);
  } else {
    if (into.length) {                             // it takes shuttles in: they fuel at their own pad
      const homes = [...new Set(into.map(L => L.a))].map(buildingAt).filter(p => p && p.type === 'pad'), H = homes[0] && countryAt(homes[0].i);
      let soon = Infinity;
      for (const L of into) soon = Math.min(soon, (L.dir > 0 && L.t > 0 ? 1 - L.t : Infinity) / linkSpeed(L));
      if (soon === Infinity) for (const p of homes) soon = Math.min(soon, shuttleLeaves(p) + 1 / linkSpeed(into[0]));
      const n = padsShuttles(into[0].a, into[0].b).length;
      big(`${countOf(n, 'shuttle')}. Next lands in`, inTime(soon));
      if (homes[0]) { tank(padFuel(homes[0]), `Tank in ${H ? H.short : 'its home country'}`); raw(heldBox(shuttleHeld(homes[0]))); }
      note(`Shuttles fuel up in ${H ? H.short : 'their home country'}, so ${c.short} needs no ice to get supplies.${makes ? ' Ice drills here only fuel a new rocket of its own.' : ''}`);
    }
    if (!makes) {
      if (!into.length) raw(heldBox(['bad', 'No shuttle comes here', 'Open one of your launch pads on another world and send its shuttle here.']));
      note(NO_FUEL(worldOf(b.i)));
    } else {
      big(into.length ? 'Its own rocket' : 'Rocket ready in', b.paused ? 'Paused' : !b.rocket ? 'Needs iron' : F.wait <= 0 ? 'Ready' : inTime(F.wait));
      tank(F, 'Fuel tank');
      if (!b.paused && !b.rocket) raw(heldBox(['bad', 'Waiting for iron', `A rocket needs ${R.iron + R.ironReserve} iron: ${c.short} has ${fmtNum(c.res.iron)}.`]));
      else if (!b.paused && F.wait > 0 && !(F.rate > 0)) raw(heldBox(['bad', 'No fuel', F.drills ? 'Its ice drills have no power.' : `Build ice drills on ice, within ${CFG.buildings.drill.reach} tiles of its pipes.`]));
      if (mine) { button('Send rocket', 'pad', canFly(b)); shuttleButtons(b, button); }
    }
  }
  if (makes && mine) button(b.paused ? 'Resume the pad' : 'Pause the pad', 'padpause');
}
// One offer for the full card and the phone button, including the cost of running the next shift.
function industryOffer(b) {
  if (b.type === 'camp') return { name: 'Mining rig', act: 'makeRig', peak: CFG.buildings.rig.unlock,
    cost: totalCost('rig', null, b.i), effect: '3× · 4 MW' };
  const step = industryStep(b);
  if (!step) return null;
  const rig = b.type === 'rig', high = step.choice === 'intensive';
  const next = { type: b.type, industry: step.choice };
  const name = b.expanded ? (high ? 'Double shift' : 'Single shift') : high ? (rig ? 'Deep drilling' : 'Industrial mill') : (rig ? 'Precision drill' : 'Sawmill');
  const effect = `${step.yield}× · ${rig ? machineMW(next) + ' MW' : siteWorkers(next) + ' workers'}`;
  return { ...step, name, act: 'industry-' + step.choice, effect };
}
function industryCard(b, c, { row, note, button, warn }) {
  const offer = industryOffer(b);
  if (!offer) return;
  const load = machineMW(b) ? machineMW(b) + ' MW' : siteWorkers(b) + ' workers';
  row(b.expanded ? (b.industry === 'intensive' ? 'Double shift' : 'Single shift') : 'Current output', `${industryYield(b)}× · ${load}`);
  if (owner[b.i] !== ME + 1) return;
  row(offer.name, offer.effect, 'g');
  if (offer.peak > peakOf(ME) && !isCheater(ME)) return note(`Unlocks at ${fmtNum(offer.peak)} people`);
  if (b.expanded) note('Switch shifts for free as demand changes.');
  else note(listRes(offer.cost));
  if (b.industry === 'efficient' && b.type === 'rig') {
    const p = steadyPower(c), lack = p.need + CFG.industry.intensive.rigMW - machineMW(b) - p.can;
    if (lack > 0.01) warn(`Double shift will leave the grid ${fmtMW(lack)} MW short`);
  }
  const miss = missingFor(offer.cost, c);
  button(miss ? `Ask for ${miss}` : b.expanded ? 'Switch to ' + offer.name.toLowerCase() : 'Upgrade to ' + offer.name, offer.act);
}
function economyCard(c, ui) {
  const { raw, row, note } = ui;
  const fmt = n => n ? n.toFixed(1) : '–';
  const rows = ['wood', 'stone', 'iron'].map(r => {
    const net = c.rates[r], used = (c.workCost?.[r] || 0) + (r === 'wood' ? (c.mw.burn || 0) + (c.mw.burnC || 0) : 0);
    return `<tr><th>${r}</th><td>${fmt(c.prod?.[r])}</td><td>${fmt(used)}</td><td>${fmt((c.settling || 0) * CFG.growthSupplies.cost[r])}</td><td class="${net < 0 ? 'r' : 'g'}">${fmt(net)}</td></tr>`;
  });
  raw(`<table class="ledger"><thead><tr><th>/ sec</th><th>Made</th><th>Plant</th><th>Homes</th><th>Net</th></tr></thead><tbody>${rows.join('')}</tbody></table>`);
  note('Plant includes workshop inputs and fuel. Rates exclude shipments and one-time costs.');
  if (countryWorld(c) !== HOME) return;
  if (c.pw.shops || c.kits || c.parts) {
    row('Field kits', fmtNum(Math.floor((c.kits || 0) * CFG.workshop.troops)) + ' troops');
    row('Stored parts', (c.parts || 0).toFixed(1));
  } else note('Build a Workshop at 650 people for tools and field kits.');
  if (usesGrowthSupplies(c)) growthCard(c, ui);
  else note('Above 550 homes, fast growth uses wood, stone and iron.');
}
function growthCard(c, { row, button, note, warn }) {
  const G = CFG.growthSupplies;
  row('Country growth', c.stockpile ? 'Saving supplies' : 'Supplying homes');
  if (c.growthShort && !c.stockpile) warn(`Low ${c.growthShort} slows growth. Improve production or import more.`);
  note(`Fast growth keeps ${G.reserve} wood, stone and iron in reserve. Saving supplies keeps ${G.free * 100}% growth for free.`);
  button(c.stockpile ? 'Use supplies for faster growth' : 'Save supplies for building', 'stockpile');
}
// The card of one of your buildings: what it is, the one number that matters, and a warning only when it's stuck.
function cardBuilding(b, ui) {
  const { row, bar, note, button, hero, warn, raw } = ui;
  const c = countryAt(b.i), def = CFG.buildings[b.type], S = CFG.settlement;
  const powerWarn = () => { const L = lowPowerOf(b, c); if (L) warn(`${lowPowerText(L)}: running at ${Math.round(L.f * 100)}%`); };
  if (b.type === 'settlement') {
    const lvl = cityLevel(b), D = levelDef(lvl, b.i), cap = settlementCap(b), pop = b.pop || 0, ST = CFG.storage;
    const unp = unpoweredHousing(lvl, b.i) * hpShare(b), maxPow = poweredHousing(lvl, b.i) * hpShare(b), powered = Math.max(0, cap - unp - (b.garrison || 0));   // (a damaged city: its hit points' share)
    const full = pop >= cap - 0.5, growing = !full && c.growth > 0.005;
    hero('People', `${fmtNum(pop)} / ${fmtNum(Math.round(cap))}`, '',
      underFire(b) ? `<span class="r">Under attack · ${fireLeft(b)}s</span>` : pop > cap + 1 ? '<span class="r">Leaving</span>' : full ? 'Full' : growing ? '<span class="g">Growing</span>' : 'Waiting for people');
    raw(popBar(pop, unp, powered, maxPow));
    const more = [], fact = (k, v) => more.push(`<div class="ir"><span>${k}</span><b>${v}</b></div>`);   // (behind Details: good to know, not needed to play)
    // people of the country waiting outside its cities (none had room, or the one that does is under attack and can't
    // take them in): say so, or an empty town beside a country of 101 reads as a mistake
    if (c) {
      let inCities = 0;
      for (const q of game.buildings) if (q.type === 'settlement' && countryAt(q.i) === c) inCities += q.pop || 0;
      const out = Math.floor(c.people - inCities);
      if (out >= 1 && !full) note(`${fmtNum(out)} people outside, waiting to move in${underFire(b) ? ' once the attack stops' : ''}`);
      else if (out >= 1) fact('Waiting outside', `${fmtNum(out)} people`);
    }
    if (b.harm > 0.005) {                            // shelled: it houses, stores and draws power for its hit points' share
      const hp = cityHp(b), lost = Math.round(settlementCap(b, true) - cap), R = CFG.cityHp.regrow;
      row('Hit points', `${hpText(b)} · ${hpPct(b)}`, hp > 0.5 ? '' : 'r');
      bar(hp, hp > 0.5 ? 'gold' : 'bad');
      const left = hitsToFall(b, 'missile', true);
      row('Missiles to destroy', `${left} more of ${cityHits(b)}`, left > 1 ? '' : 'r');
      note(`${fmtNum(lost)} homes wrecked. ` + (R > 0 ? `Free repairs take ${Math.ceil(b.harm * 60 / R)}s${underFire(b) ? ' once fighting stops' : ''}.` : 'No automatic repairs.'));
      if (isMine(b.i)) {
        const cost = cityRepairCost(b), miss = missingFor(cost, c);
        const label = underFire(b) ? `Repair in ${fireLeft(b)}s` : miss ? `Request ${miss} for repairs` : 'Repair now';
        button(`${label} · ${listRes(cost, Object.keys(cost))}`, 'repair', !underFire(b));
      }
    } else fact('Falls to', `${hitsToFall(b, 'missile')} missile${hitsToFall(b, 'missile') > 1 ? 's' : ''}`);   // healthy: how tough it is
    if (maxPow > 0) {                                // from Town up, the homes past the level's base are a power boost
      const need = maxPow / levelPerMW(lvl, b.i), have = powered / levelPerMW(lvl, b.i), P = powerState(powered, maxPow);
      if (P.cls !== 'g') row('Power', `<span class="pbadge ${P.cls}">${Math.round(P.f * 100)}%</span> +${fmtNum(Math.round(maxPow - powered))} homes with more`);   // (fully powered: nothing to say)
      fact('Power', `${fmtMW(have)} / ${fmtMW(need)} MW`);
      fact('Homes without power', fmtNum(Math.round(unp)));
    }
    fact('Protects', `${D.zone} tiles around it`);
    fact('Defense at current HP', `+${Math.round((cityDefense(b) - 1) * 100)}%`);
    fact('Attackers stopped', `≈ ${fmtNum(pop * cityDefense(b))}`);
    fact('Stores', `${fmtNum(ST.wood.city * districtStore(b) * hpShare(b))} wood and stone`);
    const pages = ['Homes', 'District', 'Economy'];
    if (isMine(b.i)) {
      raw(`<div class="citypages">${pages.map(p => `<button data-act="citypage" data-n="${p}" aria-pressed="${p === cityPage}">${p}${p === 'Economy' && c.growthShort ? ' !' : ''}</button>`).join('')}</div>`);
      if (cityPage === 'Economy') economyCard(c, ui);
      else if (cityPage === 'District') districtCard(b, c, ui);
      else {
        raw(upgradePanel(b, c));
        if (b.district) row('District', DISTRICTS[b.district].name, 'g');
        else if (cityRank(b) >= 3) note('Choose a district for production, cargo or defense.');
        if (c.growthShort) warn('Low ' + c.growthShort + ' slows growth. See Economy.');
      }
    } else districtCard(b, c, ui);
    if (cityPage === 'Homes') raw(`<div class="idet">${more.join('')}</div>`);
    // (your biggest city: see stepCapitals)
    return [levelName(lvl, b.i), settleSprite(b, lvl - 1), b.capital && b.capital === owner[b.i] ? `★ ${capitalName(b)}, ${b.capital === ME + 1 ? 'your capital' : `capital of ${nationOf(b.capital - 1)}`}` : c.full];
  }
  const M = c.mw || { gen: 0, max: 0, need: 0 };
  switch (b.type) {
    case 'workshop': workshopCard(b, c, ui); powerWarn(); break;
    case 'cabin': case 'camp': case 'rig': case 'extractor': {
      const out = outputOf(b), res = Object.keys(out).filter(r => out[r] > 0);
      if (!DEP_TYPES.some(k => b.work && b.work[k])) { hero('Makes', 'Nothing', 'r'); warn('Nothing in reach to work: it needs a deposit within 4 tiles'); break; }
      hero('Makes', res.length ? res.map(r => `+${out[r].toFixed(2)} ${r} / sec`).join(' · ') : 'Nothing right now', res.length ? 'g' : 'r');
      for (const r of Object.keys(out)) if (isFull(c, r)) warn(`${c.short}'s ${r} storage is full: nothing comes in until it's used`);
      industryCard(b, c, ui);
      if (b.districtBoost) row('Industrial center', '+30%', 'g');
      if (c.tooling && b.work && (b.work.forest || b.work.stone || b.work.iron)) row('Cutting tools', '+' + Math.round(c.tooling * CFG.workshop.bonus * 100) + '%', 'g');
      if (POWERED(b.type)) powerWarn();
      else if (c.staff < 0.999) warn(`${c.short} is short of workers: working at ${Math.round(c.staff * 100)}%`);
      break;
    }
    case 'burner': case 'charcoal': case 'nuclear': case 'fusion': {
      const wood = b.type === 'burner' || b.type === 'charcoal', nuke = !wood, fus = b.type === 'fusion', fuel = fus ? 'helium' : nuke ? 'uranium' : 'wood';
      const per = woodBurnOf(b.type, c) ?? (fus ? (c.pw.fusions ? (M.burnHe || 0) / c.pw.fusions : 0) : (c.pw.nukes ? (M.burnU || 0) / c.pw.nukes : 0));
      const load = per / (fus ? CFG.power.fusionHelium : nuke ? CFG.power.nukeUranium : b.type === 'charcoal' ? CFG.power.charcoalWood : CFG.power.burnerWood);
      hero('Makes', `${fmtNum(load * def.gen)} / ${fmtNum(def.gen)} MW`, 'p');
      bar(load, 'power');
      if (per <= (nuke ? 0.0001 : 0.001)) {
        if ((c.res[fuel] || 0) < (fus ? 0.01 : nuke ? 0.05 : 1)) warn(fus ? `Out of helium-3: ${worldOf(b.i) === HOME ? 'shuttles bring it from the Moon or another world' : 'mine it with a helium-3 extractor, or have a shuttle bring some'}` : `Out of ${fuel}: ${nuke ? 'mine some, or ship it in' : 'the fire is out'}`);
        else note('Idle: nothing needs its power right now');
      }
      break;
    }
    case 'solar': hero('Makes', `${genOn('solar', worldOf(b.i))} MW`, 'p'); break;
    case 'station': case 'port': {
      const veh = b.type === 'station' ? 'truck' : 'boat', links = game.links.filter(L => L.a === b.i || L.b === b.i);
      if (isMine(b.i)) raw(launchPanel(b, c));
      for (const L of links) {
        const other = countryAt(L.a === b.i ? L.b : L.a), here = L.a === b.i ? 0 : L.path.length - 1;
        const toHere = (L.dir > 0 ? L.path.length - 1 : 0) === here, eta = Math.abs((toHere ? here : (here ? 0 : L.path.length - 1)) - L.t) / linkSpeed(L);
        row(`To ${other ? other.short : '?'}`, `${L.kind === 'rail' ? 'Train' : L.kind === 'rocket' ? 'Shuttle' : 'Ship'} ${toHere ? 'here in' : 'there in'} ${secs(eta)}`);
      }
      const asks = CARGO_RES.filter(r => pressing(c, r));
      if (asks.length) warn(`${c.short} is asking for ${asks.join(', ')}`);
      break;
    }
    case 'mortar': {
      const Wp = CFG.weapons.shell;
      reloadRows(b, ui);
      row('Range', `${Wp.range} tiles`);
      if (c.res.iron < shotCost(Wp, b.i).iron + CFG.mortarReserve) warn(`Holding fire: ${c.short} keeps ${CFG.mortarReserve} iron back`);
      break;
    }
    case 'silo': case 'nuke': {
      const Wp = CFG.weapons[b.type === 'nuke' ? 'nuke' : 'missile'];
      reloadRows(b, ui);
      row('Range', `${Wp.range} tiles`);
      powerWarn();
      if (TOUCH) note(b.type === 'nuke' ? 'Tap Nuke, then tap a target' : 'Tap Fire, then tap a target');
      else if (isMine(b.i)) {                      // computers: a real button, like the phone card's (the key still works)
        const k = b.type === 'nuke' ? 'nuke' : 'missile', aiming = game.aiming && (game.aimKind || 'missile') === k;
        button(aiming ? 'Stop aiming' : (k === 'nuke' ? 'Nuke' : 'Fire'), 'aim', true, k);
      }
      break;
    }
    case 'turret': {
      const firing = b.fire != null && game.time - b.fire < 0.6, L = turLv(b), own = isMine(b.i), iron = c.res.iron || 0, off = own && iron < 1;
      hero('Status', off ? 'Off: no iron' : firing ? (L.stops ? 'Holding off an attack' : 'Firing') : 'Watching', off || firing ? 'r' : 'g');
      if (L.stops) raw(`<div class="iwall${off ? ' off' : ''}">${off ? 'Troops can get through until you have iron' : `No troops can take ${own ? 'your' : 'their'} land in its ring`}</div>`);
      else if (own) row('Your iron can stop', `about ${fmtNum(ironShoots(L, c))} soldiers`);
      row('Ring', `${L.range} tiles`);
      row('Guns down', turretPower(L));
      if (L.stops && own) row('Iron', `${L.ironSec} a second while firing${off ? '' : ` · ${secs(iron / L.ironSec)} left`}`);
      row('Soldiers stopped', fmtNum(Math.floor(b.killed || 0)));
      if (L.stops) note('Beaten only by a mortar shell, a missile, a nuclear bomb, or running out of iron. Air defense nearby protects it from shells and missiles.');
      else note(`While it fires, enemy soldiers take ${L.slow} times as long to cross its ring. ${L.iron ?? CFG.turret.iron} iron per soldier: out of iron, it falls silent and slows no one.`);
      if (own) raw(turretPanel(b, c));
      break;
    }
    case 'airdef': {
      reloadRows(b, ui);
      row('Shots stopped', `${b.stops || 0}`);
      powerWarn();
      break;
    }
    case 'drill': {
      const net = pipeNetOf(b.i), rate = drillRate(b.i);
      hero('Pumps', `+${rate.toFixed(2)} fuel / sec`, rate > 0 ? 'g' : 'r');
      if (!net) warn(`Waiting: no launch pad or pipe within ${def.reach} tiles to join`);
      else {
        row('Pipe network', `${net.drills.length} drill${net.drills.length === 1 ? '' : 's'} · ${net.pads.length} pad${net.pads.length === 1 ? '' : 's'}`);
        if (!(net.flow > 0)) note('Waiting: no rocket on its network is being fuelled');
      }
      powerWarn();
      break;
    }
    case 'dock': {
      const S = CFG.warship, k = b.ship, st = shipState(b), on = !b.paused;
      if (st === 'none') {
        hero('Warship', 'None yet', 'd');
        note(`A fusion warship takes ${fmtNum(S.cost.iron)} iron, ${fmtNum(S.cost.stone)} stone and ${fmtNum(S.cost.uranium)} uranium in all, paid a little at a time over about ${secs(S.build)} on full power. Shuttles and trains bring what ${c.short} is short of.`);
        button('Build a warship', 'dockbuild');
      } else if (st === 'building') {
        const left = dockLeft(b, c);
        hero(`Warship ${k.n}`, !on ? 'Paused' : b.stall ? 'Waiting' : `Building · ${Math.floor(k.built * 100)}%`, !on || b.stall ? 'r' : 'p');
        bar(k.built, 'power');
        if (on && !b.stall) row('Done in', `about ${secs(left)}`);
        if (on && !b.stall && b.slow) row('Speed', `${dockSpeed(b, c)} · using ${b.short} as it comes in`, 'r');
        const still = {};
        for (const r in S.cost) still[r] = S.cost[r] * (1 - k.built);
        row('Still to pay', listRes(still, ['iron', 'stone', 'uranium']) || 'nothing');
        if (on && b.stall) warn(b.stall === 'power' ? `No power: the dock needs ${fmtNum(def.use)} MW` : `Waiting for ${b.stall}: ${c.short} has ${fmtNum(c.res[b.stall] || 0)}. It needs about ${fmtNum(S.cost[b.stall] / S.build)} a second to keep building.`);
      } else {
        hero(`Warship ${k.n}`, st === 'ready' ? 'Ready' : !on ? 'Paused' : 'Refuelling', st === 'ready' ? 'g' : on ? 'p' : 'r');
        bar(k.fuel / S.tank, st === 'ready' ? '' : 'power');
        row('Helium-3', `${fmtNum(Math.floor(k.fuel))} / ${S.tank}${b.useHe > 0 ? ` · +${b.useHe.toFixed(2)}/s` : ''}`, b.useHe > 0 ? 'g' : '');
        if (on && st === 'fuelling' && b.stall === 'helium') warn(`No helium-3 in ${c.short}: ${countryWorld(c) === HOME ? 'shuttles bring it from the Moon and other worlds' : 'mine it with a helium-3 extractor'}`);
        if (on && st === 'fuelling' && b.stall === 'reserve') warn(`Keeping ${fmtNum(heKeep(c))} helium-3 for ${c.short}'s fusion power: it refuels from what's mined above that`);
        const low = st === 'ready' ? '' : ` (${Math.round(k.fuel / S.tank * 100)}% fuel)`;
        button(`Send it somewhere${low}`, 'docksend', k.fuel >= 1);
        button(`Fly it yourself${low}`, 'docklaunch', k.fuel >= 1);
        note('Send it somewhere: pick a world and a spot, and it flies there and lands by itself. Then you can fly it. Flying it yourself, park it in low orbit round Earth: its laser is sharpest about 300 tiles from its target and spreads, weaker, farther off. To refuel, land it back on an empty star dock of yours.');
      }
      if (st !== 'none') button(on ? 'Pause the dock' : 'Resume the dock', 'dockpause');
      powerWarn();
      break;
    }
    case 'pad': {
      cardPad(b, c, ui);
      break;
    }
    default: break;
  }
  if (['station', 'port', 'pad'].includes(b.type) && isMine(b.i)) button('Manage supplies', 'supplies');
  if (b.dmg > 0.01) {
    const H = hitsLeft(b);
    warn(`Damaged: ${H.left} of ${H.of} ${H.what} left before it falls. It mends by itself.`);
    bar(1 - b.dmg / hpOf(b), 'bad');
  }
  if (b.type !== 'ruin' && isMine(b.i)) note(say('Hold right-click on it to demolish it. Let go early to cancel.', 'To demolish it, hold your finger on it on the map until the ring fills. Lift or move your finger to cancel.'));
  if (b.type === 'ruin' && isMine(b.i)) {          // your own ruins: rebuild them for a new settlement's price
    const cost = rebuildCost(b), miss = missingFor(cost, c), settlers = CFG.buildings.settlement.people || 0;
    note(`Rebuild it as a ${levelName(1, b.i)} for a new settlement's price: ${settlers} settlers move in from your other cities. Upgrade it again from there.`);
    button(miss ? `Need ${fmtNum(Math.ceil(cost[miss] - (c.res[miss] || 0)))} more ${miss} to rebuild it` : `Rebuild as a ${levelName(1, b.i)} (${listRes(cost, Object.keys(cost))})`, 'upgrade');
  }
  if (def.gen && owner[b.i] === ME + 1) {
    row('First in a shortage', c.machinesFirst ? 'Other machines' : 'Mining rigs');
    note('Weapons, drills and factories share power separately from mining rigs. Homes get the remaining power.');
    if (c.rates.wood < 0 && (M.burn || M.burnC)) warn(`At current demand, wood runs out in ${secs(c.res.wood / -c.rates.wood)}. Add logging or switch to other fuels.`);
    button(c.machinesFirst ? 'Prioritize mining rigs' : 'Prioritize weapons and other machines', 'grid');
  }
  if (b.type === 'ruin') return [`Ruins of ${withA(levelName(cityLevel(b), b.i))}`, ruinSprite(b), c.full];   // (it looks like the city it was)
  if (b.type === 'turret') return [turLv(b).name, turretIcon(b, b.lvl || 0), c.full];
  return [def.name, pictureFor(b.type, worldAt(b.i), 'card', SVG), c.full];   // (as it looks on its own world)
}
// a truck or boat on its way: how long until it is there, who's aboard, and a new destination
function cardExpedition(e, { row, note, button, raw }) {
  const home = liveCountry(e.from), mine = (e.player ?? 0) === ME && !e.auto;
  if (mine) raw(`<div class="ir big"><span>${e.way ? 'Reaching destination in' : 'Stopped'}</span><b>${e.way ? mmss(wayLen(e.way) - e.wt) : '-'}</b></div>`);
  if (mine && !e.way) raw(heldBox(['bad', 'No way there any more', 'Pick a new destination for it.']));
  row('On board', `${Math.floor(e.n)} people`);
  const cargo = listRes(e.kit, ['wood', 'stone', 'iron']);
  if (cargo) row('Cargo', cargo);
  if (mine) { button('Change destination', 'redest'); note('Pick your own land to call it back.'); }
  return [e.kind === 'boat' ? 'Boat' : 'Truck', e.kind === 'boat' ? 'boat' : 'truck', home ? `From ${home.short}` : 'Expedition'];
}
function cardLink(L, ui) {
  const { row, hero } = ui;
  const A = countryAt(L.a), B = countryAt(L.b), to = L.dir > 0 ? B : A, end = L.dir > 0 ? L.path.length - 1 : 0;
  const speed = linkSpeed(L);
  const all = ['wood', 'stone', 'iron', 'uranium', 'helium', 'people'];
  if (shuttleGrounded(L)) {                        // on its home pad: say what it waits for, not a trip it isn't making
    const p = buildingAt(L.a), k = p && p.rocket;
    hero('Waiting at', A ? A.short : '?', '', B ? `for ${B.short}` : '');
    const why = !p || p.type !== 'pad' ? 'Its launch pad is gone' : p.paused ? 'Its launch pad is paused: open the pad and press Resume'
      : !ferrying(p) ? 'Its launch pad is set to New rockets: open the pad and set its fuel to supplying'
      : `Leaves on a full tank: fuelling ${Math.floor((k ? k.fuel : 0) / CFG.rocket.tank * 100)}%`;
    row('Status', why, p && ferrying(p) && !p.paused ? 'g' : 'r');
  } else {
    hero('Heading to', to ? to.short : '?', '', `in ${secs(Math.abs(end - L.t) / speed)}`);
    row('Carrying', L.cargo ? listRes(L.cargo, all) || 'nothing' : 'nothing', L.cargo && listRes(L.cargo, all) ? 'g' : 'd');
  }
  return [L.kind === 'rail' ? 'Train' : L.kind === 'rocket' ? 'Supply shuttle' : 'Cargo ship', L.kind === 'rail' ? 'engine' : L.kind === 'rocket' ? 'rocket' : 'ship', `${A ? A.short : '?'} ⇄ ${B ? B.short : '?'}`];
}
function cardBridge(br, { row, hero }) {
  const A = countryAt(br.s), Z = countryAt(br.b);
  hero('Joins', A && Z && A !== Z ? `${A.short} and ${Z.short}` : A ? `${A.short}, both shores` : '-');
  row('Length', `${br.len} tiles of water`);
  return ['Bridge', 'bridge', A ? A.full : 'Bridge'];
}

// ---------- phones: the short card ----------
// One line of numbers with small icons under the name, and the main action as one button with its cost inside.
// The full card (sentences, upgrade details) opens with the (i) button. Only cities and buildings get it.
const CARD_ICO = {
  person: 'M8 7.5a2.8 2.8 0 1 0 0-5.6 2.8 2.8 0 0 0 0 5.6zM2.6 14c.6-3 2.8-4.6 5.4-4.6s4.8 1.6 5.4 4.6',
  bolt: 'M9.2 1.5 3.5 9h4.3l-1 5.5L12.5 7H8.2z',
  clock: 'M8 14.2A6.2 6.2 0 1 0 8 1.8a6.2 6.2 0 0 0 0 12.4zM8 4.8v3.6l2.4 1.6',
  range: 'M8 14.2A6.2 6.2 0 1 0 8 1.8a6.2 6.2 0 0 0 0 12.4zM8 10.2a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4z',
  warn: 'M8 1.8 1.2 13.8h13.6zM8 6.4v3.4M8 11.6v.4',
  heart: 'M8 13.6S2 9.9 2 5.8a3 3 0 0 1 6-.9 3 3 0 0 1 6 .9c0 4.1-6 7.8-6 7.8z',
  check: 'M2.8 8.6 6.4 12 13.2 4.4',
  rocket: 'M8 1.5c2.6 2 3.6 5 3.1 9H4.9C4.4 6.5 5.4 3.5 8 1.5zM4.9 10.5 3 13.5M11.1 10.5l1.9 3',
  route: 'M2 12.5h3.5a2.5 2.5 0 0 0 0-5h-1a2.5 2.5 0 0 1 0-5H14'
};
const cardIco = k => CARD_ICO[k] ? `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${CARD_ICO[k]}"/></svg>`
  : SVG[RES_ICON[k]] ? `<i class="ri">${SVG[RES_ICON[k]]}</i>` : '';
const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);   // (player names are typed by people)
const kNum = n => n >= 10000 ? `${Math.floor(n / 1000)}k` : n >= 1000 ? `${+(Math.floor(n / 100) / 10).toFixed(1)}k` : fmtNum(n);
// a cost inside the button: the amount, or what you have of it out of what it takes when you're short
const costChips = (cost, c) => Object.entries(cost).filter(([, n]) => n > 0).map(([r, n]) => {
  const have = Math.floor(c.res[r] || 0), ok = have >= n;
  return `<span class="${ok ? 'ok' : 'no'}">${cardIco(r)}${ok ? kNum(n) : `${kNum(have)}/${kNum(n)}`}</span>`;
}).join('');
// phones: a truck or boat's short card: how long until it is there, who and what it carries, and a new destination
function compactVehicle(e) {
  const S = [], stat = (icon, text, cls = '') => S.push(`<span class="${cls}">${cardIco(icon)}${text}</span>`), mine = (e.player ?? 0) === ME && !e.auto;
  if (mine) stat(e.way ? 'clock' : 'warn', e.way ? `Reaching destination in ${mmss(wayLen(e.way) - e.wt)}` : 'Stopped: no way there', e.way ? 'g' : 'r');
  stat('person', `${Math.floor(e.n)}`);
  for (const r of KIT_RES) if ((e.kit[r] || 0) >= 1) stat(r, kNum(Math.floor(e.kit[r])));
  return { stats: S.join(''), btn: mine ? '<button class="gold" data-act="redest"><b>Change destination</b></button>' : '' };
}
function compactCard(o) {
  if (kindOf(o) === 'exp') return compactVehicle(o);
  if (kindOf(o) !== 'building') return null;
  const b = o, c = countryAt(b.i);
  if (!c) return null;
  const S = [], stat = (icon, text, cls = '') => S.push(`<span class="${cls}">${cardIco(icon)}${text}</span>`);
  const mine = owner[b.i] === ME + 1, pct = f => `${Math.round(f * 100)}%`;
  let btn = '';
  const button = (label, act, cls, chips = '', fill = -1, n = '') =>
    btn = `<button class="${cls}" data-act="${act}" data-n="${n}">${fill >= 0 ? `<i class="fill" style="width:${(clamp(fill, 0, 1) * 100).toFixed(1)}%"></i>` : ''}<b>${label}</b>${chips ? `<span class="cost">${chips}</span>` : ''}</button>`;
  if (!mine) {                                       // someone else's: whose it is, in their colour
    const pc = c.player != null ? playerCol(c.player) : null;
    S.push(`<span class="own"${pc ? ` style="color:rgb(${pc.map(v => Math.round(v * 0.4 + 150)).join(',')})"` : ''}>${c.player != null ? `${esc(playerName(c.player))} · ` : ''}${esc(c.short)}</span>`);
  }
  const reload = (quiet = false) => {             // quiet: the button already shows the reload
    const left = (b.ready || 0) - game.time;
    if (left > 0.05 && b.rd) { if (!quiet) stat('clock', `Reloading ${left.toFixed(1)}s`, 'a'); return { left, f: 1 - left / b.rd }; }
    stat('check', 'Loaded', 'g'); return null;
  };
  const lowPower = () => { const L = lowPowerOf(b, c); if (L) stat('bolt', lowPowerText(L), 'r'); };
  if (b.type === 'settlement') {
    const lvl = cityLevel(b), cap = settlementCap(b), pop = b.pop || 0, S2 = CFG.settlement;
    const unp = unpoweredHousing(lvl, b.i) * hpShare(b), maxPow = poweredHousing(lvl, b.i) * hpShare(b), powered = Math.max(0, cap - unp - (b.garrison || 0));   // (a damaged city: its hit points' share)
    const full = pop >= cap - 0.5, growing = !full && c.growth > 0.005;
    if (underFire(b)) stat('warn', `Under attack ${fireLeft(b)}s`, 'r');
    stat('heart', `${b.harm > 0.005 ? hpText(b) : fmtNum(cityMaxHp(b))} HP`, b.harm > 0.005 && cityHp(b) <= 0.5 ? 'r' : '');
    stat('range', `+${Math.round((cityDefense(b) - 1) * 100)}% defense`);
    { const left = hitsToFall(b, 'missile', true), all = cityHits(b);   // missiles it can still take
      stat('rocket', `${b.harm > 0.005 ? `${left} of ${all}` : all} missile${(b.harm > 0.005 ? left : all) > 1 ? 's' : ''} to destroy`, left <= 1 && b.harm > 0.005 ? 'r' : ''); }
    stat('person', `${fmtNum(pop)} / ${fmtNum(Math.round(cap))}${pop > cap + 1 ? ' ↓' : full ? ' · full' : growing ? ' ↑' : ''}`, pop > cap + 1 ? 'r' : growing ? 'g' : '');
    if (maxPow > 0) { const P = powerState(powered, maxPow); stat('bolt', P.text, P.cls === 'y' ? 'a' : P.cls); }
    if (mine && c.growthShort) stat('warn', 'Low ' + c.growthShort, 'r');
    if (mine && cityRank(b) >= 3 && !b.district) stat('range', 'Choose district ⓘ', 'a');
    const step = mine && (cityPage === 'Homes' || !$('inspect').classList.contains('more')) && upgradeStep(lvl, b.i);
    if (mine && b.harm > 0.005 && !underFire(b)) {
      const cost = cityRepairCost(b), miss = missingFor(cost, c);
      button(miss ? `Ask for ${miss} to repair` : 'Repair now', 'repair', miss ? 'ask' : 'gold', costChips(cost, c));
    } else if (step && step.lock) stat('clock', step.lock, 'd');
    else if (step && step.power) btn = `<button class="wait" disabled><b>${powerLack(step.power)}</b><span class="cost">${costChips(step.cost, c)}</span></button>`;   // (gray: build power first)
    else if (step) {
      const miss = missingFor(step.cost, c);
      button(miss ? `Ask for ${fmtNum(Math.ceil(step.cost[miss] - (c.res[miss] || 0)))} ${miss}` : `Upgrade to ${levelName(lvl + 1, b.i)}`, 'upgrade', miss ? 'ask' : 'gold', costChips(step.cost, c));
    }
  } else if (b.type === 'ruin') {                    // ruins: empty; on your land you can rebuild them as a Village
    stat('person', 'Nobody lives here', 'd');
    if (mine) {
      const cost = rebuildCost(b), miss = missingFor(cost, c);
      button(miss ? `Ask for ${fmtNum(Math.ceil(cost[miss] - (c.res[miss] || 0)))} ${miss}` : `Rebuild as a ${levelName(1, b.i)}`, 'upgrade', miss ? 'ask' : 'gold', costChips(cost, c));
    }
  } else {
    const def = CFG.buildings[b.type], M = c.mw || { gen: 0, max: 0, need: 0 };
    switch (b.type) {
      case 'workshop':
        stat('iron', WORK_ORDERS[workOrder(b)] + ' · ' + (b.speed || 0).toFixed(2) + '/s');
        stat('person', fmtNum(Math.floor((c.kits || 0) * CFG.workshop.troops)) + ' equipped');
        if (mine && !$('inspect').classList.contains('more')) button('Change production', 'showorders', '');
        if (b.stall) stat('warn', b.stall, 'r');
        break;
      case 'cabin': case 'camp': case 'rig': case 'extractor': {
        if (!DEP_TYPES.some(k => b.work && b.work[k])) { stat('warn', 'No deposit in reach', 'r'); break; }
        const out = outputOf(b), res = Object.keys(out).filter(r => out[r] > 0);
        if (!res.length) stat('warn', 'Idle', 'r');
        for (const r of res) stat(r, `+${out[r].toFixed(2)} / sec`, 'g');
        for (const r of Object.keys(out)) if (isFull(c, r)) stat('warn', `${r} storage full`, 'r');
        const offer = mine && industryOffer(b);
        if (offer && (isCheater(ME) || peakOf(ME) >= offer.peak)) {
          const miss = missingFor(offer.cost, c);
          button(miss ? `Ask for ${miss}` : `${offer.name} · ${offer.effect}`, offer.act, miss ? 'ask' : 'gold', costChips(offer.cost, c));
        }
        if (POWERED(b.type)) lowPower();
        else if (c.staff < 0.999) stat('person', `${pct(c.staff)} workers`, 'r');
        break;
      }
      case 'burner': case 'charcoal': case 'nuclear': case 'fusion': {
        const wood = b.type === 'burner' || b.type === 'charcoal', nuke = !wood, fus = b.type === 'fusion', fuel = fus ? 'helium' : nuke ? 'uranium' : 'wood';
        const per = woodBurnOf(b.type, c) ?? (fus ? (c.pw.fusions ? (M.burnHe || 0) / c.pw.fusions : 0) : (c.pw.nukes ? (M.burnU || 0) / c.pw.nukes : 0));
        const load = per / (fus ? CFG.power.fusionHelium : nuke ? CFG.power.nukeUranium : b.type === 'charcoal' ? CFG.power.charcoalWood : CFG.power.burnerWood);
        stat('bolt', `${fmtNum(load * def.gen)} / ${fmtNum(def.gen)} MW`, 'p');
        if (per <= (nuke ? 0.0001 : 0.001)) {
          if ((c.res[fuel] || 0) < (fus ? 0.01 : nuke ? 0.05 : 1)) stat('warn', `Out of ${fus ? 'helium-3' : fuel}`, 'r');
          else stat('clock', 'Idle', 'd');
        }
        break;
      }
      case 'solar': stat('bolt', `${genOn('solar', worldOf(b.i))} MW`, 'p'); break;
      case 'station': case 'port': {
        const veh = b.type === 'station' ? 'truck' : 'boat', L = game.links.find(L => L.a === b.i || L.b === b.i);
        if (L) {
          const other = countryAt(L.a === b.i ? L.b : L.a), here = L.a === b.i ? 0 : L.path.length - 1;
          const toHere = (L.dir > 0 ? L.path.length - 1 : 0) === here, eta = Math.abs((toHere ? here : (here ? 0 : L.path.length - 1)) - L.t) / linkSpeed(L);
          stat('route', `${other ? other.short : '?'}: ${toHere ? 'here' : 'there'} in ${secs(eta)}`, 'd');
        }
        const asks = CARGO_RES.filter(r => pressing(c, r));
        if (asks.length) stat('route', `Asks its routes for ${asks.join(', ')}`, 'd');   // (a trade request, not something stopping it)
        if (mine) {
          const V = { ...CFG.buildings[veh], cost: costAt(veh, b.i) }, miss = missingFor(V.cost, c), crew = crewFor(c, veh);
          if (miss) button(`Ask for ${fmtNum(Math.ceil(V.cost[miss] - (c.res[miss] || 0)))} ${miss}`, 'launch', 'ask', costChips(V.cost, c));
          else if (crew < 2) button(`No free people for a ${veh}`, 'launch', 'wait');
          else button(`Send ${veh}`, 'launch', 'gold', costChips(V.cost, c));
        }
        break;
      }
      case 'mortar': {
        const Wp = CFG.weapons.shell;
        reload();
        stat('range', `${Wp.range} tiles`);
        if (c.res.iron < shotCost(Wp, b.i).iron + CFG.mortarReserve) stat('warn', 'Low iron', 'r');
        break;
      }
      case 'silo': case 'nuke': {
        const kind = b.type === 'nuke' ? 'nuke' : 'missile', Wp = CFG.weapons[kind], rl = reload(mine);
        stat('range', `${Wp.range} tiles`);
        lowPower();
        if (mine) {
          const aiming = game.aiming && (game.aimKind || 'missile') === kind;
          if (aiming) button('Stop aiming', 'aim', 'wait', '', -1, kind);
          else if (rl) button(`Ready in ${rl.left.toFixed(1)}s`, 'aim', 'wait', '', rl.f, kind);
          else button(kind === 'nuke' ? 'Nuke' : 'Fire', 'aim', kind === 'nuke' ? 'nuke' : 'fire', '', -1, kind);
        }
        break;
      }
      case 'turret': {
        const firing = b.fire != null && game.time - b.fire < 0.6, L = turLv(b), nx = CFG.turret.levels[(b.lvl || 0) + 1], off = mine && (c.res.iron || 0) < 1;
        stat(off || firing ? 'warn' : 'check', off ? 'Off: no iron' : firing ? (L.stops ? 'Under attack' : 'Firing') : 'Watching', off || firing ? 'r' : 'g');
        if (L.stops) { if (!off) stat('', 'No troops get past', 'a'); }
        else if (mine && !off) stat('person', `Can stop ${kNum(ironShoots(L, c))}`);
        stat('range', `${L.range} tiles`);
        if (mine && nx) {
          if (peakOf(PID) < nx.unlock) stat('clock', `${nx.name} at ${fmtNum(nx.unlock)} people`, 'd');
          else {
            const miss = missingFor(nx.cost, c);
            button(miss ? `Ask for ${fmtNum(Math.ceil(nx.cost[miss] - (c.res[miss] || 0)))} ${miss}` : `Upgrade to ${nx.name.replace(' turret', '')}`, 'upgrade', miss ? 'ask' : 'gold', costChips(nx.cost, c));
          }
        }
        break;
      }
      case 'airdef': reload(); stat('rocket', `${b.stops || 0} stopped`); lowPower(); break;
      case 'drill': {
        const net = pipeNetOf(b.i), rate = drillRate(b.i);
        stat('fuel', `+${rate.toFixed(2)} / sec`, rate > 0 ? 'g' : 'r');
        if (!net) stat('warn', 'No pad in reach', 'r');
        else if (!(net.flow > 0)) stat('clock', 'Idle', 'd');
        lowPower();
        break;
      }
      case 'dock': {
        const S = CFG.warship, k = b.ship, st = shipState(b);
        if (b.paused) stat('warn', 'Paused', 'r');
        if (st === 'none') {
          stat('rocket', 'No warship', 'd');
          if (mine) button('Build a warship', 'dockbuild', 'gold', costChips(S.cost, c));
        } else if (st === 'building') {
          stat('clock', `Warship ${k.n} · ${pct(k.built)}`, b.stall ? 'r' : 'p');
          if (b.stall && !b.paused) stat('warn', b.stall === 'power' ? 'No power' : `Needs ${b.stall}`, 'r');
          else if (!b.paused) stat('clock', `About ${secs(dockLeft(b, c))} left${b.slow ? ` · ${dockSpeed(b, c)}, short of ${b.short}` : ''}`, b.slow ? 'r' : 'p');
          stat('iron', `To pay: ${Object.keys(S.cost).map(r => `${fmtNum(S.cost[r] * (1 - k.built))} ${r}`).join(' · ')}`, 'd');
          if (mine) button(b.paused ? 'Resume the dock' : 'Pause the dock', 'dockpause', '', '', k.built);
        } else {
          stat('rocket', st === 'ready' ? `Warship ${k.n} ready` : `Warship ${k.n} refuelling`, st === 'ready' ? 'g' : 'p');
          stat('helium', `${fmtNum(Math.floor(k.fuel))} / ${S.tank}`, st === 'ready' ? 'g' : 'p');
          if (b.stall === 'helium' && !b.paused) stat('warn', 'No helium-3', 'r');
          if (b.stall === 'reserve' && !b.paused) stat('warn', 'Saving helium-3 for power', 'r');
          if (mine && k.fuel >= 1) { button('Send it somewhere', 'docksend', 'gold'); const send = btn; button('Fly it yourself', 'docklaunch', ''); btn = send + btn; }
        }
        lowPower();
        break;
      }
      case 'pad': {
        const R = CFG.rocket, st = rocketState(b), k = b.rocket, fuel = k ? k.fuel : 0, on = !b.paused;
        if (!makesFuel(worldOf(b.i))) {
          const L = game.links.find(L => L.kind === 'rocket' && L.b === b.i), from = L && countryAt(L.a);
          stat('rocket', from ? `Shuttle from ${from.short}` : 'No shuttle comes here', from ? 'g' : 'r');
          stat('fuel', 'No ice, so no fuel here');
          break;
        }
        if (!on) stat('warn', 'Paused', 'r');
        else if (st === 'none') { stat('rocket', 'Needs iron', 'r'); stat('iron', `${fmtNum(c.res.iron || 0)} / ${R.iron + R.ironReserve}`, 'r'); }
        else if (st === 'ready') stat('rocket', ferrying(b) ? 'Loading the shuttle' : 'Rocket ready', 'g');
        else stat('rocket', st === 'fuelling' ? `Fuelling ${Math.floor(fuel / R.tank * 100)}%` : 'Fuelling', 'p');
        if (k) stat('fuel', `${fmtNum(Math.floor(fuel))} / ${R.tank}`, st === 'ready' ? 'g' : 'p');
        if (on && st === 'fuelling' && !(b.useFuel > 0)) stat('warn', pipeNetOf(b.i) && pipeNetOf(b.i).drills.length ? 'Drills unpowered' : 'No ice drills', 'r');
        const sh = shuttleOf(b);
        if (sh) { const s = shuttleLeaves(b); stat('clock', ferrying(b) ? `Next shuttle leaves in ${inTime(s)}` : `Not supplying ${shuttleNames(b, 'colony')}`, ferrying(b) && s < Infinity ? 'g' : 'r'); }
        if (mine && canFly(b)) button('Send rocket', 'pad', 'gold');
        if (mine && sh) button(ferrying(b) ? 'Use its fuel for new rockets' : `Supply ${shuttleNames(b, 'colony')}`, ferrying(b) ? 'ferryoff' : 'ferryon');
        break;                                     // (this card has room for one button: where its shuttle goes is on the full one)
      }
      default: break;
    }
    if (b.dmg > 0.01) { const H = hitsLeft(b); stat('warn', `Damaged: ${H.left} of ${H.of} ${H.what} left`, 'r'); }
  }
  return { stats: S.join(''), btn };
}

// ======================================================================
// HUD
// ======================================================================
function iconFill() {
  document.querySelectorAll('[data-icon]').forEach(el => { el.innerHTML = SVG[el.dataset.icon]; });
}
// The build bar: 5 slots on keys 1-5, the same on a phone. The first three are always Settlement, Logger's cabin
// and Miner's camp (the Mining rig instead, once you've built your first). The last two are your 2 latest builds of anything else: something new takes the slot you
// built from less recently, so the other one keeps its key. Empty, a slot opens the build menu.
const SLOT_KEYS = ['1', '2', '3', '4', '5'];
// what can go on a world's bar (nothing that can't be built there), and that bar
const fitsBar = (type, world) => !!CFG.buildings[type] && !CFG.buildings[type].vehicle && !forWorld(CFG.buildings[type].cantBuild, world);
function barOf(world) {
  const { fixed, start } = forWorld(BUILD_BAR, world);
  const bar = game.bars[world] || (game.bars[world] = { slots: [...fixed, ...start], used: [0, 0, 0, 0, 0] });
  return { ...bar, fixed, world };
}
const shownBar = () => barOf(shownWorld());
// the E menu's tabs, each with the groups of buildings in it (an item's `group`: see items.js)
const BUILD_TABS = [
  { id: 'settle', name: 'Settle', cats: ['Housing'] },
  { id: 'transport', name: 'Transport', cats: ['Transport'] },
  { id: 'mining', name: 'Mining', cats: ['Resources'] },
  { id: 'power', name: 'Power', cats: ['Energy'] },
  { id: 'weapons', name: 'Weapons', cats: ['Military'] },
];
const tabOf = type => BUILD_TABS.find(t => t.cats.includes(CFG.buildings[type].group)) || BUILD_TABS[0];
const tabTypes = tab => Object.keys(CFG.buildings).filter(t => tab.cats.includes(CFG.buildings[t].group))
  .sort((a, b) => (CFG.buildings[a].unlock || 0) - (CFG.buildings[b].unlock || 0) || tab.cats.indexOf(CFG.buildings[a].group) - tab.cats.indexOf(CFG.buildings[b].group));
// NEW: unlocked by your population, and not looked at in the E menu yet (the starting buildings never are)
const isNewTech = type => isUnlocked(type, ME) && (CFG.buildings[type].unlock || 0) > 0 && !game.seenTech.has(type);
const newCount = types => types.filter(isNewTech).length;
// something was just built from `type`: unless it has its own slot, it goes on one of the two recent slots
// (on the bar of the world it went up on: a Moon build on the Moon's bar, a home build on home's)
function noteBuilt(type, i = -1) {
  if (!CFG.buildings[type] || PID !== ME) return;   // (a friend's build in a shared world: their bar, not this screen's)
  if (isNewTech(type)) { game.seenTech.add(type); renderNewBadges(); }
  const { slots, used, world } = barOf(worldAt(i));
  // your first mining rig takes the miner's camp's slot for good (the camp is still in the menu, and goes on a recent
  // slot when you build one)
  if (type === 'rig' && slots[2] === 'camp') {
    slots[2] = 'rig';
    for (const k of [3, 4]) if (slots[k] === 'rig') slots[k] = forWorld(BUILD_BAR, world).start.find(t => !slots.includes(t)) || null;
  }
  const at = slots.indexOf(type);
  if ((at < 0 || at > 2) && fitsBar(type, world)) {
    let k = at;
    if (k < 3) k = !slots[3] ? 3 : !slots[4] ? 4 : used[3] <= used[4] ? 3 : 4;
    slots[k] = type;
    used[k] = ++game.useTick;
  }
  renderBuildBar();
}
// picked with the mouse from the build menu or the tech tree: on the bar right away, not only once it's built (a dear one, like
// the charcoal plant, may take a while to afford). Unless it's there already, it takes the recent slot used longer ago, as a build does
function pickToBar(type) {
  const { slots, used, world } = shownBar();
  let k = slots.indexOf(type);
  if (k < 0 && fitsBar(type, world)) { k = !slots[3] ? 3 : !slots[4] ? 4 : used[3] <= used[4] ? 3 : 4; slots[k] = type; }
  if (k >= 3) used[k] = ++game.useTick;
  renderBuildBar();
  flashSlot(k);
}
function flashSlot(k) {
  const el = $('build').children[k];
  if (el) { el.classList.add('just'); setTimeout(() => el.classList.remove('just'), 900); }
}
// phones: the bar's slots are narrow, so each shows a short name under its icon (PC shows the full one)
const barShort = type => CFG.buildings[type].short || CFG.buildings[type].name;
const cardIcon = (type, world = 'base') => SVG[pictureFor(type, world, 'card', SVG)];
const offHere = (type, w) => w !== HOME && forWorld(CFG.buildings[type].cantBuild, w.key);   // another world: the card stays, dimmed, saying why
// the bar and the menu look like the world whose prices they show: its pictures, on its colour
const dressCards = (el, w) => { el.classList.toggle('away', w !== HOME); el.style.setProperty('--card', w.look.card || ''); };
function renderBuildBar() {
  const wrap = $('build'), w = WORLD[shownWorld()];
  wrap.innerHTML = '';
  dressCards(wrap, w);
  shownBar().slots.forEach((type, k) => {
    const el = document.createElement('div');
    if (!type || !CFG.buildings[type]) {           // nothing built here yet: a slot that opens the build menu
      el.className = 'bbtn empty';
      el.innerHTML = `<div class="key">${SLOT_KEYS[k]}</div><div class="tile">+</div><div class="name">Build</div><div class="sname">Build</div>`;
      el.title = w !== HOME ? `Your latest ${w.name} builds go here` : 'Your latest builds go here';
      el.addEventListener('click', () => toggleBuildMenu(true));
      return wrap.appendChild(el);
    }
    const b = CFG.buildings[type];
    const off = offHere(type, w);
    el.className = 'bbtn' + (game.tool === type ? ' sel' : '') + (k >= 3 ? ' recent' : '') + (off ? ' nothere' : ''); el.dataset.type = type;
    if (off) el.title = `Not on ${w.the}: ${off}`;
    const cost = Object.entries(shownCost(type)).map(([r, n]) =>
      `<span data-r="${r}" data-n="${n}">${SVG[RES_ICON[r]]}${n}</span>`).join('');
    el.innerHTML = `<div class="key">${SLOT_KEYS[k]}</div><div class="tile">${cardIcon(type, w.key)}</div>
      <div class="name">${b.bar || b.name}</div><div class="sname">${barShort(type)}</div>${off ? `<div class="cost off">Not on ${w.name}</div>` : `<div class="cost">${cost}</div>`}`;
    el.addEventListener('click', e => { if (!touchPick(e) || !isUnlocked(type, ME)) setTool(game.tool === type ? null : type); });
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
  const closeCard = () => { if (camRide && camRide.o === inspected && !game.flying) camRide = null; inspect(null); cardClosedAt = performance.now(); };
  const ix = document.querySelector('#inspect .ix');
  ix.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); closeCard(); });
  ix.addEventListener('click', closeCard);         // keyboard (Enter on the focused X)
  // buttons on a card (rebuilt as the numbers change, so catch the press itself)
  $('inspect').addEventListener('pointerdown', e => {
    const btn = e.target.closest && e.target.closest('[data-act]'), what = btn && btn.dataset.act, o = inspected;
    if (!what || btn.disabled || !o) return;
    e.preventDefault();
    if (what === 'truce' && o.rival) { o.sentAt = performance.now(); act({ t: 'truce', to: o.rival }); updateInspect(); }
    else if (what === 'untruce' && o.rival) act({ t: 'untruce', to: o.rival });
    else if (what === 'war' && o.rival) act({ t: 'war', to: o.rival });
    else if (what === 'repair' && o.type === 'settlement') act({ t: 'repair', i: o.i });
    else if (what === 'supplies' && isMine(o.i)) { closeCard(); return openSupplyPanel(countryAt(o.i)); }
    else if (what === 'showorders') { $('inspect').classList.add('more'); updateInspect(); }
    else if (what === 'citypage') { cityPage = btn.dataset.n; updateInspect(); }
    else if (what === 'district') act({ t: 'district', i: o.i, choice: btn.dataset.n });
    else if (what === 'order') act({ t: 'order', i: o.i, order: btn.dataset.n });
    else if (what === 'makeRig' && o.type === 'camp') act({ t: 'build', type: 'rig', i: o.i });
    else if (what.startsWith('industry-')) act({ t: 'industry', i: o.i, choice: what.slice(9) });
    else if (what === 'stockpile') act({ t: 'stockpile', i: o.i, on: !countryAt(o.i).stockpile });
    else if (what === 'grid') act({ t: 'grid', i: o.i, on: !countryAt(o.i).machinesFirst });
    else if (what === 'upgrade' && (o.type === 'settlement' || o.type === 'turret' || o.type === 'ruin')) act({ t: 'upgrade', i: o.i });
    else if ((what === 'ferryon' || what === 'ferryoff') && o.type === 'pad') act({ t: 'ferry', i: o.i, on: what === 'ferryon' });
    else if (what === 'stops') stopsOf = stopsOf === o ? null : o;
    else if (what.startsWith('stop:')) { stopsOf = null; act({ t: 'shuttle', i: o.i, to: +what.slice(5) }); }
    else if (what === 'launch' && (o.type === 'station' || o.type === 'port')) launchFrom(o);
    else if (what === 'pad' && o.type === 'pad') openDest('rocket', o);
    else if (what === 'padpause' && o.type === 'pad') act({ t: 'padpause', i: o.i });
    else if (what === 'docksend' && o.type === 'dock' && o.ship) openDest('ship', o);
    else if ((what === 'dockbuild' || what === 'dockpause' || what === 'docklaunch') && o.type === 'dock') act({ t: 'dock', i: o.i, a: what === 'dockbuild' ? 'build' : what === 'docklaunch' ? 'launch' : 'pause' });
    else if ((what === 'wallone' || what === 'wallall') && o.wall) act({ t: 'unwall', i: o.i, all: what === 'wallall' });
    else if (what === 'redest' && kindOf(o) === 'exp' && !o.done) openDest(o.kind, null, o);
    else if (what === 'aim') { toggleAim(btn.dataset.n === 'nuke' ? 'nuke' : 'missile'); if (game.aiming) return inspect(null); }   // (phones: the card's Fire / Nuke)
    updateInspect();
  });
}
function setTool(t) {
  if (t && !isUnlocked(t, ME)) return toast(lockedWhy(CFG.buildings[t]));
  game.tool = t;
  game.bridgeStart = null;
  if (t) { game.aiming = false; closeDest(); toggleRides(false); }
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
  for (const t of tabTypes(tab)) if (isUnlocked(t, ME)) game.seenTech.add(t);
  renderNewBadges();
}
// the count of NEW buildings on the Build buttons
function renderNewBadges() {
  const n = newCount(Object.keys(CFG.buildings).filter(t => t !== 'ruin'));
  for (const el of document.querySelectorAll('.newn')) el.textContent = !n ? '' : el.closest('#tbar, #mt-all') ? String(n) : `${n} new`;   // the phone's buttons are tight
}
const bmSub = C => `Your empire: ${fmtNum(game.population)} people (peak ${fmtNum(game.peakPop)}) · building in ${C ? C.short : '-'}`;
const bmToGo = b => b.landing ? (landedOn(b.landing, ME) ? `🔒 at ${fmtNum(b.peak || 0)} people · ${fmtNum(Math.max(1, Math.ceil((b.peak || 0) - game.peakPop)))} to go` : `🔒 Land on ${WORLD[b.landing].the} to unlock`) : `🔒 at ${fmtNum(b.unlock)} people · ${fmtNum(Math.max(1, Math.ceil((b.unlock || 0) - game.peakPop)))} to go`;
// the open menu's live numbers, changed in place (no rebuild, so hover and clicks aren't disturbed)
function updateBuildMenu() {
  const C = activeCountry(), sub = $('bm-sub'), t = bmSub(C);
  if (sub.textContent !== t) sub.textContent = t;
  for (const el of document.querySelectorAll('#bm-grid .bm-card')) {
    const b = CFG.buildings[el.dataset.type];
    for (const c of el.querySelectorAll('.cost span[data-r]')) c.classList.toggle('no', !!C && C.res[c.dataset.r] < +c.dataset.n);
    if (el.classList.contains('locked') && !el.classList.contains('nothere')) { const st = el.querySelector('.bm-status'), tt = bmToGo(b); if (st.textContent !== tt) st.textContent = tt; }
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
  const grid = $('bm-grid'), w = WORLD[shownWorld()];
  grid.innerHTML = '';
  dressCards(grid, w);
  const sub = document.createElement('div');
  sub.className = 'bm-catgrid';
  grid.appendChild(sub);
  for (const type of tabTypes(BUILD_TABS.find(t => t.id === menuTab) || BUILD_TABS[0])) {
    const b = CFG.buildings[type], open = isUnlocked(type, ME), slot = shownBar().slots.indexOf(type);
    const el = document.createElement('div');
    const off = offHere(type, w);
    el.className = 'bm-card' + (open ? '' : ' locked') + (off ? ' nothere' : '') + (game.tool === type ? ' sel' : '') + (isNewTech(type) ? ' new' : '');
    el.dataset.type = type;
    const cost = Object.entries(shownCost(type)).map(([r, n]) =>
      `<span data-r="${r}" data-n="${n}" class="${C && C.res[r] < n ? 'no' : ''}">${SVG[RES_ICON[r]]}${n}</span>`).join('');
    el.innerHTML = `<div class="tile">${cardIcon(type, w.key)}</div>
      <div class="bm-body"><div class="bm-name">${b.name}${isNewTech(type) ? ' <span class="tag-new">NEW</span>' : ''}${slot >= 0 ? ` <span class="bm-key" title="on your bar">${SLOT_KEYS[slot]}</span>` : ''}</div>
      <div class="bm-desc">${descOf(type)}</div>
      <div class="bm-foot"><div class="cost">${cost}</div>
      <div class="bm-status">${off ? `Not on ${w.the} · ${off}` : open ? (type === 'settlement' ? `houses ${CFG.settlement.levels[0].housing} · ${b.people} settlers` : b.gen ? `+${genOn(type, w)} MW` : b.workers ? `${b.workers} workers` : 'Unlocked') : bmToGo(b)}</div></div></div>`;
    if (open) el.addEventListener('click', e => { if (touchPick(e)) toBar(type); else { pickToBar(type); setTool(type); } toggleBuildMenu(false); });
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
const ttSub = () => { const B = Object.keys(CFG.buildings).filter(t => t !== 'ruin'); return `Peak population ${fmtNum(game.peakPop)} · ${B.filter(t => isUnlocked(t, ME)).length} of ${B.length} buildings unlocked`; };
// city levels that unlock with the empire (each world's great city: the Moonopolis) show in the tree too, beside the buildings of their tier
const techLevels = () => CFG.settlement.awayLevels.map((L, j) => ({ L, lvl: j + 1 })).filter(o => o.L.peak).flatMap(({ L, lvl }) => AWAY.filter(w => w.topCity).map(w => ({ key: `level:${w.key}`, lvl, unlock: L.peak, name: w.topCity, on: w.name,
  icon: SVG[pictureFor('settlement', w.key, 'map', SVG, lvl - 1)],
  desc: `A city level, not a building: on ${w.the}, open ${withA(levelNameOn(lvl - 1, w))}'s card and upgrade it. It houses ${fmtNum(L.housing)} people under glass domes (${withA(levelNameOn(lvl - 1, w))}: ${fmtNum(levelIn(CFG.settlement.awayLevels, lvl - 1).housing)}), protects ${L.zone} tiles, stores ${+(L.store / levelIn(CFG.settlement.awayLevels, lvl - 1).store).toFixed(1)}× as much and takes ${L.hits} missiles to destroy. Its life support runs on ${fmtNum((L.housing - L.base) / L.perMW)} MW, a whole fusion plant's worth: short of power, its domes stay partly empty, like any city's. Needs a fusion plant in the same colony.`,
  cost: forWorld(L.cost, w.key) })));
function renderTechTree() {
  const peak = game.peakPop, B = CFG.buildings, LV = techLevels();
  const tiers = [...new Set([...Object.values(B).filter(b => b !== B.ruin).map(b => b.unlock || 0), ...LV.map(o => o.unlock)])].sort((a, b) => a - b);
  $('tt-sub').textContent = ttSub();
  const list = $('tt-list');
  list.innerHTML = '';
  tiers.forEach((u, j) => {
    const reached = peak >= u, prev = j ? tiers[j - 1] : 0, nextU = tiers[j + 1];
    const isNext = !reached && peak >= prev;
    // the rail down to the next tier fills as the population climbs toward it
    const fill = nextU === undefined ? 0 : peak >= nextU ? 100 : reached ? clamp((peak - u) / (nextU - u), 0, 1) * 100 : 0;
    const types = Object.keys(B).filter(t => t !== 'ruin' && (B[t].unlock || 0) === u);
    const row = document.createElement('div');
    row.className = 'tt-row' + (reached ? ' done' : isNext ? ' next' : '');
    if (isNext) { row.dataset.u = u; row.dataset.prev = prev; }
    row.innerHTML = `<div class="tt-rail"><div class="tt-dot"></div>${nextU === undefined ? '' : `<div class="tt-line"><i style="height:${fill}%"></i></div>`}</div>
      <div class="tt-main"><div class="tt-pop">${u ? `${fmtNum(u)} people` : 'Start'}
        <span class="tt-state">${reached ? '✓ Unlocked' : isNext ? `${fmtNum(Math.ceil(u - peak))} more people` : '🔒 Locked'}</span></div>
        ${isNext ? `<div class="tt-bar"><i style="width:${clamp((peak - prev) / (u - prev), 0, 1) * 100}%"></i></div>` : ''}
        <div class="tt-items"></div></div>`;
    const items = row.querySelector('.tt-items');
    for (const t of types) {
      const el = document.createElement('button');
      el.className = 'tt-item' + (isUnlocked(t, ME) ? '' : ' locked') + (techSel === t ? ' on' : '');
      el.innerHTML = `<span class="tile">${cardIcon(t)}</span>${B[t].name}${isNewTech(t) ? ' <span class="tag-new">NEW</span>' : ''}`;
      el.addEventListener('click', () => { techSel = techSel === t ? null : t; renderTechTree(); });
      items.appendChild(el);
    }
    for (const o of LV.filter(o => o.unlock === u)) {
      const el = document.createElement('button');
      el.className = 'tt-item' + (peak >= o.unlock ? '' : ' locked') + (techSel === o.key ? ' on' : '');
      el.innerHTML = `<span class="tile">${o.icon}</span>${o.name}`;
      el.addEventListener('click', () => { techSel = techSel === o.key ? null : o.key; renderTechTree(); });
      items.appendChild(el);
      if (techSel === o.key) {
        const d = document.createElement('div');
        d.className = 'tt-detail';
        const cost = Object.entries(o.cost).map(([r, n]) => `<span>${SVG[RES_ICON[r]]}${fmtNum(n)}</span>`).join('');
        d.innerHTML = `<div class="tt-dhead"><b>${o.name}</b><span class="tt-tab">${o.on} city level</span></div><div>${o.desc}</div><div class="tt-dfoot"><div class="cost">${cost}</div></div>`;
        row.querySelector('.tt-main').appendChild(d);
      }
    }
    if (types.includes(techSel)) {
      const b = B[techSel], d = document.createElement('div');
      d.className = 'tt-detail';
      const cost = Object.entries(shownCost(techSel)).map(([r, n]) => `<span>${SVG[RES_ICON[r]]}${n}</span>`).join('');
      d.innerHTML = `<div class="tt-dhead"><b>${b.name}</b><span class="tt-tab">${tabOf(techSel).name} tab</span></div>
        <div>${descOf(techSel)}</div>
        <div class="tt-dfoot"><div class="cost">${cost}</div>${isUnlocked(techSel, ME) ? '<button class="tt-go">Build it</button>' : ''}</div>`;
      const go = d.querySelector('.tt-go');
      if (go) go.addEventListener('click', () => { const t = techSel; toggleTechTree(false); if (isUnlocked(t, ME)) pickToBar(t); setTool(t); });
      row.querySelector('.tt-main').appendChild(d);
    }
    list.appendChild(row);
  });
}


let toastTimer = 0;
// Messages. All news lands in the Messages list (newest first, with a time, an icon and its place). Only a few kinds also come
// out of the Messages bubble, one small box at a time, and go back in after a few seconds: click one to go to the place,
// or leave it: the bubble stays red with a number until you look. A kind can be silenced in the list.
//   toast('Not enough wood')                                   a hint: feedback on what you just tried; one slot, not kept
//   toast('You lost your capital', { alert: true, at: [x, y] }) an alert, with a place (good: true for good news)
//   toast('Rocket 3 landed', { list: true })                    only in the list
//   attacked(...)                                               your land is attacked: one alert per fight, which updates
// The owner decided what comes out (22 Dec 2026): attacks, cities lost, war and truce, your vehicles lost or stuck, saving
// trouble. Everything else is a list-only message or nothing: ask before adding one that comes out.
// Screen-only: nothing here touches the game itself.
const eventLog = [];                               // newest last: { id, msg, kind, cat, at, go, time, n, key, offer }
let logUnseen = 0, logOpen = false, logHot = false, msgId = 0, muteOpen = false;
const lastAlert = { msg: '', t: 0 };
const MSG_CATS = {
  war: ['⚔', 'Wars & truces'], attack: ['🛡', 'Attacks'], weapons: ['☢', 'Nukes & weapons'], space: ['🚀', 'Space'],
  trade: ['📦', 'Orders & shipping'], build: ['🏗', 'Building'], players: ['👤', 'Players'], other: ['•', 'Other'],
};
const MUTE_KEY = 'mc-msg-mute';
const msgMute = (() => { try { return new Set(JSON.parse(localStorage.getItem(MUTE_KEY)) || []); } catch (e) { return new Set(); } })();
const SPACE_WORDS = new RegExp(`rocket|station|warship|orbit|expedition|shuttle|space|${AWAY.map(w => w.name.toLowerCase()).join('|')}`);
function msgCat(msg) {
  const m = msg.toLowerCase();
  if (/truce|at war|declared war|massing troops/.test(m)) return 'war';
  if (/nuclear|fusion|nuke|bomb|missile|laser|meltdown|blast/.test(m)) return 'weapons';
  if (SPACE_WORDS.test(m)) return 'space';
  if (/attack|raid|pushing into|fallen|destroyed|ruins|wiped out|eliminated|defenders|took a |lost its|gone/.test(m)) return 'attack';
  if (/joined the world|left the world|welcome|is back/.test(m)) return 'players';
  if (/order|goods|supply|shipping|shipped|rail|on its way|lane/.test(m)) return 'trade';
  if (/built|capacity|homes|now a |now the |upgrade|rebuilt|bridge|demolished|joined /.test(m)) return 'build';
  return 'other';
}
// keep a message in the Messages tab (the same message again soon after: one row, counted)
function logMsg(msg, kind, opt = {}) {
  const cat = opt.cat || msgCat(msg), key = cat + '|' + msg.replace(/[\d.,]+/g, '#'), now = game.time;
  let e = null;
  if (opt.offer == null && !opt.fight) for (let j = eventLog.length - 1; j >= Math.max(0, eventLog.length - 8); j--) {
    const q = eventLog[j];
    if (q.key === key && q.offer == null && !q.fight && now - q.time < 120) { e = q; eventLog.splice(j, 1); break; }
  }
  if (e) Object.assign(e, { n: e.n + 1, msg, kind, time: now, at: opt.at || e.at, go: opt.go || null, seen: false });
  else e = { id: ++msgId, msg, kind, cat, key, at: opt.at || null, go: opt.go || null, time: now, n: 1, offer: opt.offer ?? null, fight: !!opt.fight };
  eventLog.push(e);
  if (eventLog.length > 80) eventLog.shift();
  if (!logOpen && kind !== 'info' && !msgMute.has(cat)) { logUnseen++; if (kind === 'alert') logHot = true; }
  renderLog();
  return e;
}
function toast(msg, opt) {
  if (PID !== ME && PID !== SYS) return;           // another player's action: its feedback belongs on their screen
  if (opt && opt.list) { logMsg(msg, 'info', opt); return; }
  if (!opt || !(opt.alert || opt.good)) {
    if ([...document.querySelectorAll('#inspect.open, #destban, #desthint, #destsend, #buildmenu.show')].some(c => c.getClientRects().length && c.textContent.includes(msg))) return;   // (the open card already says so)
    const box = $('toast');
    let el = box.querySelector('.tmsg.hint');
    if (!el) { el = document.createElement('div'); el.className = 'tmsg hint'; box.prepend(el); }
    el.textContent = msg;
    void el.offsetWidth; el.classList.add('show');   // (not on the next frame: in a paused tab that would come after the timer hid it)
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
    return;
  }
  const kind = opt.alert ? 'alert' : 'good', now = performance.now(), fight = opt.fight;
  if (!fight) {                                    // the same alert again within 8 s: once is enough
    if (lastAlert.msg === msg && now - lastAlert.t < 8000) return;
    lastAlert.msg = msg; lastAlert.t = now;
  }
  const e = logMsg(msg, kind, opt);
  if (fight) fight.e = e;
  if (msgMute.has(e.cat)) return;                  // silenced: only in the list
  popWait.push({ e, fight, first: !!fight || !!opt.urgent, born: now });
  stepNotifications();
}
// ---------- the box that comes out of the bubble: one at a time, attacks first ----------
const POP = { stay: 8000, turn: 4500, old: 30000 };   // ms: out alone; out while others wait; one that waited this long stays in the list
const popWait = [];
let popNow = null;
function stepNotifications() {
  const now = performance.now();
  if (popNow) {
    const p = popNow, held = (p.fight && !p.fight.off && p.fight.end > game.time && p.fight.end < game.time + FIGHT.warn + 2) || (!TOUCH && p.el.matches(':hover'));   // (counting down, or you're pointing at it)
    if (!held && now - p.at > (popWait.length ? POP.turn : POP.stay)) hidePop();
    else if (p.fight) popText(p);
  }
  if (popNow) return;
  while (popWait.length) {
    const k = Math.max(0, popWait.findIndex(p => p.first)), p = popWait.splice(k, 1)[0];
    if (now - p.born > POP.old || p.e.seen) continue;
    showPop(p);
    return;
  }
}
function showPop(p) {
  const el = p.el = document.createElement('div');
  el.className = `tmsg pop ${p.e.kind}`;
  el.innerHTML = `<span class="tx"><b></b><small></small></span>${p.e.at || p.e.go ? '<span class="tgo">›</span>' : ''}`;
  popText(p);
  el.addEventListener('pointerdown', ev => ev.stopPropagation());   // (a tap on it is its own, not the map's)
  el.addEventListener('click', () => { if (el.classList.contains('show')) { hidePop(); openMsg(p.e); } });
  $('toast').appendChild(el);
  void el.offsetWidth; el.classList.add('show');
  p.at = performance.now(); popNow = p;
}
function popText(p) {
  const [b, s] = p.fight ? fightText(p.fight) : [p.e.msg, ''], tb = p.el.querySelector('b'), ts = p.el.querySelector('small');
  if (tb.textContent !== b) tb.textContent = b;
  if (ts.textContent !== s) ts.textContent = s;
}
function hidePop() {                               // back into the bubble
  const { el } = popNow;
  popNow = null;
  el.classList.remove('show');
  setTimeout(() => el.remove(), 400);
}
// a message clicked, in its box or in the list: go to where it happened
function openMsg(e) {
  if (!e.seen) { e.seen = true; if (e.kind !== 'info' && logUnseen > 0 && !--logUnseen) logHot = false; }
  renderLog();
  if (!e.at && !e.go) return;
  const from = { x: cam.x, y: cam.y, zoom: cam.zoom, follow: cam.follow, offX: cam.offX, offY: cam.offY, free: flyFree };
  if (dest) closeDest();
  if (inspected) inspect(null);
  if (e.go) { if (e.go() === false) return; } else flyToSpot(e.at);
  if (e.at || e.look) offerBack(from);
}
// ...and Back: to what you were looking at before you went (the first one, if you went to several in a row)
let lookBack = null, lookBackTimer = 0;
function offerBack(from) {
  lookBack = lookBack || from;
  let el = $('lookback');
  if (!el) {
    el = document.createElement('button'); el.id = 'lookback'; el.type = 'button'; el.textContent = '‹ Back';
    el.addEventListener('pointerdown', ev => ev.stopPropagation());
    el.addEventListener('click', () => { el.blur(); goBack(); });
    $('toast').appendChild(el);
  }
  clearTimeout(lookBackTimer);
  lookBackTimer = setTimeout(dropBack, 45000);
}
function dropBack() { lookBack = null; clearTimeout(lookBackTimer); $('lookback')?.remove(); }
function goBack() {
  const b = lookBack;
  dropBack();
  if (!b) return;
  lookAway = null; camRide = null; cam.anim = null; flyFree = b.free; watched = null;
  if (b.follow && LOCK[b.follow]) { followBody(b.follow, { zoom: b.zoom, quiet: true }); cam.offX = b.offX; cam.offY = b.offY; applyFollow(); return; }
  stopFollow();
  if (game.flying && flyFree !== game.flying) { cam.zoom = b.zoom; rideWith(game.flying); } else flyCam(b.x, b.y, b.zoom);
}
// ---------- your land under attack ----------
// One alert per fight, which keeps up with it: who, where, on which world and what you've lost. A fight is one player's attack of
// one kind on one country of yours; it is over after a minute without anything happening, and only then can it alert again.
// kind: 'push' (over the border), 'land' (a truck, boat or rocket), 'shell' (mortars, missiles), 'shot' (a nuke, or a missile from
// another world), 'laser', 'ship' (your warship). It is called from the game's steps on every screen, and does nothing but on the
// screen of the player it happens to. `at`: a place on the map; `add`: what was lost, and what else to know
const FIGHT = { over: 60000, warn: 10 };           // ms without news; seconds before a landing that you hear of it
const fights = new Map();
const placeName = c => c ? c.short : 'your land';
const worldName = at => { const w = at && awayAt(...at); return w ? w.name : 'Earth'; };
const fightKey = (kind, by, c, at) => `${kind}|${by}|${kind === 'land' || kind === 'shot' ? Math.floor(at[0]) + ',' + Math.floor(at[1]) : c ? c.id : ''}`;
function attacked(pid, by, kind, at, c, add = {}) {
  if (pid !== ME || by === ME || !game.started) return;
  const now = performance.now(), key = add.key || fightKey(kind, by, c, at);
  let F = fights.get(key);
  const fresh = !F || F.off || now - F.last > FIGHT.over;
  if (fresh) fights.set(key, F = { kind, by, name: add.name || placeName(c), tiles: 0, wrecked: 0, hurt: 0, cities: 0 });
  if (F.end && !add.end && popNow && popNow.fight === F) popNow.at = now;   // (it has landed: time to read what you lost)
  F.last = now; F.at = at; F.dirty = true;
  F.end = add.end || 0;                            // (game time it lands: 0 once it has)
  for (const k of ['tiles', 'wrecked', 'hurt', 'cities']) F[k] += add[k] || 0;
  for (const k of ['what', 'note', 'go']) if (add[k] !== undefined) F[k] = add[k];
  if (!fresh) return;
  const text = fightText(F).join('. ');
  asPlayer(SYS, () => toast(text, { alert: true, cat: 'attack', at, go: F.go, fight: F }));
  if (F.go && F.e) F.e.look = true;
}
function fightText(F) {
  const who = F.by >= 0 ? playerName(F.by) : '', world = F.kind === 'ship' ? '' : worldName(F.at), left = F.end - game.time;
  const n = (k, one, many) => F[k] ? `${fmtNum(F[k])} ${F[k] === 1 ? one : many}` : '';
  const lost = [n('tiles', 'tile', 'tiles'), n('cities', 'city', 'cities'), n('wrecked', 'building', 'buildings')].filter(Boolean).join(', ');
  const sub = (...a) => [world, ...a].filter(Boolean).join(' · '), harm = sub(lost && lost + ' lost', n('hurt', 'hit', 'hits'));
  if (F.off) return [F.kind === 'land' ? `${Cap(F.what)} took nothing in ${F.name}` : `${Cap(F.what)} didn't hit ${F.name}`, sub(who)];
  if (F.end) return [F.kind === 'land' ? `${Cap(F.what)} heading for ${F.name}` : `${Cap(F.what)} flying at ${F.name}`, sub(who, `${F.kind === 'land' ? 'lands' : 'hits'} in ${Math.max(1, Math.ceil(left))} s`)];
  if (F.kind === 'land') return [`${who} landed a ${F.what} in ${F.name}`, sub(lost && lost + ' lost')];
  if (F.kind === 'push') return [`${who} is attacking ${F.name}`, sub(lost && lost + ' lost so far')];
  if (F.kind === 'shell') return [`${who || 'Someone'} is ${F.what === 'missile' ? 'firing missiles at' : 'shelling'} ${F.name}`, harm];
  if (F.kind === 'laser') return [`${who}'s warship is burning ${F.name}`, sub(lost && lost + ' lost')];
  if (F.kind === 'ship') return [`${F.name} is under attack`, [who, F.note].filter(Boolean).join(' · ')];
  return [`${/^[aeiou]/.test(F.what) ? 'An' : 'A'} ${F.what} hit ${F.name}`, harm];
}
// a tile of yours taken in a push, just before it changes hands
function landTaken(i, by, c) {
  const at = tileCenter(i), b = building[i] && buildingAt(i);
  attacked(ME, by, 'push', at, c, { tiles: 1 });
  if (b && b.type === 'settlement') asPlayer(SYS, () => toast(`${playerName(by)} took your ${cityName(b)} in ${placeName(c)}`, { alert: true, urgent: true, cat: 'attack', at }));
}
// your warship or rocket is being shot at: one alert, which takes you to it
function craftAttacked(f, by, note) {
  attacked(f.player ?? 0, by, 'ship', null, null, { key: `ship|${f.ship ? 's' + f.sn : f.n}`, note, name: vName(f), go: () => flyToCraft(f) });
}
// what a blast at (x, y) does to your things: look before, then call what this gives back once it has gone off
function blastWatch(x, y, m, Wp, R) {
  const was = [], cx = Math.floor(x), cy = Math.floor(y);
  let tiles = 0, c = null, wall = 0;
  for (const i of blastTiles(cx, cy, Wp, R)) {
    if (owner[i] !== ME + 1) continue;
    c = c || countryAt(i);
    if (Wp.wipe) tiles++;
    if (wallAt[i]) wall++;
    const b = building[i] && buildingAt(i);
    if (b) was.push([b, b.type, b.dmg || 0, b.harm || 0]);
  }
  if (!tiles && !was.length && !wall) return null;
  return wallHit => {
    const add = { tiles, wrecked: 0, hurt: wallHit && wall ? 1 : 0, cities: 0 }, by = shotPlayer(m), at = [cx + 0.5, cy + 0.5];
    for (const [b, type, dmg, harm] of was) {
      const gone = buildingAt(b.i) !== b;
      if (type === 'settlement' && (gone || b.type !== type)) add.cities++;
      else if (gone) add.wrecked++;
      else if ((b.dmg || 0) !== dmg || (b.harm || 0) !== harm) add.hurt++;
    }
    if (!add.tiles && !add.wrecked && !add.hurt && !add.cities) return;
    const shot = Wp.wipe || fights.has(fightKey('shot', by, c, at));
    attacked(ME, by, shot ? 'shot' : 'shell', at, c, { ...add, what: m.w === 'fusion' ? 'fusion blast' : m.w === 'meltdown' ? 'nuclear blast' : m.w === 'nuke' ? 'nuclear bomb' : m.w === 'missile' ? 'missile' : 'shell' });
  };
}
// would settlers of player pid landing on tile `to` take land of yours? (the land a new colony takes: arriveAs)
function landsOnYou(to, pid) {
  const how = landingAt(to, pid).how, r = CFG.outpostRadius, x = to % W, y = (to / W) | 0;
  if (how !== 'take' && how !== 'found') return null;
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (dx * dx + dy * dy > r * r + 1 || !inb(x + dx, y + dy)) continue;
    const t = idx(x + dx, y + dy);
    if (owner[t] === ME + 1 && enemyTile(t, pid)) return countryAt(t);
  }
  return null;
}
// what is about to come down on you (looked for twice a second, only on this screen)
let comingAt = 0;
function lookOut(now) {
  const seen = new Set();
  const coming = (kind, by, to, left, what, c) => {
    if (!c) return;
    const at = tileCenter(to);
    seen.add(fightKey(kind, by, c, at));
    attacked(ME, by, kind, at, c, { end: game.time + Math.max(0.01, left), what });
  };
  for (const e of game.expeditions) {
    const by = e.player ?? 0;
    if (e.done || by === ME || !e.way || e.to == null) continue;
    const left = wayLen(e.way) - e.wt;
    if (left <= FIGHT.warn) coming('land', by, e.to, left, e.kind, landsOnYou(e.to, by));
  }
  for (const f of game.flights) {
    const by = f.player ?? 0, T = f.trip;
    if (f.done || f.ship || by === ME || !T || !T.go) continue;
    const left = T.t0 + T.dur - game.time;
    if (left <= FIGHT.warn) coming('land', by, T.go.b, left, 'rocket', landsOnYou(T.go.b, by));
  }
  const inReach = (x, y, w) => { for (const i of blastTiles(Math.floor(x), Math.floor(y), CFG.weapons[w], blastR(w, x, y))) if (owner[i] === ME + 1) return countryAt(i); return null; };
  for (const m of game.missiles) {
    if (m.done || m.w !== 'nuke' || m.ship != null || shotPlayer(m) === ME) continue;
    coming('shot', shotPlayer(m), idx(Math.floor(m.x1), Math.floor(m.y1)), m.dur * (1 - m.t), 'nuclear bomb', inReach(m.x1, m.y1, m.w));
  }
  for (const m of game.spaceShots || []) {
    if (m.done || !m.goal || m.player === ME) continue;
    let left = 0;
    while (left < 300 && shotDist(m, m.age + left) < m.goal[2]) left++;
    coming('shot', m.player, idx(m.goal[0], m.goal[1]), left, m.w === 'nuke' ? 'nuclear bomb' : 'missile', inReach(m.goal[0], m.goal[1], m.w));
  }
  // one that was on its way and is gone without hitting you: shot down, sent elsewhere, or it took nothing of yours
  for (const [k, F] of fights) if (F.end && !F.off && !seen.has(k)) { F.off = true; F.dirty = true; if (popNow && popNow.fight === F) popNow.at = now; }
}
// each tenth of a second, from the main loop
function alertsUI() {
  const now = performance.now();
  if (now - comingAt > 500) {
    comingAt = now;
    if (game.started && !game.over) lookOut(now);
    for (const [k, F] of fights) {
      if ((F.dirty || F.end) && F.e) {
        F.dirty = false; F.e.msg = fightText(F).join('. '); F.e.at = F.at;
        const row = logOpen && $('loglist').querySelector(`[data-id="${F.e.id}"] .lmt`);
        if (row) row.textContent = F.e.msg;        // (in place: a rebuilt list would lose a click halfway)
      }
      if (now - F.last > FIGHT.over) fights.delete(k);
    }
  }
  stepNotifications();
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
if (!tipStore.early && tipStore.prog && tipStore.prog.step >= 4) for (const id of ['grow', 'wood']) tipDone.add(id);
// every new game starts the tips over from Tip 1 (× hides them for that game only); a resumed save carries on
if (!RESUME && !ARENA) { tipDone.clear(); tipSeen.clear(); tipStore.off = false; saveTips(); }
const newPlayer = !tipDone.has('grow') && !tipStore.off;
function saveTips() {
  tipStore.seen = [...tipSeen]; tipStore.early = [...tipDone]; delete tipStore.prog;
  try { localStorage.setItem(TIP_KEY, JSON.stringify(tipStore)); } catch (e) { /* storage blocked: tips just come back */ }
}
const tips = { cur: null, began: 0, pushed: false, pushes: 0, had: 0, levels: null, flash: null, shown: '', on: '', full: null, dragged: false, ev: {}, spot: {}, mark: -1, markKey: '', flown: '' };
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
// is a city of yours full, with a next level that is `ok`?
const tipFull = ok => myOfType('settlement').some(b => (b.pop || 0) >= settlementCap(b) - 0.5 && (step => step && !step.lock && ok(step))(upgradeStep(cityLevel(b), b.i)));
// does your land reach the sea anywhere? (checked at most every 2 seconds)
function tipCoast() {
  const now = performance.now(), c = tips.spot.coast;
  if (c && now - c.t < 2000) return c.v;
  let v = false;
  for (let i = 0; i < DISK_H * W && !v; i++) if (owner[i] === ME + 1 && isCoastal(i)) v = true;
  tips.spot.coast = { t: now, v };
  return v;
}
const tipPhone = () => phoneUI();
const tipFits = s => !s.phone || TOUCH;            // phone-only tips (how to drag a building out) don't apply with a mouse
// the opening, in order. info: just read it (closes by itself after a while, no "done!")
const EARLY = [
  { id: 'grow', icon: 'settlement', title: 'Grow your land',
    text: () => say(`Everything inside your border is yours, and your town houses your people. Click just outside the border to expand: some of your people walk out and take the land.`,
      `Everything inside the blue border is yours. Tap outside it (the ring) to expand: some of your people walk out and take the land.`),
    mark: () => TOUCH && tipGrowSpot(), done: () => tips.pushed },
  // Build: from opening the build menu (phones with the bar folded) to a Logger's cabin on the ringed trees
  { id: 'wood', icon: 'cabin', book: { title: 'Build', text: () => `${say(`Click the Logger's cabin at the bottom, then click`, tipTabs() ? `Tap Build to open the build bar, then drag the Logger's cabin onto` : `Drag the Logger's cabin from the bar onto`)} a forest inside your land. ${say('', 'It floats a little above your finger so you can see it: line up the cabin, not your finger. ')}No forest in your land yet? Push toward the dark green trees first.` },
    hl: () => tipSpot('cabin') && (tipTabs() && !buildTabOpen() ? 'tab:build' : 'cabin'), title: () => tipSpot('cabin') ? "Build a Logger's cabin" : 'Grow toward the trees',
    text: () => tipSpot('cabin') ? say(`There's a forest in your land (the ring). Click the Logger's cabin at the bottom, then click the trees in the ring.`,
        tipTabs() && !buildTabOpen() ? `There's a forest in your land (the ring). Your buildings are in the build menu: tap Build at the bottom to open it.`
        : `Drag the Logger's cabin onto the trees in the ring. It floats above your finger so you can see it: line up the cabin, not your finger, then let go.`)
      : say(`You can only build on your own land. Click toward the trees in the ring to expand onto them, then build a Logger's cabin there.`,
        `You can only build on your own land. Tap toward the trees in the ring to expand onto them, then build a Logger's cabin there.`),
    mark: () => tipForestSpot(), when: () => !cam.follow && !game.flying && countryWorld(activeCountry()) === HOME,   // (trees grow at home only: it waits while you fly a rocket, or are on, or look at, another world)
    start: () => { tips.had = myOfType('cabin').length; }, done: () => myOfType('cabin').length > tips.had },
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
  { id: 'sea', icon: 'port', hl: () => 'port', title: 'The sea', after: 'wood', when: tipCoast,
    text: () => `You can't push over water. ${say('Build', 'Drag')} a Port onto your coast, then ${say('click', 'tap')} it, press Send boat and pick a coast.`,
    start: () => { tips.ev.ports = myOfType('port').length; }, done: () => myOfType('port').length > tips.ev.ports },
  // a full city with no power for the next level: power first (the next tip is the upgrade itself)
  { id: 'power', icon: 'burner', title: 'Power comes first', after: 'wood',
    hl: () => tipTabs() && !buildTabOpen() ? 'tab:build' : 'burner',
    when: () => countryWorld(activeCountry()) === HOME && tipFull(step => step.power) && !tipFull(step => !step.power),
    text: () => `Your city is full. To upgrade it you need power first: ${say('click the Wood burner at the bottom, then a free spot on your land', `${tipTabs() && !buildTabOpen() ? 'tap Build at the bottom, then drag' : 'drag'} the Wood burner onto your land`)}.`,
    done: () => !tipFull(step => step.power) || tipFull(step => !step.power) },
  { id: 'upgrade', icon: 'settlement', title: 'Upgrade a full city', after: 'wood',
    when: () => tipFull(step => !step.power),
    text: () => `A city is full. ${say('Click', 'Tap')} it and press Upgrade to fit more people.`,
    start: () => { tips.levels = myCityLevels(); },
    done: () => { const now = myCityLevels(); return Object.keys(now).some(i => tips.levels[i] && now[i] > tips.levels[i]); } },
  { id: 'district', icon: 'settlement', info: true, title: 'Specialize your towns', after: 'wood',
    when: () => myOfType('settlement').some(b => cityRank(b) >= 3 && !b.district),
    text: () => `Open a Town or larger city${say('', ' and tap ⓘ')}. Choose District for industry, trade or defense. Economy shows what your country spends on growth and power.`,
    done: e => game.time - e.at > 18 || myOfType('settlement').some(b => b.district) },
  { id: 'shifts', icon: 'cabin', info: true, title: 'Improve a busy site', after: 'wood',
    when: () => peakOf(ME) >= CFG.industry.efficient.peak,
    text: () => 'Select a logging cabin or mining rig to raise output by 50%. At 3,000 people you can add a second shift that uses more workers or power.',
    done: e => game.time - e.at > 18 || game.buildings.some(b => b.industry && owner[b.i] === ME + 1) },
  // phones (now: shown straight away, ahead of the opening, while it applies)
  { id: 'demolish', icon: 'settlement', info: true, phone: true, now: true, title: 'Demolish a building', after: 'grow',
    when: () => ownCardOpen() && tipRoom(),
    text: () => `Hold your finger on one of your buildings on the map to demolish it: a ring fills, then it goes. Lift or move your finger to cancel.`,
    done: () => !ownCardOpen() },
  { id: 'truce', icon: 'settlement', info: true, phone: true, title: 'Talk to a country', after: 'grow',
    when: () => tipAtWar(),
    text: () => `Hold your finger on a country's name on the map to open its card: offer a truce, or declare war. A quick tap on their land attacks.`,
    done: e => tips.nameHeld || game.time - e.at > 20 },
];
// at war with another player?
const tipAtWar = () => Object.keys(game.pwar || {}).some(k => game.pwar[k] && k.split('|').includes('p' + ME));
// your own building's card is open (one you could demolish)
const ownCardOpen = () => { const o = inspected; return !!o && kindOf(o) === 'building' && !o.rival && o.type !== 'ruin' && isMine(o.i); };
// one tip per thing you can place: what it's for and how to put it down (`howTo` in items.js; some read differently on a phone)
const howTo = type => { const h = CFG.buildings[type].howTo; return typeof h === 'function' ? h() : h; };
const BOOK_FIRST = ['settlement', 'cabin', 'camp', 'extractor'];   // in the tip book cities and collectors come first, then the rest as in items.js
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
  let ev = null, urgent = null;                    // the ones that come up by themselves
  for (const e of EVENT_TIPS) {
    if (tipDone.has(e.id) || !tipDone.has(e.after) || !tipFits(e)) continue;
    if (!tips.ev[e.id]) { if (!e.when()) continue; tips.ev[e.id] = { at: game.time }; if (e.start) e.start(); }
    if (e.done(tips.ev[e.id])) { tipFinish(e, 'v' + e.id); continue; }
    if (e.now) { if (!urgent) urgent = e; } else if (!ev) ev = e;
  }
  if (tips.flash && performance.now() < tips.flash.until) return { key: 'f' + tips.flash.title, done: true, title: tips.flash.title, icon: null };
  tips.flash = null;
  const t = game.tool, fits = x => !t || t === x.icon;
  if (urgent) return { key: 'v' + urgent.id, title: tipTitle(urgent), icon: urgent.icon, text: urgent.text() };
  if (ev && ev.id === 'store' && fits(ev)) return { key: 'vstore', title: tipTitle(ev), icon: ev.icon, text: ev.text() };
  if (s && (!s.when || s.when()) && fits(s)) return { key: 'e' + s.id, start: true, info: s.info, n: EARLY.filter(tipFits).indexOf(s) + 1, title: tipTitle(s), icon: s.icon, text: s.text(), hl: s.hl && s.hl(), mark: s.mark };
  if (ev && fits(ev)) return { key: 'v' + ev.id, title: tipTitle(ev), icon: ev.icon, text: ev.text(), hl: ev.hl && ev.hl() };
  if (t && howTo(t) && !tipSeen.has(t)) return { key: 'b' + t, type: t, title: CFG.buildings[t].name, icon: pictureFor(t, barWorld, 'card', SVG), world: barWorld, text: howTo(t) };   // (as it looks on the world you're building on)
  return null;
}
function updateTips() {
  const tip = currentTip(), box = $('tip');
  for (const el of $('build').children) el.classList.toggle('tipme', !!(tip && tip.hl && el.dataset.type === tip.hl && !game.tool));
  for (const el of $('mtabs').children) el.classList.toggle('tipme', !!(tip && tip.hl === 'tab:' + el.dataset.tab));
  tipMark(tip);
  const key = tip ? tip.key + '|' + tip.title + '|' + tip.text + '|' + tip.icon : '';   // (a tip's words can change: "grow toward the trees" becomes "more wood")
  tipOverCard(box, tip);
  if (key === tips.shown) return;
  tips.shown = key; tips.on = tip ? tip.key : ''; tips.onTitle = tip ? tip.title : '';
  box.hidden = !tip;
  if (!tip) return;
  box.classList.toggle('done', !!tip.done);
  box.classList.remove('pop'); void box.offsetWidth; box.classList.add('pop');
  box.innerHTML = tip.done
    ? `<div class="tip-ok">✓</div><div class="tip-main"><div class="tip-t">${tip.title}: done!</div></div>`
    : `<div class="tip-ic"${tip.world && WORLD[tip.world] && WORLD[tip.world].look.card ? ` style="background:${WORLD[tip.world].look.card}"` : ''}>${SVG[tip.icon] || ''}</div>
      <div class="tip-main">
        <div class="tip-t"><span class="tip-n">${tip.start ? `Tip ${tip.n} of ${EARLY.filter(tipFits).length}` : tip.type ? 'How to build' : 'Tip'}</span>${tip.title}</div>
        <div class="tip-d">${tip.text}</div>
        <div class="tip-btns">${tipButton(tip)}</div>
      </div>
      <button class="tip-x" title="${tip.start && tip.n <= TIP_X_SKIPS ? 'Skip this tip' : `Hide tips for this game (bring them back under ${say('Build menu', 'Menu')} → Tips)`}">×</button>`;
  box.dataset.key = tip.key; box.dataset.n = tip.start ? tip.n : '';
}
// ---------- phones: the opening's "tap here" ring on the map (screen only: it never touches the game) ----------
const tipTabs = () => phoneUI();           // phones held upright: the bottom sheet has the Build / Players / Menu tabs
const buildTabOpen = () => $('bottom').dataset.tab === 'build';
// the part of the screen a ring may sit in: under the top bar, above the bottom bar, off the edges, and not under the tip box
// ([top, bottom, the tip's box]; upright phones: the tip spans the width, so that's simply above it)
function tipClearBand() {
  const box = $('tip'), r = !box.hidden && box.getBoundingClientRect(), tr = r && r.height ? r : null;
  let bot = $('bottom').getBoundingClientRect().top - 34;
  if (tr && tr.left < 40 && tr.right > cw - 40) bot = Math.min(bot, tr.top - 34);
  return [$('topbar').getBoundingClientRect().bottom + 30, bot, tr];
}
const tileXY = i => [i % W + 0.5, ((i / W) | 0) + 0.5];
function inClearBand(i, band = tipClearBand()) {
  const [x, y] = toScreen(...tileXY(i)), r = band[2];
  if (r && x > r.left - 34 && x < r.right + 34 && y > r.top - 34 && y < r.bottom + 34) return false;
  return x > 34 && x < cw - 34 && y > band[0] && y < band[1];
}
const forestTypes = () => CFG.buildings.cabin.on;
// Tip 2: unclaimed land two tiles outside your border, in sight and clear of the tip, leaning toward the nearest trees
function tipGrowSpot() {
  const k = tips.spot.grow, now = performance.now();
  if (k && now - k.t < 600) return k.v;
  let v = -1;
  if (k && k.v >= 0 && !owner[k.v] && inClearBand(k.v)) v = k.v;   // (keep the ring where it is while it still does)
  else {
    const band = tipClearBand(), [ax, ay] = toWorld(34, band[0]), [bx, by] = toWorld(cw - 34, band[1]);
    const near = tipForestNear(), mid = toWorld(cw / 2, (band[0] + band[1]) / 2);
    let best = Infinity;
    for (let y = Math.max(1, Math.floor(ay)); y <= Math.min(DISK_H - 2, Math.ceil(by)); y++) for (let x = Math.max(2, Math.floor(ax)); x <= Math.min(W - 3, Math.ceil(bx)); x++) {
      const i = y * W + x;
      if (owner[i] || !isLand(i) || building[i]) continue;
      if (![-2, 2, -2 * W, 2 * W].some(d => owner[i + d] === ME + 1)) continue;
      if (!inClearBand(i, band)) continue;
      const g = near >= 0 ? near : null, sc = g != null ? (x - g % W) ** 2 + (y - ((g / W) | 0)) ** 2 : (x - mid[0]) ** 2 + (y - mid[1]) ** 2;
      if (sc < best) { best = sc; v = i; }
    }
  }
  tips.spot.grow = { t: now, v };
  return v;
}
// the unclaimed forest tile nearest your land where a cabin would work once it's yours (none of your cabins already reaches it)
function tipForestNear() {
  const k = tips.spot.fnear, now = performance.now();
  if (k && now - k.t < 1500) return k.v;
  const C = activeCountry(), home = C && game.buildings.find(b => b.type === 'settlement' && countryAt(b.i) === C);
  const hx = home ? home.i % W : cam.x, hy = home ? (home.i / W) | 0 : cam.y, R = CFG.collectorReach, on = forestTypes();
  const cabins = game.buildings.filter(b => b.type === 'cabin' && owner[b.i] === ME + 1);
  let v = -1, best = Infinity;
  for (const d of deposits) {
    if (!on.includes(d.type)) continue;
    for (const t of d.tiles) {
      if (owner[t] || building[t]) continue;
      const x = t % W, y = (t / W) | 0, sc = (x - hx) ** 2 + (y - hy) ** 2;
      if (sc >= best || cabins.some(b => (b.i % W - x) ** 2 + (((b.i / W) | 0) - y) ** 2 <= R * R)) continue;
      best = sc; v = t;
    }
  }
  tips.spot.fnear = { t: now, v };
  return v;
}
// Tip 4: a forest tile in your land where the cabin can go (the one nearest the middle of the screen), or else the nearest trees to expand onto
function tipForestSpot() {
  if (!tipSpot('cabin')) return tipForestNear();
  const k = tips.spot.fown, now = performance.now();
  if (k && now - k.t < 1000 && k.v >= 0 && !canBuild(k.v, 'cabin')) return k.v;
  const on = forestTypes(), band = tipClearBand(), mid = toWorld(cw / 2, (band[0] + band[1]) / 2);
  let v = -1, best = Infinity;
  for (const d of deposits) {
    if (!on.includes(d.type)) continue;
    for (const t of d.tiles) {
      if (owner[t] !== ME + 1 || canBuild(t, 'cabin')) continue;
      const sc = (t % W - mid[0]) ** 2 + (((t / W) | 0) - mid[1]) ** 2;
      if (sc < best) { best = sc; v = t; }
    }
  }
  tips.spot.fown = { t: now, v };
  return v;
}
// where the ring goes for the tip on screen; a spot out of sight or under the tip: the view glides there once
function tipMark(tip) {
  const i = tip && tip.mark && !tipStore.off ? tip.mark() : -1;
  tips.mark = typeof i === 'number' ? i : -1; tips.markKey = tip ? tip.key : '';
  if (tips.mark < 0 || barDrag || cam.anim || cam.follow || dest || watched) return;   // (nor while the view is locked onto another world)
  const fk = tips.markKey + ':' + tips.mark;
  if (tips.flown === fk || inClearBand(tips.mark)) return;
  tips.flown = fk;
  const band = tipClearBand(), [x, y] = tileXY(tips.mark), z = Math.max(cam.zoom, CFG.cityZoom);   // (no closer than it is: your land stays in view)
  flyCam(x, y - ((band[0] + band[1]) / 2 - ch / 2) / z, z, 0.6);   // (the spot lands in the middle of the clear part)
}
// the ring itself: pulsing, with a word above it
// flying a warship over a world: its nearest empty star dock, ringed where it can dock (green once slow enough),
// or an arrow at the screen's edge pointing to it when it's off the screen
function drawDockGuide() {
  const f = game.flying;
  if (!f || !f.ship || f.done || f.landed) return;
  const k = shipDockAt(f);
  if (!k) return;
  const [x, y] = toScreen(k.b.i % W + 0.5, ((k.b.i / W) | 0) + 0.5), ok = canShipDock(f), col = ok ? '#7be08a' : '#f2c14e';
  const top = (parseFloat(getComputedStyle(document.body).getPropertyValue('--top-h')) || 56) + 20;
  const pad = $('dpad'), bot = pad.classList.contains('show') && pad.offsetHeight ? pad.getBoundingClientRect().top - 16 : ch - 20;
  const x0 = 20, x1 = cw - 20, y0 = top, y1 = Math.max(top + 40, bot);
  ctx.save();
  ctx.font = '800 12px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.shadowColor = 'rgba(0,0,0,0.7)'; ctx.shadowBlur = 4;
  if (x >= x0 && x <= x1 && y >= y0 && y <= y1) {
    const r = Math.max(14, CFG.warship.dockSnap * cam.zoom), t = (performance.now() / 1100) % 1;
    ctx.lineWidth = 2; ctx.strokeStyle = col; ctx.setLineDash([6, 5]);
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]); ctx.globalAlpha = 1 - t;
    ctx.beginPath(); ctx.arc(x, y, 8 + t * 14, 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = 1; ctx.fillStyle = col; ctx.textBaseline = 'bottom';
    ctx.fillText(ok ? 'DOCK HERE' : 'STAR DOCK', x, y - r - 5);
  } else {
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, dx = x - cx, dy = y - cy;
    const s = Math.min(dx ? (dx > 0 ? x1 - cx : x0 - cx) / dx : Infinity, dy ? (dy > 0 ? y1 - cy : y0 - cy) / dy : Infinity);
    const ax = cx + dx * s, ay = cy + dy * s, a = Math.atan2(dy, dx);
    ctx.translate(ax, ay);
    ctx.fillStyle = col; ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 14, Math.sin(a) * 14);
    ctx.lineTo(Math.cos(a + 2.5) * 12, Math.sin(a + 2.5) * 12);
    ctx.lineTo(Math.cos(a - 2.5) * 12, Math.sin(a - 2.5) * 12);
    ctx.closePath(); ctx.fill();
    ctx.textBaseline = 'middle';
    ctx.fillText(`DOCK ${Math.round(k.d)}`, -Math.cos(a) * 34, -Math.sin(a) * 22);
  }
  ctx.restore();
}
function drawTipMark() {
  if (tips.mark < 0 || dest || $('tip').hidden) return;
  const [sx, sy] = toScreen(...tileXY(tips.mark)), f = (performance.now() / 1100) % 1, r = Math.max(cam.zoom * 0.7, 13);
  ctx.save();
  ctx.lineWidth = 3; ctx.strokeStyle = `rgba(242,193,78,${(1 - f) * 0.9})`;
  ctx.beginPath(); ctx.arc(sx, sy, r + f * 22, 0, Math.PI * 2); ctx.stroke();
  ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 4;
  ctx.lineWidth = 3; ctx.strokeStyle = '#f2c14e';
  ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#f2c14e'; ctx.beginPath(); ctx.arc(sx, sy, 3.5, 0, Math.PI * 2); ctx.fill();
  ctx.font = '800 12px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'; ctx.fillStyle = '#fff';
  ctx.fillText(tips.markKey === 'egrow' ? 'Tap here' : tipSpot('cabin') ? 'Cabin here' : 'Trees', sx, sy - r - 6);
  ctx.restore();
}
// phones, the Logger's cabin tip: a ghost of the cabin, with a finger dot under it, slides from its slot in the bar onto the
// ringed trees, fades and goes again; it floats above the finger as the real one does. Screen only, never in the way of a tap.
let tipGhostEl = null;
function tipGhost() {
  const slot = TOUCH && tips.markKey === 'ewood' && tips.mark >= 0 && !barDrag && !game.tool && !$('tip').hidden && !tipStore.off
    && tipSpot('cabin') && (!tipTabs() || buildTabOpen()) && $('build').querySelector('.bbtn[data-type="cabin"]');
  // (no ghost while the trees are out of sight)
  const r = slot && slot.getBoundingClientRect(), [tx, ty] = r ? toScreen(...tileXY(tips.mark)) : [0, 0];
  if (!r || !r.width || r.bottom > ch + 2 || r.top < 0 || tx < 10 || tx > cw - 10 || ty < 10 || ty > r.top) { if (tipGhostEl && tipGhostEl.style.display !== 'none') { tipGhostEl.style.display = 'none'; tips.ghostT = 0; } return; }
  if (!tipGhostEl) {
    tipGhostEl = document.createElement('div'); tipGhostEl.id = 'tipghost';
    tipGhostEl.innerHTML = `<div class="tg-line"></div><div class="tg-dot"></div><div class="tg-b">${SVG.cabin || ''}</div>`;
    document.body.appendChild(tipGhostEl);
  }
  const now = performance.now();
  if (!tips.ghostT) tips.ghostT = now;
  const T = 2600, p = ((now - tips.ghostT) % T) / T;
  const sx = r.left + r.width / 2, sy = r.top + r.height * 0.4, ease = q => q < 0.5 ? 2 * q * q : 1 - (-2 * q + 2) ** 2 / 2;
  // 0-.16 press the slot and lift the cabin off it; .16-.66 carry it over (finger under, cabin above); .66-.82 rest on the trees; then fade
  const lift = Math.min(1, p / 0.16), m = ease(Math.min(1, Math.max(0, (p - 0.16) / 0.5)));
  const fx = sx + (tx - sx) * m, fy = sy + (ty + DRAG_LIFT - sy) * m, gy = fy - DRAG_LIFT * lift;
  const op = p < 0.06 ? p / 0.06 : p > 0.82 ? Math.max(0, 1 - (p - 0.82) / 0.14) : 1;
  const st = tipGhostEl.style;
  st.display = ''; st.opacity = op.toFixed(3);
  st.setProperty('--fx', fx.toFixed(1) + 'px'); st.setProperty('--fy', fy.toFixed(1) + 'px');
  st.setProperty('--gy', gy.toFixed(1) + 'px'); st.setProperty('--ll', (fy - gy).toFixed(1) + 'px');
  st.setProperty('--sc', (p < 0.16 ? 0.85 + 0.15 * lift : 1).toFixed(3));
}
// phones: a card covers the tip's place, so tips hide while one is open; the demolish tip is about that card, so it sits just above it
// (a tall card leaves no room for it under the top bar and the messages button: then it waits for a shorter one)
const tipRoom = () => $('inspect').getBoundingClientRect().top - $('topbar').getBoundingClientRect().bottom > 196;
function tipOverCard(box, tip) {
  const card = $('inspect'), on = !!tip && tip.key === 'vdemolish' && phoneUI() && card.classList.contains('open') && tipRoom();
  const was = box.classList.contains('over-card');
  if (was !== on) box.classList.toggle('over-card', on);
  if (!on) { if (box.style.bottom) box.style.bottom = ''; return; }
  const par = box.offsetParent;
  if (par) box.style.bottom = Math.round(par.getBoundingClientRect().bottom - card.getBoundingClientRect().top + 8) + 'px';
  if (!was) requestAnimationFrame(() => { if (inspected && box.classList.contains('over-card')) keepAboveCard(inspected, box.getBoundingClientRect().top); });   // (the building stays in sight above the tip)
}
// the tip's own button: read it and move on ("Next tip"), or skip a step you'd rather not do now. (× hides tips altogether)
function tipButton(tip) {
  const last = tip.start && tip.n >= EARLY.filter(tipFits).length;
  return tip.start && !tip.info ? `<button class="tip-next quiet">Skip</button>`
    : `<button class="tip-next">${tip.start && !last ? 'Next tip' : 'Got it'}</button>`;
}
// × on the first few tips of the opening (by place, whatever they are) skips just that tip, as Skip does; later, × hides the tips for this game
const TIP_X_SKIPS = 2;
const tipXSkips = () => { const box = $('tip'), n = +box.dataset.n; return (box.dataset.key || '')[0] === 'e' && n >= 1 && n <= TIP_X_SKIPS; };
function closeTip(all) {
  const key = $('tip').dataset.key || '';
  if (all) {
    tipStore.off = true; saveTips();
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
}
// ---------- the tips book: every tip by topic (done, showing now, or still to come), every building you can build, and the on/off switch ----------
let bookOpen = false;
const BOOK = [['First minutes', ['grow', 'wood']], ['Building on a phone', ['demolish']], ['War and peace', ['truce']], ['Cities and industry', ['store', 'upgrade', 'district', 'shifts']], ['The sea', ['sea']]];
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
  html += '<div class="tb-sec">Campaigns</div>'
    + row('', '', 'Supply the front', 'On Earth, attacks beyond 12 tiles from a populated city cost more troops. A Workshop turns wood, stone and iron into field kits. Each equips 100 soldiers. Stockpile parts to pack kits four times faster.')
    + row('', '', 'Break a fortified city', 'Send five missiles to the same wall tile to open a breach. Bombard the city to reduce its defensive advantage. Captured cities need repairs and the retreating crews strip their equipment.')
    + row('', '', 'Watch your neighbors', 'Holding two recent captures can unite smaller rivals against you. Watch for the warning and offer a truce before they attack.');
  const types = [...new Set([...BOOK_FIRST, ...Object.keys(CFG.buildings)])].filter(t => CFG.buildings[t].howTo && isUnlocked(t, ME));
  html += `<div class="tb-sec">How to build</div>` + types.map(t => row('', '', CFG.buildings[t].name, howTo(t))).join('');
  html += `<div class="tt-note" style="margin:10px 0 8px">More buildings join this list as they unlock: see the Tech tree.</div>`;
  $('tb-list').innerHTML = html;
}
// fly the camera to a spot of the map on any world, close enough to see what's happening there
let lookAway = null;                               // the ship you fly, while the view is away from it at a message's place
function flyToSpot(at) {
  watched = null;
  if (game.flying) flyFree = lookAway = game.flying;
  if (awayAt(...at)) viewWorldAt(...at); else flyToSpace(at);
}
// ...or to your ship or rocket, wherever it is now
function flyToCraft(f) {
  if (f.done) return false;
  if (f === game.flying) { if (flyFree || lookAway) backToShip(); return false; }
  const w = awayOver(f);
  if (w) flyToSpot([f.gx, f.gy]); else { watched = null; if (game.flying) flyFree = lookAway = game.flying; flyToSpace([f.x, f.y]); }
}
function flyToSpace([x, y]) {
  stopFollow(); camRide = null;
  if (mapStage) { savedView = null; mapStage = 0; }
  flyCam(x, y, Math.max(cam.zoom, CFG.cityZoom * 1.6));
}
// a player's name tapped in a list of players: fly to where they are. Their capital, else their biggest city (on Earth
// first), else the spot they picked while a new game waits, else the middle of their land
function flyToPlayer(k) {
  const p = game.players && game.players[k];
  if (!p) return;
  const xy = i => [i % W + 0.5, ((i / W) | 0) + 0.5];
  let b = capitalOf(k);
  if (!b) {
    const mine = game.buildings.filter(c => c.type === 'settlement' && owner[c.i] === k + 1);
    const score = c => (awayAt(...xy(c.i)) ? 0 : 1e9) + cityRank(c) * 1e4 + (c.pop || 0);
    b = mine.reduce((a, c) => (!a || score(c) > score(a) ? c : a), null);
  }
  let at = b ? xy(b.i) : null;
  if (!at && game.lobby && game.lobby.at && game.lobby.at[k]) at = [game.lobby.at[k][0] + 0.5, game.lobby.at[k][1] + 0.5];
  if (!at) {
    const C = myCountries(k).find(c => c.tiles);
    if (C) at = [(C.box[0] + C.box[2]) / 2 + 0.5, (C.box[1] + C.box[3]) / 2 + 0.5];
  }
  const who = k === ME ? 'You' : p.name;
  if (!at) return toast(game.lobby ? `${who} hasn't picked a spot yet.` : `${who} has no land.`);
  flyToSpot(at);
}
function goToLastAlert() {
  for (const news of [true, false]) for (let j = eventLog.length - 1; j >= 0; j--) {
    const e = eventLog[j];
    if ((e.at || e.go) && (!news || e.kind === 'alert')) return openMsg(e);
  }
  toast('Nothing has happened yet that you could fly to.');
}
// the Messages tab: a button with a count of new messages (red while one is an alert), and the list it opens
function renderLog() {
  const list = $('loglist');
  if (!list) return;
  for (const btn of document.querySelectorAll('#msgbtn')) {
    const n = btn.querySelector('.logn');
    if (n) n.textContent = logUnseen ? (logUnseen > 99 ? '99+' : String(logUnseen)) : '';
    btn.classList.toggle('hot', logHot && logUnseen > 0);
    btn.classList.toggle('on', logOpen);
  }
  if (!logOpen) return;
  const keepScroll = list.scrollTop;
  list.innerHTML = `<div class="lhead"><b>Messages</b><button class="lmute${muteOpen ? ' on' : ''}" title="Choose which kinds pop up">Pop-ups</button><button class="lx" aria-label="Close">&times;</button></div>`
    + (muteOpen ? `<div class="lmutes"><div class="lmh">These may come out of the bubble (all are kept here either way):</div>${Object.entries(MSG_CATS).map(([k, [ic, name]]) =>
      `<button data-mute="${k}" class="${msgMute.has(k) ? 'off' : ''}">${ic} ${name}</button>`).join('')}</div>` : '');
  if (!eventLog.length) { list.insertAdjacentHTML('beforeend', '<div class="lempty">Nothing yet. Attacks, truces, wars, your trips and more show up here.</div>'); return; }
  for (let j = eventLog.length - 1; j >= 0; j--) {
    const e = eventLog[j], row = document.createElement('div');
    const offer = e.offer != null && game.offers.some(q => q.from === e.offer && q.to === ME);
    row.className = `lrow ${e.kind}${e.at || e.go ? ' go' : ''}${msgMute.has(e.cat) ? ' muted' : ''}`;
    row.dataset.id = e.id;
    row.innerHTML = `<span class="li">${MSG_CATS[e.cat][0]}</span><span class="lm"><span class="lmt"></span>${e.n > 1 ? ` <b class="lnum">×${e.n}</b>` : ''}`
      + `${offer ? '<span class="lans"><button class="ibtn lyes">Accept</button><button class="ibtn lno">Decline</button></span>' : ''}</span>`
      + `<span class="lt">${fmtTime(e.time)}</span>${e.at || e.go ? '<span class="tgo">›</span>' : ''}`;
    row.querySelector('.lmt').textContent = e.msg;
    list.appendChild(row);
  }
  list.scrollTop = keepScroll;
}
// one listener for the whole list (it's rebuilt as messages come in)
function onLogClick(ev) {
  const t = ev.target;
  if (t.closest('.lx')) return toggleLog(false);
  if (t.closest('.lmute')) { muteOpen = !muteOpen; return renderLog(); }
  const m = t.closest('[data-mute]');
  if (m) {
    const k = m.dataset.mute;
    if (msgMute.has(k)) msgMute.delete(k); else msgMute.add(k);
    try { localStorage.setItem(MUTE_KEY, JSON.stringify([...msgMute])); } catch (e) { /* storage blocked: for this visit only */ }
    return renderLog();
  }
  const row = t.closest('.lrow');
  if (!row) return;
  const e = eventLog.find(q => q.id === +row.dataset.id);
  if (!e) return;
  if (t.closest('.lyes, .lno')) {
    const q = game.offers.find(x => x.from === e.offer && x.to === ME);
    if (q) { act({ t: 'truceAns', from: q.from, yes: !!t.closest('.lyes') }); truceDone = q.from + '@' + q.until; }
    $('truce-ask')?.remove();
    e.offer = null;
    return renderLog();
  }
  if (!e.at && !e.go) return;
  toggleLog(false);                                // out of the way, so you see the place
  openMsg(e);
}
function toggleLog(on = !logOpen) {
  if (on && inspected) inspect(null);           // the history closes any open card
  logOpen = on; logUnseen = 0; logHot = false;
  if (on) for (const e of eventLog) e.seen = true;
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
    if (!list && C.supplyPlan?.targets[r] > C.res[r]) {
      const target = C.supplyPlan.targets[r];
      text = '↑ ' + fmtNum(target) + ' target';
      tip = `Waiting for ${fmtNum(Math.ceil(target - C.res[r]))} ${resWord(r)} to reach the stock target in ${C.short}. Open Supply to adjust it.`;
    }
    const key = text + '|' + tip;
    if (wayShown[r] === key) continue;
    wayShown[r] = key;
    el.textContent = text; el.title = tip;
    el.classList.toggle('on', !!text);
  }
}
// The HUD refreshes ten times a second: leave what hasn't changed alone (the storage bars, a button under a finger),
// and patch what has in place (patchHTML, as the cards do). Compares the HTML we last put there, never reads it back.
function setHudHTML(el, html, patch = true) {
  if (el.dataset.html === html) return false;
  if (patch) patchHTML(el, html); else el.innerHTML = html;
  el.dataset.html = html;
  return true;
}
const setHudText = (el, v) => { if (el.textContent !== v) el.textContent = v; };
const setHudTitle = (el, v) => { if (el.title !== v) el.title = v; };
let barWorld = 'base';
function updateHud() {
  const C = activeCountry();
  if (!C) return;                                  // game over: nothing left to show
  const now = shownWorld();                        // another world's prices: redraw the bar (and menu) when that changes
  if (now !== barWorld) { barWorld = now; renderBuildBar(); if (menuOpen) renderBuildMenu(); }
  if (menuOpen) updateBuildMenu();
  if (techOpen) {
    const t = ttSub(); if ($('tt-sub').textContent !== t) $('tt-sub').textContent = t;
    const nx = document.querySelector('#tt-list .tt-row.next[data-u]');   // the next tier's "N more people" and its bar keep up too
    if (nx) {
      const u = +nx.dataset.u, prev = +nx.dataset.prev, peak = game.peakPop, st = nx.querySelector('.tt-state'), bar = nx.querySelector('.tt-bar i');
      const txt = `${fmtNum(Math.max(0, Math.ceil(u - peak)))} more people`;
      if (st && st.textContent !== txt) st.textContent = txt;
      if (bar) bar.style.width = clamp((peak - prev) / (u - prev), 0, 1) * 100 + '%';
    }
  }   // the open tree's peak keeps up
  updateTips();
  const mine = myCountries(), alive = mine.length;
  setHudText($('val-country'), C.full);
  setHudText($('country-count'), alive > 1 ? `${mine.indexOf(C) + 1} of ${alive}` : '');
  const inc = incomingTo(C);
  const fromTxt = [...inc.bySrc].map(([s, n]) => `${s.short} (${fmtNum(n)})`).join(', ');
  if (!TOUCH) showOnWay(C);
  for (const r of ['wood', 'stone', 'iron']) {
    const amount = barNum(shownRes(C, r), BAR_FULL) + (inc[r] >= 1 && TOUCH ? `<span class="incoming" title="On its way${fromTxt ? ' from ' + fromTxt : ''}">+${fmtNum(inc[r])}</span>`
      : askOf(C, r) + orderOf(C, r) >= 1 ? `<span class="incoming" style="color:var(--bad)" title="${C.short} ordered ${Math.ceil(askOf(C, r) + orderOf(C, r))} ${r} from your empire: it comes by your supply lines as soon as a country can spare it">ordered</span>` : '');
    {                                               // every store has a ceiling: show it, and how full it is
      $('val-' + r).style.whiteSpace = 'nowrap';
      const cap = C.store ? C.store[r] : CFG.storage[r].base, f = clamp(C.res[r] / cap, 0, 1);
      setHudHTML($('val-' + r), amount + `<span style="font-size:12px;font-weight:600;opacity:0.65"> / ${barNum(cap)}</span>
        <div title="Storage: grows with the people your settlements can house" style="height:4px;width:100%;min-width:70px;background:rgba(255,255,255,0.14);border-radius:2px;margin-top:3px">
        <div style="height:100%;width:${(f * 100).toFixed(0)}%;background:${f >= 0.999 ? '#f2c14e' : { wood: '#56963f', stone: '#9aa1a8', iron: '#bd7b56' }[r]};border-radius:2px"></div></div>`);
    }
    const rate = C.rates[r];
    const el = $('rate-' + r);
    const homes = (C.settling || 0) * (CFG.growthSupplies.cost[r] || 0);
    const fuel = r === 'wood' ? (C.mw.burn || 0) + (C.mw.burnC || 0) : 0;
    setHudTitle(el, `+${(C.prod?.[r] || 0).toFixed(2)}/s produced · −${homes.toFixed(2)}/s growth${C.workCost?.[r] ? ' · −' + C.workCost[r].toFixed(2) + '/s workshops' : ''}${fuel ? ' · −' + fuel.toFixed(2) + '/s power' : ''}`);
    setHudText(el, `${rate < 0 ? '' : '+'}${rate.toFixed(1)}/s`);
    el.classList.toggle('zero', rate === 0);
    el.classList.toggle('neg', rate < 0);
  }
  {                                                 // helium-3 shows up once this country has some or mines it
    const u = C.res.helium || 0, rate = (C.rates || {}).helium || 0, show = u >= 0.01 || (C.prod && C.prod.helium > 0) || C.pw.rigDep.helium > 0 || C.pw.fusions > 0;
    $('res-helium').style.display = show ? '' : 'none';
    if (show) {
      const cap = storeOf(C, 'helium'), f = cap ? clamp(u / cap, 0, 1) : 0;
      $('val-helium').style.whiteSpace = 'nowrap';
      setHudHTML($('val-helium'), `${u < 10 ? u.toFixed(2) : barNum(u, BAR_FULL)}<span style="font-size:12px;font-weight:600;opacity:0.65"> / ${barNum(cap)}</span>
        <div title="Helium-3: from glittering deposits on the Moon and other worlds" style="height:4px;width:100%;min-width:70px;background:rgba(255,255,255,0.14);border-radius:2px;margin-top:3px">
        <div style="height:100%;width:${(f * 100).toFixed(0)}%;background:${f >= 0.999 ? '#f2c14e' : '#dfe6f5'};border-radius:2px"></div></div>`);
      const el = $('rate-helium');
      setHudText(el, `${rate < 0 ? '' : '+'}${rate.toFixed(3)}/s`);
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
      setHudHTML($('val-uranium'), `${u < 10 ? u.toFixed(1) : barNum(u, BAR_FULL)}<span style="font-size:12px;font-weight:600;opacity:0.65"> / ${barNum(cap)}</span>
        <div title="Uranium: mined from rare dark deposits, burned by nuclear plants" style="height:4px;width:100%;min-width:70px;background:rgba(255,255,255,0.14);border-radius:2px;margin-top:3px">
        <div style="height:100%;width:${(f * 100).toFixed(0)}%;background:${f >= 0.999 ? '#f2c14e' : '#9dff7a'};border-radius:2px"></div></div>`);
      const el = $('rate-uranium');
      setHudText(el, `${rate < 0 ? '' : '+'}${rate.toFixed(2)}/s`);
      el.classList.toggle('zero', Math.abs(rate) < 0.005);
      el.classList.toggle('neg', rate < -0.005);
    }
  }
  flightHud();
  const M = C.mw, short = M.machines > 0 && (C.sat < 0.999 || C.rsat < 0.999);
  const cityShort = C.pw.capPow > 0.5 && poweredShare(C) < 0.995;
  // Shown as "made / needed": what the country can make (fuel allowing) over what its machines and cities' powered
  // housing need, with a bar filled by made ÷ needed (full when nothing needs power): red under half, orange up to
  // just under all of it, green when everything is powered. 100 / 20 = plenty to spare, 10 / 20 = half powered.
  const made = M.can ?? M.max, want = M.want ?? M.need, f = want > 0 ? clamp(made / want, 0, 1) : 1;
  const ok = !short && !cityShort && made >= want - 0.01;
  const pwState = !(M.need || M.max || C.pw.capPow > 0.5) ? '' : ok ? 'ok' : f >= 0.5 ? 'warn' : 'bad';   // (phones: the chip's colour)
  if (pwState) {
    const col = pwState === 'ok' ? '#9dff7a' : pwState === 'warn' ? '#ffa94d' : '#ff6b6b';
    $('val-power').style.whiteSpace = 'nowrap';
    setHudHTML($('val-power'), `${barNum(made)}<span style="font-size:12px;font-weight:600;opacity:0.65"> / ${barNum(want)} MW</span>
      <div style="height:4px;width:100%;min-width:70px;background:rgba(255,255,255,0.14);border-radius:2px;margin-top:3px">
      <div style="height:100%;width:${(ok ? 100 : Math.min(99, f * 100)).toFixed(0)}%;background:${col};border-radius:2px;transition:width .4s,background-color .4s"></div></div>`);
  } else setHudHTML($('val-power'), '-');
  if ($('res-power').dataset.pw !== pwState) $('res-power').dataset.pw = pwState;
  {                                                 // phones: the ring round the folded bolt, filled like the bar, with the % while short
    const fill = !pwState || ok ? 100 : Math.min(99, f * 100), off = (100 - fill).toFixed(1), arc = $('pw-arc');
    if (arc.dataset.off !== off) { arc.dataset.off = off; arc.style.strokeDashoffset = off; }
    setHudText($('pw-pct'), !pwState || ok ? '' : `${pctShort(f)}%`);
  }
  setHudTitle($('val-power'), `${C.short} makes ${fmtNum(made)} MW and needs ${fmtNum(want)} MW (machines ${fmtNum(M.machines || 0)}, cities' powered housing ${fmtNum(Math.max(0, want - (M.machines || 0)))})`);
  $('val-power').classList.toggle('short', pwState === 'bad');
  setHudText($('rate-power'), !pwState || ok ? '' : `${pctShort(f)}%`);
  $('rate-power').classList.toggle('neg', pwState === 'bad');
  const warnCol = pwState === 'warn' ? '#ffa94d' : '';   // (orange: over half powered)
  if ($('val-power').dataset.col !== warnCol) { $('val-power').dataset.col = warnCol; $('val-power').style.color = warnCol; $('rate-power').style.color = warnCol; }
  setHudText($('val-terr'), (game.ownedCount / landShare() * 100).toFixed(1) + '%');
  setHudText($('val-time'), fmtTime(game.time));
  setHudText($('save-note'), saveFailed ? 'FAILED' : game.savedAt != null && game.time - game.savedAt < 2.5 ? 'SAVED' : '');
  $('save-note').classList.toggle('failed', saveFailed);
  setHudText($('val-view'), cam.follow ? (mapStage === 3 ? 'Solar system' : LOCK[cam.follow].short)
    : cam.zoom < orbitZoom() * 0.6 ? 'Solar' : cam.zoom >= CFG.detailZoom ? 'Detail' : cam.zoom >= CFG.cityZoom ? 'Region'
    : cam.zoom > fitZoom() * 0.8 ? 'Map' : 'Orbit');
  setHudText($('people-lbl'), alive > 1 ? `PEOPLE · EMPIRE ${fmtNum(game.population)}` : 'PEOPLE');
  setHudText($('val-people'), `${fmtNum(C.people)} / ${fmtNum(C.cap)}`);
  setHudTitle($('val-people'), `${C.short}'s ${C.pw.cities} ${C.pw.cities === 1 ? 'city houses' : 'cities house'} ${fmtNum(C.capBase)} without power, plus ${fmtNum(powPeople(C))} of up to ${fmtNum(C.pw.capReal)} more on power. Keeps a crew of ${fmtNum(crewOf(C))}: its supply lines bring people when it's short.`);
  $('people-fill').style.width = (C.cap ? clamp(C.people / C.cap, 0, 1) * 100 : 0) + '%';
  updateOrders(C);
  supplyPanelTick(C);
  setHudHTML($('people-rate'), (inc.people >= 1 ? `<span class="incoming">+${fmtNum(inc.people)} arriving</span> ` : '') + (C.growth > 0 ? `+${C.growth.toFixed(1)} / sec` : C.growth < 0 ? `<span style="color:var(--bad)"><span class="rlbl">Overcrowded: </span>${C.growth.toFixed(1)} / sec</span>` : (C.people > C.cap + 0.5 ? 'Crew on hand' : C.people >= C.cap - 0.5 ? 'Full' : '')) + (C.fireCap > 0 ? ` <span class="rfire" style="color:var(--bad)">Under fire</span>` : ''));
  const growthNote = usesGrowthSupplies(C) && (C.stockpile ? 'Saving supplies · slower growth' : C.growthShort ? `Low ${C.growthShort} · slower growth` : C.settling ? 'Supplying new homes' : '');
  setHudText($('bar-note'), growthNote && C.staff >= 0.999 ? growthNote : C.pw.workers
    ? `${fmtNum(Math.min(C.people, C.pw.workers))} at work${C.staff < 0.999 ? ` (need ${C.pw.workers})` : ''} · regrows fastest at half full`
    : 'regrows fastest at half full');
  $('bar-note').classList.toggle('neg', C.staff < 0.999 || !!C.growthShort);
  document.querySelectorAll('.bbtn .cost span').forEach(el => {
    el.classList.toggle('no', C.res[el.dataset.r] < +el.dataset.n);
  });
  updateHoverTip();
}

// the tooltip while the bridge tool is out: [html, bad]
function bridgeTip(t) {
  const B = CFG.bridge, st = game.bridgeStart, back = say('Right-click', 'Tap Cancel');
  if (st == null) {
    const ok = !!owner[t.i];
    return [`<div class="t">Bridge: ${say('click', 'press')} your coast to start</div>
      <div class="${ok ? 'g' : 'r'}">${ok ? `Start here, then ${say('click the land across the water (or drag across to it)', 'drag the other end across the water')}` : 'Start on your own land'}</div>
      <div class="d">Stone for every tile of water, each tile ${B.grow} more than the last: 10 tiles cost ${bridgeCost(10).stone}, 20 cost ${bridgeCost(20).stone}, 30 cost ${bridgeCost(30).stone}. At most ${B.maxLen} tiles.</div>`, !ok];
  }
  const p = bridgePlan(st, t.i), C = p.s != null && owner[p.s] ? countryAt(p.s) : null;
  const miss = !p.why && C ? missingFor(p.cost, C) : null;
  let html = `<div class="t">Bridge${p.len ? `: ${p.len} tile${p.len > 1 ? 's' : ''} of water` : ''}</div>`;
  if (!p.why) {
    const there = countryAt(p.b), foe = rivalAt(p.b, C.player);
    html += foe ? `<div class="g">Lands on ${sideName(foe)}'s shore. Building it is no attack; afterwards ${say('click', 'tap')} their land across it to attack through it</div>`
      : !there ? `<div class="g">Lands on free land and claims it for ${C.short}</div>`
      : there !== C ? `<div class="g">Joins ${there.short} and ${C.short} into one country</div>`
      : `<div class="g">A shortcut across the water within ${C.short}</div>`;
    html += `<div class="d">Trucks drive over it and rail follows it</div>`;
  }
  if (p.cost) html += `<div class="d">Cost: ${fmtNum(p.cost.stone)} stone${C ? `, paid by ${C.short} (has ${fmtNum(C.res.stone)})` : ''}</div>`;
  if (p.why) html += `<div class="r">${p.why}</div>`;
  else if (miss) html += `<div class="r">Not enough ${miss}</div>`;
  html += `<div class="d">${TOUCH ? (p.why || miss ? 'Let go here and the first end stays: drag again' : 'Let go to build it') : `${back} to start somewhere else`}</div>`;
  return [html, !!(p.why || miss)];
}

// touch screens: the help next to what you're aiming or placing speaks of taps, and leaves out the keyboard keys
const TAP_WORDS = { click: 'tap', clicks: 'taps', clicked: 'tapped', clicking: 'tapping' };
function setTooltip(tip, html) {
  if (!setHudHTML(tip, html, false) || !TOUCH) return;
  for (const d of tip.querySelectorAll('div:not(.t)')) if (/\bEsc\b|\bpress [A-Z0-9⌫]\b|right-click/i.test(d.textContent)) d.remove();
  tip.innerHTML = tip.innerHTML.replace(/\b(c)(lick(?:s|ed|ing)?)\b/gi, (m, c) => { const w = TAP_WORDS[m.toLowerCase()]; return c === 'C' ? w[0].toUpperCase() + w.slice(1) : w; });
}
function updateHoverTip() {
  const tip = $('tooltip');
  if (mouse.in && game.aiming && !centreAim()) {   // aiming past the rim: out through a launch window
    const kind = aimKindNow(), T = spaceTarget(aimAt(mouse.x, mouse.y), kind);
    if (T) {
      const st = spaceState(T, kind), o = st.o, cost = o ? Object.entries(shotCost(o.Wp, o.b.i)).map(([r, n]) => `${n} ${r}`).join(' · ') : '';
      setTooltip(tip, `<div class="t">${kind === 'nuke' ? 'Nuclear bomb' : 'Missile'} into space${st.ok ? ': click' : ''}</div>
        <div class="${st.ok ? 'g' : 'r'}">${st.msg}</div>
        ${T.goal ? `<div class="d">It flies to where that spot of ${T.A.w.the} will be when it gets there</div>` : '<div class="d">It burns out past the rim, then coasts on in a straight line, hitting whatever it meets: a world, rockets, warships</div>'}
        ${o ? `<div class="d">Cost: ${cost}</div>` : ''}
        <div class="d">You can only fire through a launch window: the stretch of rim inside a silo's range</div>`);
      tip.classList.toggle('bad', !st.ok);
      tip.style.display = 'block';
      tip.style.left = Math.min(mouse.x + 18, cw - 290) + 'px';
      tip.style.top = Math.min(mouse.y + 18, ch - 120) + 'px';
      return;
    }
  }
  if (mouse.in) {
    const [wx, wy] = toWorld(mouse.x, mouse.y);
    const body = bodyUnder(wx, wy);
    if (body) {
      setHudText($('hover-info'), body.info(wx, wy) + (cam.follow === body.id ? '' : ' · click to lock on'));
      tip.style.display = 'none';
      return;
    }
    if (worldLockable() && overWorld(wx, wy)) {
      setHudText($('hover-info'), 'Your world · click to lock on');
      tip.style.display = 'none';
      return;
    }
  }
  let t = blueprint && blueprint.at && !game.tool && !game.aiming ? pasteSpot() : mouse.in && !dest ? hoverTile() : null;   // (phones: a copy out shows its card where it sits)
  if (!t) { setHudText($('hover-info'), '\u00a0'); tip.style.display = 'none'; return; }
  const b = biome[t.i];
  let info = nuked[t.i] === 2 ? 'Scorched ground' : nuked[t.i] ? 'Nuked wasteland' : worldOf(t.i).biome ? `${worldOf(t.i).name} · ${groundName(t.i)}` : BIOME_NAME[b];   // (another world's ground; the empty space between the worlds' squares is your world's, and Space)
  if (b === WALL) info += ' · the edge of the world';
  if (b === LAVA) info += ' · nobody can hold it, build on it or cross it';
  if (onBridge(t.i)) info += ' · bridge';
  if (wallAt[t.i]) info += ` · wall · ${missilesWord(wallAt[t.i])} to break it`;
  if (isLand(t.i)) {
    info += ` · ${tileCost(t.i)} people/tile`;
    if (depositOf[t.i] >= 0) info += ` · ${deposits[depositOf[t.i]].type}`;
    if (building[t.i] === BLD_CODE.settlement) {
      const sb = buildingAt(t.i);
      if (sb.district) info += ' · ' + DISTRICTS[sb.district].name;
      info += ` · ${cityName(sb)} · ${fmtNum(sb.pop || 0)} / ${Math.round(settlementCap(sb))} people · stops ≈${fmtNum((sb.pop || 0) * cityDefense(sb))} attackers within ${zoneOf(sb)} tiles${underFire(sb) ? ` · under attack: not growing for ${fireLeft(sb)}s` : ''}`;
    } else if (building[t.i]) {
      const hb = buildingAt(t.i);
      info += ` · ${CFG.buildings[hb.type].name}`;
      if (strippedOnCapture(hb) && owner[t.i] && !isMine(t.i)) info += ' · crew strips equipment on capture';
      if (CFG.buildings[hb.type].on && hb.work) info += ` · works ${DEP_TYPES.filter(k => hb.work[k]).map(k => `${hb.work[k]} ${k} tiles`).join(', ') || 'nothing in reach'}`;
      const hc = owner[t.i] ? countryAt(t.i) : null;
      if (hb.type === 'drill' && hc) {
        const net = pipeNetOf(t.i), rate = drillRate(t.i);
        info += net ? (rate > 0 ? ` · pumping ${rate.toFixed(2)} fuel/s${hc.sat < 0.999 ? ` (${pctShort(hc.sat)}% powered)` : ''}` : ' · waiting for a rocket to fuel') + ` · on a pipe network of ${net.drills.length} drills and ${net.pads.length} pad${net.pads.length === 1 ? '' : 's'}`
          : ` · no launch pad or pipe within ${CFG.buildings.drill.reach} tiles: build one and the pipe lays itself`;
      }
      if (hb.type === 'pad' && hc) {
        const R = CFG.rocket, st = rocketState(hb), k = hb.rocket;
        info += !makesFuel(worldOf(t.i)) ? ' · takes in shuttles, which fuel at their other pad: no rocket fuel can be made here' : st === 'none' ? ` · waiting for iron: a rocket costs ${R.iron} (it keeps ${R.ironReserve} back)`
          : st === 'fuelling' || st === 'building' ? ` · fuelling: ${Math.floor(k.fuel / R.tank * 100)}% (${Math.floor(k.fuel)} / ${R.tank}) at ${(hb.useFuel || 0).toFixed(2)} fuel/s from its pipe network`
          : st === 'ready' ? ` · rocket ready: ${say('click', 'tap')} the pad, then Send rocket` : '';
        if (hb.paused) info += ' · paused';
      }
    }
    else if (depositOf[t.i] >= 0 && owner[t.i] && !isHarvested(t.i))
      info += ` · nobody works this tile: put a ${deposits[depositOf[t.i]].type === 'forest' ? "logger's cabin" : "miner's camp"} on this deposit`;
    if (owner[t.i]) { const c = countryAt(t.i); if (c) info += ` · ${c.full}`; }
  }
  setHudText($('hover-info'), info);

  // `ring` [x, y, r] (screen): sit the card beside that ring, not on top of it (the other side if there's no room)
  const placeTip = (html, bad, ring) => {
    setTooltip(tip, html);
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
    const { inR, ready } = pickWeapon(t.x, t.y, kind), o = ready || inR[0], mine = isMine(t.i), rival = !mine && countryAt(t.i);
    // your own cities anywhere in the blast, not just under the aim point (a target next to one still hits it)
    const ownBlast = ownCitiesInBlast(t.x, t.y, kind);
    const cost = o ? Object.entries(shotCost(o.Wp, o.b.i)).map(([r, n]) => `${n} ${r}`).join(' · ') : '';
    // how many silos are loaded, or when the next one is; short while your missiles fly, so it hides less of the targets
    const loaded = inR.filter(q => (q.b.ready || 0) <= game.time).length, lack = ready && missingFor(shotCost(ready.Wp, ready.b.i), countryAt(ready.b.i)), ok = !!ready && !lack;
    const brief = !nuke && game.missiles.some(m => m.w === 'missile' && !m.done && shotPlayer(m) === ME);
    placeTip(`<div class="t">${o ? 'Fire a ' + o.Wp.name.toLowerCase() : 'Fire'}: click</div>
      <div class="${ok ? 'g' : 'r'}">${lack ? `Not enough ${lack}` : ready ? `${inR.length > 1 ? `${loaded} of ${inR.length} silos ready` : 'Ready'} · ${Math.round(o.d)} tiles away` : o ? reloadWait(inR, kind).line : `Out of range (${CFG.buildings[AIMED[kind]].name.toLowerCase()}s reach ${CFG.weapons[kind].range} tiles)`}</div>
      ${nuke ? `<div class="r">Destroys everything within ${CFG.weapons.nuke.radius} tiles: cities, people, buildings. Air defense can't stop it.</div>` : ''}
      ${!nuke && wallNear(t.x, t.y) >= 0 ? `<div class="g">Wall: ${missilesWord(wallAt[wallNear(t.x, t.y)])} on this spot to break it</div>` : ''}
      ${mine ? `<div class="r">That's your own land!</div>` : rival ? `<div class="d">Target: ${rival.full} (${playerName(rival.player)}) · ${fmtNum(rival.people || 0)} people</div>` : ''}
      ${ownBlast ? `<div class="r">Your own ${ownBlast} inside the blast!</div>` : ''}
      ${o && !brief ? `<div class="d">Cost: ${cost} · ${o.Wp === CFG.weapons.missile ? `destroys all but cities within ${o.Wp.radius} tiles` : `blast radius ${o.Wp.radius}`}</div>` : ''}
      ${brief ? '' : `<div class="d">${nuke ? 'K' : 'F'} or Esc to stop aiming${!nuke && silosOf('nuke').length ? ' · K for a nuclear bomb' : ''}</div>`}`, !ok);
    return;
  }
  if (!game.tool && blueprint) {
    const plan = pastePlan(t.x, t.y), n = blueprint.items.length;
    const costTxt = Object.entries(plan.cost).map(([r, v]) => `${v} ${resWord(r)}`).join(' · ') || 'nothing';
    const miss = missingFor(plan.cost, countryAt(t.i) || activeCountry());
    const at = blueprint.at, ring = at && [...toScreen(at.x + 0.5, at.y + 0.5), Math.max(...blueprint.items.map(it => Math.hypot(it.dx, it.dy))) * cam.zoom + cam.zoom];
    placeTip(`<div class="t">Place ${n} building${n > 1 ? 's' : ''}: ${at ? 'tap Place' : 'click'}</div>
      <div class="${plan.fit === n ? 'g' : 'r'}">${plan.fit} of ${n} fit here${at ? ` · ${costTxt}` : ''}</div>
      <div class="d">Cost: ${costTxt}</div>
      ${miss ? `<div class="r">Not enough ${miss} for all of them</div>` : ''}
      <div class="d">${plan.fit < n ? 'Red spots are skipped · ' : ''}${at ? 'Drag the copy to move it' : 'Right-click or Esc to stop'}</div>`, plan.fit === 0 || !!miss, ring);
    return;
  }

  if (!game.tool) {                                // pointing at a building: a card saying what it's up to
    const ic = !mouse.dragged && !pointingAtBody() ? farIconAt(mouse.x, mouse.y) : null;   // (zoomed out: its icon)
    if (ic && ic.on && ic.g.n > 1) {
      const [sx, sy] = toScreen(ic.g.x, ic.g.y);
      placeTip(`<div class="t">${CFG.buildings[ic.g.type].name} × ${ic.g.n}</div><div class="d">${say('Click', 'Tap')} to come closer and pick one</div>`, false, [sx, sy, farIconSize(cam.zoom) + 3]);
      return;
    }
    const hb = ic && ic.on ? buildingAt(ic.g.i) : building[t.i] && building[t.i] !== BLD_CODE.settlement && !mouse.dragged ? buildingAt(t.i) : null;
    if (hb && hb !== inspected && CFG.buildings[hb.type] && !pointingAtBody() && mineOf(hb)) {   // (another player's: no card, a click there attacks)
      const [html, bad] = buildingCard(hb), [gx, gy, gr] = ringGeom(hb, cam.zoom), [sx, sy] = toScreen(gx, gy);
      placeTip(html, bad, [sx, sy, gr + 3]);
      return;
    }
    if (wallAt[t.i] && cam.zoom >= WALL_CLOSE && !mouse.dragged && !TOUCH && !pointingAtBody() && !(inspected && inspected.wall && inspected.i === t.i)) {
      const [html, bad] = wallHover(t.i), [sx, sy] = toScreen(t.x + 0.5, t.y + 0.5);
      placeTip(html, bad, [sx, sy, cam.zoom + 3]);
      return;
    }
    if (!TOUCH && !mouse.dragged && rivalAt(t.i) && !truceAt(t.i, ME) && worldOf(t.i) === HOME && !pointingAtBody()) {
      const c = nearestCountryTo(t.x, t.y).country, n = sendFrom(c);
      if (n > 0) {
        const load = fieldLoad(c, n), towns = load.supplied < 1 ? game.buildings.filter(b => supplyTown(b, c)) : [];
        const extra = Math.round(fieldLoss(t.i, towns, load.supplied) * 100);
        const target = buildingAt(t.i);
        const detail = target?.type === 'settlement' ? `<div class="d">Defenders stop ≈${fmtNum((target.pop || 0) * cityDefense(target))} troops before supply losses</div>`
          : target && strippedOnCapture(target) ? '<div class="d">Crews strip equipment on capture</div>' : '';
        placeTip(`<div class="t">Attack · ${fmtNum(n)} troops</div>
          <div class="${load.supplied < 1 ? 'd' : 'g'}">Field kits · ${load.kits.toFixed(2)} / ${load.need.toFixed(2)} · ${pctShort(load.supplied)}% supplied</div>
          <div class="${extra ? 'r' : 'g'}">${extra ? `+${extra}% troop cost here · settle closer or make kits` : 'No supply losses here'}</div>${detail}`, false);
        return;
      }
    }
    tip.style.display = 'none'; return;
  }
  if (TOUCH && !barDrag && !(bdrag && bdrag.moved)) { tip.style.display = 'none'; return; }   // touch: the card shows only while you drag a building out of the bar, or a bridge's far end
  if (isSpan(game.tool)) {
    const [html, bad] = game.tool === 'wall' ? wallTip(t) : bridgeTip(t);
    placeTip(html, bad);
    if (TOUCH) {                                   // on a phone: above the far end, clear of the finger below it
      const w = tip.offsetWidth, h = tip.offsetHeight;
      tip.style.left = clamp(mouse.x - w / 2, 8, cw - w - 8) + 'px';
      tip.style.top = clamp(mouse.y - h - 22, $('topbar').offsetHeight + 4, ch - h - 8) + 'px';
    }
    return;
  }
  const type = game.tool, bdef = CFG.buildings[type];
  t = placeSpot(type, t);                          // (a coast building: the spot on the shore it snaps to)
  const why = canBuild(t.i, type);
  const plan = planFor(t.i, type);
  const cost = totalCost(type, plan, t.i);
  const TC = countryAt(t.i);
  const miss = missingFor(cost, TC || activeCountry());
  const costTxt = Object.entries(cost).map(([r, n]) => `${n} ${resWord(r)}`).join(' · ');
  const have = !why && building[t.i] ? buildingAt(t.i).type : null;
  let html = `<div class="t">${bdef.vehicle ? `Send a ${bdef.name.toLowerCase()}` : have ? `Upgrade ${CFG.buildings[have].name} → ${bdef.name}` : `Place ${bdef.name}`}</div>`;
  if (why) {                                       // can't go here: just say why, nothing about what it would have done
    setTooltip(tip, html + `<div class="r">${why}</div>`);
    tip.classList.add('bad'); tip.style.display = 'block';
    tip.style.left = Math.min(mouse.x + 18, cw - 290) + 'px';
    tip.style.top = Math.min(mouse.y + 18, ch - 120) + 'px';
    return;
  }
  if (bdef.vehicle) {
    const n = TC ? crewFor(TC, type) : 0, kit = TC ? kitFor(TC, cost) : {};
    const load = Object.entries(kit).filter(([, v]) => v > 0).map(([r, v]) => `${v} ${r}`).join(', ');
    html += `<div class="${n >= 2 ? 'g' : 'r'}">${n >= 2 ? `Carries ${n} people${load ? ', ' + load : ''}` : `No free people to crew it${TC ? ' in ' + TC.short : ''}`}</div>`;
    html += `<div class="d">Crew and cargo: a quarter of ${TC ? TC.short + "'s" : 'the'} free people and stock, at least ${CFG.drive.minCrew} and at most ${CFG.drive.maxCrew[type]} people, and ${CFG.expeditionKit.wood} wood and ${CFG.expeditionKit.stone} stone when it has them</div>`;
    html += `<div class="d">You pick where it goes, and it finds its own way. The colony gets its own ${bdef.vehicle}, linked home along the way it came.</div>`;
  } else if (type === 'settlement') {
    const S = CFG.settlement, V = S.levels[0];
    html += `<div class="g">A village: ${bdef.people} settlers move in from your other cities, and it houses ${V.housing}${TC ? ' in ' + TC.short : ''}</div>`;
    html += `<div class="d">Stores ${fmtNum(CFG.storage.wood.city * V.store)} wood and stone, ${fmtNum(CFG.storage.iron.city * V.store)} iron. Protects the land within ${V.zone} tiles while it has people.</div>`;
    html += `<div class="d">${say('Click', 'Tap')} it later to upgrade it: Township, Town and on, up to Ecumenopolis.</div>`;
  } else if (plan && plan.joined) {
    html += `<div class="g">Joins the ${type === 'station' ? 'rail line' : 'shipping lane'} to ${plan.homeName}, with its own ${type === 'station' ? 'train' : 'ship'}${plan.spur ? `: ${plan.spur} tile${plan.spur === 1 ? '' : 's'} of ${type === 'station' ? 'new track' : 'water'} to it` : ''}</div>`;
    html += `<div class="d">Demolish it to take it off the line.</div>`;
  } else if (plan) {
    html += type === 'station'
      ? `<div class="g">Rail along the road your truck took: ${plan.tiles} tiles to ${plan.homeName}</div>`
      : `<div class="g">Shipping lane along your boat's course: ${plan.tiles} tiles to ${plan.homeName}</div>`;
  } else if (type === 'workshop') {
    html += `<div class="d">Uses ${bdef.use} MW · packs up to 1 field kit every 4s. Select the workshop to switch to tools or stockpile parts.</div>`;
    if (TC && steadyPower(TC).can < steadyPower(TC).need + bdef.use) html += '<div class="r">This workshop would put the grid over capacity</div>';
  } else if (bdef.gen) {
    html += `<div class="g">+${genOn(type, worldOf(t.i))} MW power${TC ? ' for ' + TC.short : ''}</div>`;
    if (type === 'burner') html += `<div class="d">Burns up to ${CFG.power.burnerWood} wood/s, only as much as is needed</div>`;
    if (type === 'charcoal') html += `<div class="d">Burns up to ${CFG.power.charcoalWood} wood/s, only as much as is needed. Needs the 8 tiles round it free</div>`;
    if (type === 'fusion') html += `<div class="d">Burns up to ${CFG.power.fusionHelium} helium-3/s, only as much as is needed${TC ? ` · ${TC.short} has ${fmtNum(TC.res.helium || 0)} helium-3` : ''}</div>`;
    if (type === 'nuclear') html += `<div class="d">Burns up to ${CFG.power.nukeUranium} uranium/s, only as much as is needed${TC ? ` · ${TC.short} has ${fmtNum(TC.res.uranium || 0)} uranium` : ''}.${worldOf(t.i).sheet.ground.sea ? ' Must be on the coast.' : ''}</div>`;
  } else if (bdef.on) {
    const R = CFG.collectorReach, rate = w => DEP_TYPES.filter(k => w[k]).map(k => `${(w[k] * CFG.prodPerTile[k] * (POWERED(type) ? CFG.power.rigMult : 1)).toFixed(type === 'extractor' ? 2 : 1)} ${DEP_RES[k]}/s`).join(' · ');
    if (type === 'rig' && hasCamps(t.i) && building[t.i]) {
      const old = buildingAt(t.i);
      if (old && old.work) html += `<div class="g">${rate(old.work) || 'nothing in reach'} from the ${tilesWorked(old.work)} tiles it works</div>`;
      html += `<div class="d">Uses ${bdef.use} MW and frees the workers; no power, no output</div>`;
    } else {
      const g = owner[t.i] ? harvestGain(t.i, type) : { fresh: { forest: 0, stone: 0, iron: 0, uranium: 0, helium: 0 }, shared: 0 }, n = tilesWorked(g.fresh);
      html += `<div class="${n ? 'g' : 'r'}">${n ? `+${rate(g.fresh)} from ${n} tiles in reach` : `No ${bdef.on.join(' or ')} to work within ${R} tiles`}</div>`;
      if (g.shared) html += `<div class="d">${g.shared} more tiles here are already worked by another collector</div>`;
      html += `<div class="d">Works ${bdef.on.join(' and ')} within ${R} tiles · ${bdef.workers ? `employs ${bdef.workers} people` : `uses ${bdef.use} MW; no power, no output`}</div>`;
    }
  } else if (bdef.gun) {
    const T = CFG.turret, L0 = T.levels[0];
    html += `<div class="g">Guns down enemy soldiers within ${L0.range} tiles: ${turretPower(L0)}</div>`;
    html += `<div class="d">Fires by itself at an attack's front · soldiers cross its reach ${L0.slow} times as slowly · ${T.iron} iron per soldier · upgrades to ${T.levels.slice(1).map(l => `${l.name} (${l.stops ? 'no troops get past' : `${Math.round(l.pct * 100)}%/s`}, ${l.range} tiles)`).join(' and ')}</div>`;
  } else if (bdef.defense) {
    const A = CFG.airDefense;
    html += `<div class="g">Covers everything within ${A.range} tiles</div>`;
    html += `<div class="d">Shoots down shells and missiles aimed there: ${A.cost.iron} iron each, then ${A.reload}s to reload · uses ${bdef.use} MW</div>`;
  } else if (bdef.weapon) {
    const Wp = CFG.weapons[bdef.weapon];
    html += `<div class="g">Reaches ${Wp.range} tiles · reloads in ${Wp.reload}s · ${bdef.weapon === 'missile' ? `destroys all but cities within ${Wp.radius} tiles` : `blast radius ${Wp.radius}`}</div>`;
    html += `<div class="d">Each shot costs ${Object.entries(shotCost(Wp, t.i)).map(([r, n]) => `${n} ${r}`).join(' and ')}${bdef.use ? ` · uses ${bdef.use} MW` : ''}. ${bdef.weapon === 'missile' ? say('Press F to aim.', 'Tap Fire to aim.') : bdef.weapon === 'nuke' ? say('Press K to aim.', 'Tap Nuke to aim.') : 'Fires by itself at players you are at war with.'}</div>`;
  } else if (type === 'drill') {
    html += `<div class="g">+${bdef.fuel} fuel/s on full power · uses ${bdef.use} MW</div>`;
    html += `<div class="d">${TC && TC.pw.pads ? `Joins the nearest pipe or launch pad within ${bdef.reach} tiles by itself` : 'No launch pad in this country yet: the fuel needs one to go to'}</div>`;
  } else if (type === 'pad' && !makesFuel(worldOf(t.i))) {
    html += `<div class="g">A depot, and a place for shuttles to land</div><div class="d">${NO_FUEL(worldOf(t.i))}.</div>`;
  } else if (type === 'pad') {
    html += `<div class="g">Holds ${CFG.rocket.tank} rocket fuel and builds rockets</div>`;
    html += `<div class="d">Ice drills within ${CFG.buildings.drill.reach} tiles of its pipes join its network and pump fuel here. Each rocket takes ${CFG.rocket.iron} iron, then ${CFG.rocket.tank} fuel.</div>`;
  } else if (type === 'port') html += `<div class="d">Must be on the coast. Send boats from it.</div>`;
  else if (type === 'dock') html += `<div class="d">Builds fusion warships and refuels them with helium-3. Needs a clear patch of your own land ${2 * DOCK_SPAN.w + 1} tiles across and ${2 * DOCK_SPAN.h + 1} deep, and a fusion plant.</div>`;
  else if (type === 'station') html += `<div class="d">Links to your nearest station by rail.</div>`;
  html += `<div class="d">Cost: ${costTxt}${bdef.people ? ` · ${bdef.people} people` : ''}${plan && plan.extra ? ' (incl. track)' : ''}${TC ? ', paid by ' + TC.short : ''}</div>`;
  if (miss) html += `<div class="r">Not enough ${resWord(miss)}</div>`;
  else if (bdef.people && TC && freePeople(TC) < bdef.people) html += `<div class="r">Needs ${bdef.people} free people</div>`;
  setTooltip(tip, html);
  tip.classList.toggle('bad', !!(why || miss));
  tip.style.display = 'block';
  tip.style.left = Math.min(mouse.x + 18, cw - 290) + 'px';
  tip.style.top = Math.min(mouse.y + 18, ch - 120) + 'px';
}
