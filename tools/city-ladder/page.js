'use strict';
const $ = id => document.getElementById(id), fmt = n => Math.round(n).toLocaleString('en-US'), { rows, today, plants, compare, total, homesFor } = LADDER, LOOKS = SPRAWL.LOOKS;
const short = n => n >= 1000 ? (n >= 10000 ? Math.round(n / 1000) : Math.round(n / 100) / 10) + 'k' : String(Math.round(n));

// ---------- the maps ----------
const IMG = {}, dpr = Math.max(2, window.devicePixelRatio || 1);
const load = () => Promise.all(Object.entries(PICS).map(([n, src]) => new Promise(ok => { const i = new Image(); i.onload = i.onerror = ok; i.src = src; IMG[n] = i; })));
// a piece of map, w x h tiles at z pixels a tile
function map(el, w, h, z, label) {
  const c = document.createElement('canvas'); c.width = Math.round(w * z * dpr); c.height = Math.round(h * z * dpr); c.style.width = w * z + 'px'; c.style.height = h * z + 'px';
  c.setAttribute('role', 'img'); c.setAttribute('aria-label', label);
  el.replaceChildren(c);
  const g = c.getContext('2d'); g.scale(dpr, dpr); g.z = z;
  g.fillStyle = '#7f9f58'; g.fillRect(0, 0, w * z, h * z);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = SPRAWL.hash2(x, y, 5); if (v < 0.35) { g.fillStyle = v < 0.17 ? 'rgba(60,90,40,.10)' : 'rgba(255,255,190,.07)'; g.fillRect(x * z, y * z, z, z); } }
  return g;
}
function sprite(g, pic, x, y, tiles) {              // centred on map spot x, y
  const i = IMG[pic], s = tiles * g.z; g.imageSmoothingEnabled = s * dpr < i.width; g.imageSmoothingQuality = 'high';
  g.drawImage(i, x * g.z - s / 2, y * g.z - s / 2, s, s);
}
function cities(g, list, trees) {                   // everything from the back to the front, as the game does
  const all = [], taken = new Set();
  for (const c of list) {
    const L = LOOKS[c.lvl - 1], H = c.houses = SPRAWL.houses(c, list);
    for (const h of H) { taken.add(h.x + ',' + h.y); all.push([h.y, () => h.kind === 'tower' ? sprite(g, h.pic, h.x + 0.5, h.y + 0.43, 1.46) : sprite(g, h.pic, h.x + 0.5, h.y + 0.5, 1.3)]); }
    all.push([c.y + 0.01, () => {
      const y = c.y + 0.3 - SPRAWL.lift(L);
      if (c.lvl >= 14) {                            // the giants' glow
        const R = L.tiles * 0.75 * g.z, q = g.createRadialGradient(c.x * g.z, (y + 0.5) * g.z, 0, c.x * g.z, (y + 0.5) * g.z, R), a = [0.3, 0.4, 0.6][c.lvl - 14];
        q.addColorStop(0, `rgba(255,226,130,${a})`); q.addColorStop(1, 'rgba(255,226,130,0)'); g.fillStyle = q; g.fillRect(c.x * g.z - R, (y + 0.5) * g.z - R, R * 2, R * 2);
      }
      sprite(g, L.pic, c.x + 0.5, y, L.tiles);
    }]);
  }
  if (trees) for (let k = 0; k < trees.n; k++) {
    const x = Math.floor(SPRAWL.hash2(k, 1, 9) * trees.w), y = Math.floor(SPRAWL.hash2(k, 2, 9) * trees.h);
    if (taken.has(x + ',' + y) || list.some(c => Math.hypot(c.x - x, c.y - y) < LOOKS[c.lvl - 1].reach * 0.9 + 1.2 || Math.abs(c.x - x) < LOOKS[c.lvl - 1].tiles / 2 + 1 && y < c.y && y > c.y - LOOKS[c.lvl - 1].tiles)) continue;
    all.push([y, () => sprite(g, 'tree' + 'ABC'[k % 3], x + 0.5, y + 0.4, 1.1)]);
  }
  all.sort((a, b) => a[0] - b[0]); for (const [, f] of all) f();
}
function caption(g, x, y, a, b, size = 14) {
  g.textAlign = 'center'; g.lineJoin = 'round'; g.strokeStyle = 'rgba(28,34,18,.8)'; g.fillStyle = '#fff'; g.lineWidth = 3.5;
  g.font = `700 ${size}px system-ui, "Segoe UI", sans-serif`; g.strokeText(a, x, y); g.fillText(a, x, y);
  if (b) { g.font = `${size - 2}px system-ui, "Segoe UI", sans-serif`; g.strokeText(b, x, y + size + 2); g.fillText(b, x, y + size + 2); }
}
function lineUp() {
  const z = 14, groups = [[1, 7], [8, 11], [12, 14], [15, 16]], W = 77, list = [], caps = [];
  let y = 0;
  for (const [a, b] of groups) {
    const L = LOOKS.slice(a - 1, b), up = Math.max(...L.map(l => Math.max(l.reach + 0.7, l.tiles * 0.91 - 0.8))), down = Math.max(...L.map(l => l.reach)), need = L.reduce((s, l) => s + l.reach * 2 + 1, 0), gap = (W - need) / (L.length + 1);
    let x = gap; y += Math.ceil(up) + 1;
    L.forEach((l, k) => { const cx = Math.round(x + l.reach + 0.5); list.push({ x: cx, y, lvl: a + k, id: 100 + a + k }); caps.push([cx + 0.5, y + down + 2.1, a + k]); x += l.reach * 2 + 1 + gap; });
    y += Math.ceil(down) + 4;
  }
  const g = map($('line'), W, y, z, 'All 16 cities at the same scale, from Village to Ecumenopolis');
  cities(g, list, { n: 420, w: W, h: y });
  for (const [x, cy, l] of caps) caption(g, x * z, cy * z, `${l}. ${rows[l - 1].name}`, fmt(rows[l - 1].base) + ' homes');
}
function closeUp() {
  const z = 20, W = 54, g = map($('skins'), W, 23, z, 'The 16 city pictures close up, at the same scale'); let y = 6.2;
  for (const [a, b] of [[1, 10], [11, 16]]) {
    const L = LOOKS.slice(a - 1, b), gap = (W - L.reduce((s, l) => s + l.tiles, 0)) / (L.length + 1); let x = gap;
    if (a > 1) y = 19.8;
    L.forEach((l, k) => { sprite(g, l.pic, x + l.tiles / 2, y - l.tiles / 2, l.tiles); caption(g, (x + l.tiles / 2) * z, (y + 1 + (a === 1 ? k % 2 : 0) * 0.85) * z, rows[a + k - 1].name, '', 13); x += l.tiles + gap; });
  }
}
function neighbours() {
  const lvl = +$('lvl').value, W = 46, H = 33, z = 23, c = { x: 23, y: 17, lvl, id: 116 };
  const list = [{ x: 23, y: 7, lvl: 1, id: 41 }, { x: 13, y: 17, lvl: 5, id: 42 }, { x: 33, y: 17, lvl: 7, id: 43 }, { x: 23, y: 27, lvl: 3, id: 44 }, c];
  const g = map($('near'), W, H, z, 'The city among four neighbours, each 10 tiles away'), t = performance.now();
  cities(g, list, { n: 150, w: W, h: H });
  for (const o of list) caption(g, (o.x + 0.5) * z, (o.y + 1.9) * z, rows[o.lvl - 1].name, '', 15);
  $('lvlname').textContent = `${lvl}. ${rows[lvl - 1].name}`;
  $('nearnote').textContent = `${c.houses.length} houses around it here, reaching up to ${Math.ceil(Math.max(...c.houses.map(h => Math.hypot(h.x - c.x, h.y - c.y))))} tiles out. The most a city draws today is 100, for a Megalopolis; an Ecumenopolis would draw up to 150.`;
}
function zoomed() {
  const at = [], gap = 1.2; let x = 0;
  LOOKS.forEach((l, k) => { x += l.reach + gap; at.push({ x: Math.round(x), y: 13, lvl: k + 1, id: 101 + k }); x += l.reach + gap; });
  const W = Math.ceil(x), z = 1078 / W, g = map($('mid'), W, 28, z, 'The 16 cities from the middle distance');
  cities(g, at); 
  const g2 = map($('far'), W, 27, z, 'The 16 cities from far away, one square a house');
  for (const c of at) for (const h of c.houses) { g2.fillStyle = SPRAWL.far(c.lvl, h); g2.fillRect(h.x * z, h.y * z, z + 0.3, z + 0.3); }
  for (const c of at) {
    for (const h of SPRAWL.under(c)) { g2.fillStyle = SPRAWL.far(c.lvl, h); g2.fillRect(h.x * z, h.y * z, z + 0.3, z + 0.3); }
    if (c.lvl < 6) { const n = 1 + c.lvl * 0.4; g2.fillStyle = c.lvl === 5 ? '#4a5260' : '#9a7c68'; g2.fillRect((c.x + 0.5 - n / 2) * z, (c.y + 0.5 - n / 2) * z, n * z, n * z); }
  }
}

// ---------- charts ----------
const tip = $('tip');
function tips(svg) {
  svg.addEventListener('pointermove', e => {
    const t = e.target.closest('[data-t]'); if (!t) { tip.style.opacity = 0; return; }
    const [h, ...r] = t.dataset.t.split('|'); tip.replaceChildren(Object.assign(document.createElement('b'), { textContent: h }), ...r.map(x => Object.assign(document.createElement('div'), { textContent: x })));
    tip.style.opacity = 1; const w = tip.offsetWidth; tip.style.left = Math.min(innerWidth - w - 8, e.clientX + 14) + 'px'; tip.style.top = Math.max(8, e.clientY - tip.offsetHeight - 12) + 'px';
  });
  svg.addEventListener('pointerleave', () => tip.style.opacity = 0);
}
const nice = m => { const p = 10 ** Math.floor(Math.log10(m)); return [1, 1.2, 1.6, 2, 2.4, 3.2, 4, 4.8, 6, 8, 10].map(k => k * p).find(v => v >= m); };
// columns: groups of { name, bars: [{ v, col, say }], tip }; stacked or side by side; `mark`: which bars get their number on top
function columns(id, data, { stack = false, H = 280, W = 1040, mark = () => true, f = short } = {}) {
  const top = nice(Math.max(...data.map(d => stack ? d.bars.reduce((s, b) => s + b.v, 0) : Math.max(...d.bars.map(b => b.v)))) * 1.02), L = 46, B = 74, T = 18, ih = H - T, step = (W - L) / data.length;
  let s = `<svg viewBox="0 0 ${W} ${H + B}" role="img" aria-label="Column chart">`;
  for (let k = 0; k <= 4; k++) { const y = T + ih * (1 - k / 4); s += `<line x1="${L}" x2="${W}" y1="${y}" y2="${y}" stroke="var(--${k ? 'grid' : 'line'})"/><text x="${L - 8}" y="${y + 4}" text-anchor="end">${f(top * k / 4)}</text>`; }
  data.forEach((d, i) => {
    const x0 = L + i * step, n = stack ? 1 : d.bars.length, bw = Math.min(26, (step * 0.72) / n), left = x0 + (step - bw * n - 2 * (n - 1)) / 2; let base = T + ih;
    d.bars.forEach((b, j) => {
      const h = Math.max(1.5, b.v / top * ih), x = stack ? left : left + j * (bw + 2), y = (stack ? base : T + ih) - h, r = Math.min(4, h, bw / 2), last = !stack || j === d.bars.length - 1;
      s += last ? `<path d="M${x} ${y + h}V${y + r}q0 ${-r} ${r} ${-r}h${bw - 2 * r}q${r} 0 ${r} ${r}V${y + h}z" fill="${b.col}"/>` : `<rect x="${x}" y="${y}" width="${bw}" height="${h}" fill="${b.col}"/>`;
      if (stack) base -= h + (h > 4 ? 2 : 0);
      if (last && mark(i, j)) s += `<text class="v" x="${x + bw / 2}" y="${y - 5}" text-anchor="middle">${f(stack ? d.bars.reduce((q, z) => q + z.v, 0) : b.v)}</text>`;
    });
    s += `<text x="${x0 + step / 2 + 4}" y="${T + ih + 14}" text-anchor="end" transform="rotate(-38 ${x0 + step / 2 + 4} ${T + ih + 14})">${d.name}</text>`;
    s += `<rect x="${x0}" y="${T}" width="${step}" height="${ih + B - 10}" fill="transparent" data-t="${d.tip}"/>`;
  });
  $(id).innerHTML = s + '</svg>'; tips($(id).firstChild);
}
function lines(id, xs, series, { H = 300, W = 1040, xt, tipOf }) {
  const L = 46, R = 118, B = 40, T = 14, top = nice(Math.max(...series.flatMap(q => q.v)) * 1.02), max = xs[xs.length - 1], X = v => L + v / max * (W - L - R), Y = v => T + (H - T) * (1 - v / top);
  let s = `<svg viewBox="0 0 ${W} ${H + B}" role="img" aria-label="Line chart">`;
  for (let k = 0; k <= 4; k++) s += `<line x1="${L}" x2="${W - R}" y1="${Y(top * k / 4)}" y2="${Y(top * k / 4)}" stroke="var(--${k ? 'grid' : 'line'})"/><text x="${L - 8}" y="${Y(top * k / 4) + 4}" text-anchor="end">${short(top * k / 4)}</text>`;
  for (let v = 0; v <= max; v += max / 6) s += `<text x="${X(v)}" y="${H + 18}" text-anchor="middle">${short(v)}</text>`;
  s += `<text x="${(L + W - R) / 2}" y="${H + 37}" text-anchor="middle">${xt}</text><line id="${id}-x" y1="${T}" y2="${H}" stroke="var(--soft)" stroke-width="1" opacity="0"/>`;
  for (const q of series) { let d = '', was; xs.forEach((x, i) => { d += i ? `H${X(x).toFixed(1)}${q.v[i] !== was ? 'V' + Y(q.v[i]).toFixed(1) : ''}` : `M${X(x)} ${Y(q.v[i])}`; was = q.v[i]; }); s += `<path d="${d}" fill="none" stroke="${q.col}" stroke-width="2.2" stroke-linejoin="round"/><text class="v" x="${W - R + 8}" y="${Y(q.v[q.v.length - 1]) + 4 + (q.dy || 0)}">${q.end}</text>`; }
  $(id).innerHTML = s + `<rect x="${L}" y="0" width="${W - L - R}" height="${H + 10}" fill="transparent"/></svg>`;
  const svg = $(id).firstChild, line = svg.querySelector('#' + id + '-x'), hit = svg.lastChild; hit.dataset.t = ' ';
  svg.addEventListener('pointermove', e => { const r = svg.getBoundingClientRect(), v = ((e.clientX - r.left) / r.width * W - L) / (W - L - R) * max, i = Math.max(0, Math.min(xs.length - 1, Math.round(v / max * (xs.length - 1)))); hit.dataset.t = tipOf(i); line.setAttribute('x1', X(xs[i])); line.setAttribute('x2', X(xs[i])); line.setAttribute('opacity', 0.6); });
  svg.addEventListener('pointerleave', () => line.setAttribute('opacity', 0)); tips(svg);
}

const two = v => v.toFixed(2), ONE = 'var(--one)', TWO = 'var(--two)', THREE = 'var(--three)', C0 = compare(rows);
function perHome(k) {
  const p = k ? plants[k - 1] : null, C = compare(rows, p ? p.perMW : 0);
  columns('c-perhome', C.map(c => ({ name: c.name, bars: [{ v: c.perHome, col: ONE }, { v: c.secondPer, col: TWO }], tip: `${c.from} to ${c.name}|Next upgrade: ${two(c.perHome)} goods a home|Second ${c.from}: ${two(c.secondPer)} goods a home|Upgrade is ${Math.round((1 - c.perHome / c.secondPer) * 100)}% cheaper` })), { f: two, mark: (i, j) => i === 0 || i === C.length - 1 });
  const cut = C.map(c => 1 - c.perHome / c.secondPer), lo = Math.min(...cut), l = C[cut.indexOf(lo)], end = cut[cut.length - 1];
  $('powernote').textContent = `${p ? `Counts all homes, with the cost of the ${p.name}s that light them.` : 'Counts homes that need no power, and only the price of the city.'} The upgrade wins at every level. Its smallest lead is ${Math.round(lo * 100)}%, at ${l.name}${lo < end ? `; at Ecumenopolis it is ${Math.round(end * 100)}%` : ''}.`;
  [...$('power').children].forEach((b, i) => b.setAttribute('aria-pressed', i === k));
}
['No power', 'With wood burners', 'With charcoal plants', 'With nuclear plants'].forEach((t, k) => { const b = document.createElement('button'); b.textContent = t; b.onclick = () => perHome(k); $('power').append(b); });
perHome(0);
columns('c-once', C0.map(c => ({ name: c.name, bars: [{ v: c.price, col: ONE }, { v: c.second, col: TWO }], tip: `At ${c.from}|Next upgrade: ${fmt(c.price)} goods for ${fmt(c.gain)} homes|Second ${c.from}: ${fmt(c.second)} goods for ${fmt(c.secondHomes)} homes` })), { W: 520, H: 250, mark: (i, j) => i === C0.length - 1 && j === 1 });
columns('c-price', rows.map(r => ({ name: r.name, bars: [{ v: r.price, col: ONE }], tip: `${r.name}: ${fmt(r.price)} goods|${r.cost[0]} wood, ${r.cost[1]} stone, ${r.cost[2]} iron` })), { W: 520, H: 250, mark: i => i === 8 || i > 11 });
columns('c-homes', rows.map(r => ({ name: r.name, bars: [{ v: r.base, col: ONE }, { v: r.full - r.base, col: TWO }], tip: `${r.name}|Without power: ${fmt(r.base)} homes|With full power: ${fmt(r.full)} homes` })), { stack: true });
{ const xs = Array.from({ length: 301 }, (_, i) => i * 100), v = (L, stop) => xs.map(g => homesFor(L, g, stop)), a = v(rows, 16), b = v(rows, 9), c = v(today, 5);
  lines('c-spend', xs, [{ v: a, col: ONE, end: 'One city' }, { v: b, col: TWO, end: 'Megacities', dy: -3 }, { v: c, col: THREE, end: 'Today', dy: 5 }], { xt: 'Goods spent on cities', tipOf: i => `${fmt(xs[i])} goods spent|One city at a time: ${fmt(a[i])} homes|New ladder, Megacities: ${fmt(b[i])} homes|Today, Megacities: ${fmt(c[i])} homes` }); }

// ---------- how fast ----------
const E = INCOME.end, SHARE = E.reduce((s, x) => s + x.cities, 0) / E.reduce((s, x) => s + x.made, 0);
function climb(L, who) {                             // when each level is first paid for, and what the budget buys by the end
  const C = []; L.reduce((s, x) => (C.push(s + x.price), s + x.price), 0);
  let g = 0; const at = Array(L.length).fill(null);
  INCOME[who].forEach((x, k) => { g += INCOME.step * 60 * SHARE * (x.wood + x.stone + x.iron); C.forEach((c, i) => { if (at[i] === null && g >= c) at[i] = (k + 1) * INCOME.step; }); });
  let n = 0, left = g; while (left >= C[C.length - 1]) { n++; left -= C[C.length - 1]; }
  return { at, n, left: C.filter(c => c <= left).length };
}
const strong = climb(rows, 'strong'), middle = climb(rows, 'middle'), wasS = climb(today, 'strong'), wasM = climb(today, 'middle');
const best = E.slice().sort((a, b) => b.top - a.top)[0], T = total(rows), spreadAtTop = homesFor(rows, T, 9);
// all the way up, from the first Megacity to the Ecumenopolis: homes with one city against homes with many Megacities
const race = (() => { let one = 0, many = 0, worst = 9; for (let g = total(rows, 9); g <= T; g += 10) { const a = homesFor(rows, g), b = homesFor(rows, g, 9); one += a; many += b; worst = Math.min(worst, a / b); } return { avg: one / many, worst }; })();
{ const m = v => v === null ? 'not in 30 min' : v + ' min', left = (r, L) => r.left ? ` and a ${L[r.left - 1].name}` : '', wait = Math.max(strong.at[15] - strong.at[14], middle.at[15] - middle.at[14]);
  $('t-speed').innerHTML = `<tr><th>First reached</th><th>Strongest of 12</th><th>Middle of the pack</th></tr>` + [5, 7, 9, 11, 12, 13, 14, 15, 16].map(l => `<tr><td>${rows[l - 1].name}</td><td>${m(strong.at[l - 1])}</td><td>${m(middle.at[l - 1])}</td></tr>`).join('') +
    `<tr><td>After 30 min, new ladder</td><td>${strong.n} Ecumenopolises${left(strong, rows)}</td><td>${middle.n} Ecumenopolises${left(middle, rows)}</td></tr><tr><td>Same goods, today's ladder</td><td>${wasS.n} Megalopolises</td><td>${wasM.n} Megalopolises</td></tr>`;
  $('speed').textContent = `I ran today's game with expert computer players and measured what they make. They put about ${Math.round(SHARE * 100)}% of it into cities. One of them ended with ${best.top} Megalopolises, which is exactly the habit you want to end. The table shows roughly how they would climb on the new ladder with the same goods, filling one city first. The longest save, for the last step, takes about ${wait} minutes, and every price fits in what a country can store.`; }

// ---------- words that come from the numbers ----------
{ const last = C0[C0.length - 1], w = compare(today), lw = w[w.length - 1];
  $('verdict').textContent = `Yes, on paper it works. At every level the next upgrade gives you homes for less than starting a second city would, by about a fifth once you are past City. The day one city becomes an Ecumenopolis, it has ${fmt(rows[15].base)} homes, and the same goods spent on Megacities would have given you ${fmt(spreadAtTop)}. Averaged over the whole climb, saving up included, one city is ${Math.round((race.avg - 1) * 100)}% ahead. It has not been tried in a game yet.`;
  $('facts').innerHTML = [[fmt(rows[15].base), `homes in an Ecumenopolis without power, ${fmt(rows[15].full)} with it. Today's Megalopolis has 3,840 and 13,440.`],
    [`${Math.round((1 - last.perHome / last.secondPer) * 100)}% cheaper`, `per home: the last upgrade against a second city. Today's last upgrade is only ${Math.round((1 - lw.perHome / lw.secondPer) * 100)}% cheaper.`],
    ['1.2 to 1.65 times', 'the price of the step before, for each step past City. Today each one is about double.'],
    [`${strong.n} instead of ${wasS.n}`, 'top cities for the strongest computer player after 30 minutes, if it spends the same goods. Worked out, not played.']].map(([a, b]) => `<div><b>${a}</b>${b}</div>`).join('');
  $('wins').textContent = `I compared your habit with the alternative at every level: build a second city from nothing up to where you are, or buy the next upgrade. A new village costs 1.67 goods a home. The next upgrade starts at ${two(C0[0].perHome)} and falls at every step to ${two(last.perHome)}. That holds for wood and stone counted alone, too. I also had the computer search for the best order to buy up to three cities in, counting the time spent saving up. With plenty of goods still to come, it always finishes the first city before starting the second.`;
  $('weak').innerHTML = [
    `<b>After the top.</b> An Ecumenopolis costs ${fmt(T)} goods in all. A strong country can earn that, and then a second city is the only thing left to grow. So late in a long game you would still see several giants, but about ${strong.n} for the strongest country instead of ${wasS.n}.`,
    `<b>The last two or three steps are a long save.</b> Teralopolis to Ecumenopolis is ${fmt(rows[15].price)} goods in one go. If the game is about to end, small cities give you homes sooner. Just before a big step, someone who spread into Megacities can have as many homes as you, at the worst moment ${Math.round((1 / race.worst - 1) * 100)}% more. You pull ahead when the step lands.`,
    `<b>The very first steps.</b> A Township is only ${Math.round((1 - C0[0].perHome / C0[0].secondPer) * 100)}% cheaper per home than another village. The pull grows from Town up.`,
    `<b>Iron.</b> Small cities need none, so a country with no iron stops at Borough and spreads. That is true today too, after Town.`,
    `<b>Nuclear bombs.</b> One costs 200 iron and 20 uranium, air defense can't stop it, and it wipes out a city worth ${fmt(T)} goods. You like that a giant is a great target, but against people with bombs, spreading becomes the safe choice. Computer players don't build bombs.`,
    `<b>More people.</b> The same goods buy about ${(rows[15].base / T / (3840 / 4980)).toFixed(1)} times the homes they do today at the top. Armies and pushes would grow with that.`].map(t => `<li>${t}</li>`).join('');
}
{ const lit = mw => mw < 1 ? 'none' : mw <= 80 ? `${Math.ceil(mw / 8)} burner${mw > 8 ? 's' : ''}` : mw <= 1200 ? `${Math.ceil(mw / 300)} charcoal` : `${Math.ceil(mw / 2400)} nuclear`;
  $('t-all').innerHTML = `<tr><th>City</th><th>Homes, no power</th><th>Homes, full power</th><th>Wood</th><th>Stone</th><th>Iron</th><th>Goods in all</th><th>Goods per new home</th><th>Power, MW</th><th class="l">Lit by</th><th>Hit points</th><th>Missiles</th><th>Protected zone, tiles</th><th>Stores wood, stone</th><th>Stores iron</th></tr>` +
    rows.map((r, k) => `<tr><td>${r.lvl}. ${r.name}</td><td>${fmt(r.base)}</td><td>${fmt(r.full)}</td>${r.cost.map(c => `<td>${fmt(c)}</td>`).join('')}<td>${fmt(r.price)}</td><td>${two(k ? C0[k - 1].perHome : r.price / r.base)}</td><td>${fmt(r.mw)}</td><td class="l">${lit(r.mw)}</td><td>${fmt(r.hp)}</td><td>${r.hits}</td><td>${r.zone}</td><td>${fmt(r.store * 300)}</td><td>${fmt(r.store * 100)}</td></tr>`).join(''); }

load().then(() => { closeUp(); lineUp(); neighbours(); zoomed(); $('lvl').oninput = neighbours; document.body.dataset.ready = 1; });
