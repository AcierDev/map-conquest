#!/usr/bin/env node
'use strict';
// Builds the catalog from the game:
//   node catalog/build.js           writes data.js (for index.html) and CATALOG.md (for agents)
//   node catalog/build.js --check   writes nothing; fails if those two are out of date
// Either way it stops if the game has an item or picture the catalog doesn't cover, or items.js or notes.js names something gone.
const fs = require('fs'), path = require('path');
const { ROOT, GAME, readGame } = require('./read-game.js');
const notes = require('./notes.js');

const G = readGame(), { CFG, WORLDS, ITEMS, SHAPES, SVG } = G, problems = [];
const CATS = { Housing: 'Cities', Ruin: 'Cities', Energy: 'Power', Resources: 'Mining', Transport: 'Transport', Military: 'Weapons', Vehicles: 'Vehicles' };
const GROUPS = ['Cities', 'Mining', 'Power', 'Transport', 'Weapons', 'Vehicles', 'Scenery', 'Deposits', 'Effects', 'Icons'];
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const readText = f => fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const at = p => p.split('.').reduce((o, k) => (o && has(o, k) ? o[k] : undefined), p.startsWith('WORLDS.') ? { WORLDS } : CFG);   // 'prodPerTile', or 'WORLDS.moon.ores.iron'

// ---------------------------------------------------------------- pictures
const spriteDir = path.join(GAME, 'sprites');
const listed = JSON.parse(readText(path.join(spriteDir, 'sprites.json')));
const pngsIn = dir => fs.readdirSync(dir).filter(f => f.endsWith('.png')).map(f => f.slice(0, -4));
const pngs = pngsIn(spriteDir), angles = pngsIn(path.join(spriteDir, 'angles'));
for (const n of listed) if (!pngs.includes(n)) problems.push(`sprites.json lists "${n}" but there is no sprites/${n}.png`);

// the script that draws a PNG (running it again overwrites a hand-painted one), or null
const SCRIPTS = ['rocket_sprites', 'moon_town_sprites', 'pixel_sprites', 'charcoal_sprite', 'city_sprites', 'city-ladder/sprites'].map(n => [`tools/${n}.py`, readText(path.join(ROOT, 'tools', n + '.py'))]);
// (world_sprites.py recolours the Moon's for other worlds: its names are the Moon's without `moon`)
const RECOLOURED = readText(path.join(ROOT, 'tools', 'world_sprites.py'));
const DUSTY = new RegExp(`^(${Object.keys(WORLDS).filter(k => WORLDS[k].look.dusty).join('|')})`);
const madeBy = n => DUSTY.test(n) && RECOLOURED.includes(`'${n.replace(/^[a-z]+/, '')}'`) ? 'tools/world_sprites.py' : (SCRIPTS.find(([, t]) => t.includes(`'${n}':`) || t.includes(`SPRITES['${n}']`)) || [null])[0];
const pngSize = file => { const b = fs.readFileSync(file); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };

const used = { sprites: new Set(), fx: new Set(), angles: new Set() };
function look(who, [label, name]) {
  if (!has(SHAPES, name)) { problems.push(`${who}: "${name}" is not in SHAPES`); return null; }
  used.sprites.add(name);
  if (SHAPES[name] === G.STAND_IN && !listed.includes(name)) problems.push(`${who}: there is no picture called "${name}": draw sprites/${name}.png and list it in sprites.json`);
  if (listed.includes(name) && pngs.includes(name)) return { label, name, file: `prototype/sprites/${name}.png`, size: pngSize(path.join(spriteDir, name + '.png'))[0], madeBy: madeBy(name) };
  return { label, name, svg: SVG[name] || `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-15 -15 30 30" width="64" height="64">${SHAPES[name]}</svg>` };
}
function strip(who, label, dir, name, script) {
  const file = path.join(spriteDir, dir, name + '.png');
  if (!fs.existsSync(file)) { problems.push(`${who}: there is no sprites/${dir}${name}.png`); return null; }
  used[dir ? 'angles' : 'fx'].add(name);
  const [w, h] = pngSize(file);
  return { label, name, file: `prototype/sprites/${dir}${name}.png`, size: h, frames: Math.round(w / h), madeBy: script };
}

// ---------------------------------------------------------------- landmarks painted by code: the page runs these itself
function declaration(name) {
  const file = G.fileOf(name), source = G.sources[file];
  if (!file) { problems.push(`the game no longer has "${name}", a painter the catalog page runs`); return ''; }
  const m = new RegExp(`^(?:function ${name}\\(|(?:const|let) ${name} = )`, 'm').exec(source);
  const rest = source.slice(m.index), line = rest.slice(0, rest.indexOf('\n'));
  if (/;\s*(\/\/.*)?$/.test(line)) return line;                       // a one-line const
  const end = /^\}(?:\)\(\))?;?$/m.exec(rest);                        // else up to the next closing brace in the first column
  return rest.slice(0, end.index + end[0].length);
}
const PAINTERS = ['clamp', 'hash2', 'NUKE', 'nukeSign', 'CRATE', 'paintNukeCrate', 'MOON_RTG', 'FUS', 'paintNukeBody', 'paintMoonNukeBody', 'paintFusionBody', 'WARSHIP', 'drawDock'];
// a function body taking (CFG, document): the painters, the little of the game they lean on, and one function per picture
const painting = `let ctx; const W = 1, owner = [], game = { time: 1 }, toScreen = () => [ctx.canvas.width / 2, ctx.canvas.height / 2 + 12];
const shipState = () => 'ready', shipUnit = () => 4;
${PAINTERS.map(declaration).join('\n')}
return {
  nuclear: paintNukeBody, moonNuclear: paintMoonNukeBody, fusion: paintFusionBody,
  warship: () => WARSHIP.paint({ t: 1, lit: true, thrust: 0.6, heat: 0.3 }),
  warshipHalf: () => WARSHIP.paint({ t: 1, built: 0.5, working: true }),
  dock: () => { const c = document.createElement('canvas'); c.width = 500; c.height = 270; ctx = c.getContext('2d'); drawDock({ i: 0, ship: { built: 1 } }, 1); return c; },
};`;
// run each one on a pretend canvas, so a painter that needs something new from the game is caught here, not on the page
const paintCfg = { warship: CFG.warship }, live = (() => {
  const any = new Proxy(function () {}, { get: (_, k) => k === Symbol.toPrimitive ? () => 1 : any, set: () => true, apply: () => any });
  const doc = { createElement: () => { const c = { getContext: () => new Proxy({ canvas: c }, { get: (o, k) => k in o ? o[k] : any }) }; return c; } };
  try { return new Function('CFG', 'document', painting)(paintCfg, doc); } catch (e) { problems.push(`the landmark painters don't load: ${e.message}`); return {}; }
})();
for (const [n, paint] of Object.entries(live)) try { paint(); } catch (e) { problems.push(`the painter "${n}" fails: ${e.message} (add what it needs to PAINTERS in catalog/build.js)`); }

// ---------------------------------------------------------------- settings, with the comment beside each in config.js
const show = v => typeof v === 'function' ? String(v) : Array.isArray(v) ? `[${v.map(show).join(', ')}]`
  : v && typeof v === 'object' ? `{ ${Object.entries(v).map(([k, x]) => `${k}: ${show(x)}`).join(', ')} }` : typeof v === 'string' ? `'${v}'` : String(v);
function readSettings() {
  const source = G.sources['config.js'], start = source.indexOf('\nconst CFG = {'), lines = source.slice(start + 1, source.indexOf('\n};', start)).split('\n').slice(1);
  const about = {};
  let above = [];
  for (const line of lines) {
    const c = /^  \/\/ ?(.*)/.exec(line);
    if (c) { above.push(c[1]); continue; }
    if (/^  \w+:/.test(line)) {
      const tail = /\/\/ ?(.*)$/.exec(line), text = [...above, ...(tail ? [tail[1]] : [])].join(' ').replace(/\s+/g, ' ').trim();
      const keys = line.replace(/\/\/.*$/, '').replace(/\{.*\}|\[.*\]/g, '0').matchAll(/(?:^ {2}|, )(\w+):/g);
      for (const m of keys) if (has(CFG, m[1])) about[m[1]] = text;
    }
    above = [];
  }
  return Object.keys(CFG).filter(k => CFG[k] !== ITEMS).map(k => ({ key: k, value: show(CFG[k]), about: about[k] || '' }));
}

// ---------------------------------------------------------------- items (prototype/items.js)
const worldName = w => WORLDS[w].the || WORLDS[w].name;
const onWorld = w => w === 'base' ? '' : worldName(w).replace('the ', '') + ': ';
// a city's pictures, one for each level: [[label, picture] ...], a run of the same picture as one
function levelLooks(names, w) {
  const out = [], levels = (w === 'base' ? CFG.settlement.levels : CFG.settlement.awayLevels).filter(L => !L.top || WORLDS[w].topCity);
  levels.forEach((L, i) => {
    const name = names[Math.min(i, names.length - 1)], last = out[out.length - 1];
    if (last && last[1] === name) last[0] = last[0].replace(/( and up)?$/, ' and up');
    else out.push([L.top ? WORLDS[w].topCity : w === 'base' ? L.name : onWorld(w).replace(':', '') + L.name, name]);
  });
  return out;
}
const PLACES = { card: 'Build menu', map: 'On the map', top: 'On the map: turning top', far: 'From further away' };
function itemLooks(id, b) {
  const out = [], seen = new Set();
  for (const w in b.pictures) {
    const P = b.pictures[w], all = P.card && P.card === P.map;      // one picture for everything
    for (const place in PLACES) {
      if (!P[place] || seen.has(P[place])) continue;
      if (Array.isArray(P[place])) { out.push(...levelLooks(P[place], w)); continue; }
      seen.add(P[place]);
      out.push([onWorld(w) ? onWorld(w) + (all ? 'everywhere' : PLACES[place].toLowerCase()) : all ? 'Everywhere' : PLACES[place], P[place]]);
    }
  }
  if (id === 'ruin') for (const c of Object.values(ITEMS)) for (const w in c.pictures) if (c.pictures[w].ruin) out.push(...levelLooks(c.pictures[w].ruin, w));
  return out;
}
const itemNotes = (id, b) => {
  const f = b.find || {}, P = Object.values(b.pictures);
  return { looks: itemLooks(id, b), angles: P.map(p => p.turning).filter(Boolean), draw: f.draw, code: f.rules, settings: f.settings, table: f.levels, note: f.note,
    live: Object.entries(f.painted || {}).map(([w, p]) => [onWorld(w) ? onWorld(w) + 'on the map' : 'On the map', p]) };
};
// what would go wrong in the game without a word
const codes = new Map();
for (const [id, b] of Object.entries(ITEMS)) {
  const bad = s => problems.push(`items.js, ${id}: ${s}`);
  if (!b.name || !b.desc) bad('needs a name and a desc');
  if (!b.pictures || !b.pictures.base || !b.pictures.base.card) { bad('needs a picture for its card: pictures: { base: { card: ... } }'); b.pictures = { base: {} }; }
  if (!b.find) bad('needs find: { draw: [], rules: [] }, so the catalog can say where the rest of it is');
  for (const k of ['cost', 'store']) for (const w in b[k] || {}) for (const r in b[k][w])
    if (typeof b[k][w] !== 'object') { bad(`${k} must be written by world: ${k}: { base: { ... } }`); break; } else if (!CFG.storage[r]) bad(`${k}: there is no "${r}" in CFG.storage`);
  if (!b.cost || !b.cost.base) bad('needs a cost: { base: { ... } }');
  if (b.vehicle || b.span) continue;                                // (these never stand on the map's grid)
  if (!Number.isInteger(b.code) || b.code < 1 || b.code > 255) bad('needs a code from 1 to 255');
  else if (codes.has(b.code)) bad(`has the same code as ${codes.get(b.code)}, ${b.code}`);
  codes.set(b.code, id);
  if (!b.color) bad('needs a color, its dot on the map');
  if (id !== 'ruin' && !b.howTo) bad('needs a howTo, its line in the tips');
}

// ---------------------------------------------------------------- entries
const where = {};                                                   // { drawPort: 'pictures.js', ... }: the file each function named here is in
function entry(id, n, base) {
  for (const f of [...(n.draw || []), ...(n.code || [])]) if (!(where[f] = G.fileOf(f))) problems.push(`${id}: the game has no "${f}"`);
  for (const p of [...(n.settings || []), ...(n.table ? [n.table] : [])]) if (at(p) === undefined) problems.push(`${id}: ${p.startsWith('WORLDS.') ? '' : 'CFG.'}${p} does not exist`);
  for (const [, p] of n.live || []) if (!live[p]) problems.push(`${id}: there is no painter "${p}" in catalog/build.js`);
  return { id, ...base,
    looks: (n.looks || []).map(l => look(id, l)).filter(Boolean),
    angles: (n.angles || []).map(a => strip(id, a, 'angles/', a, 'tools/vehicle_angles.py')).filter(Boolean),
    fx: (n.fx || []).map(([l, f]) => strip(id, l, '', f, 'tools/pixel_sprites.py')).filter(Boolean),
    live: n.live || [], draw: n.draw || [], code: n.code || [],
    settings: (n.settings || []).map(p => ({ key: p, value: show(at(p)) })),
    table: n.table ? { key: n.table, rows: at(n.table) } : null, note: n.note || '' };
}
function facts(id, b) {
  const out = [], add = (k, v) => { if (v !== undefined && v !== null && v !== false) out.push([k, v]); };
  if (id === 'ruin') return out;
  const num = n => n.toLocaleString('en-US');
  add('Unlocks at', b.landing ? `a landing on ${worldName(b.landing)}${b.peak ? `, and ${num(b.peak)} people` : ''}` : b.unlock ? `${num(b.unlock)} people` : 'the start');
  const byWorld = (k, v) => { for (const w in v) add(w === 'base' ? k : `${k} on ${worldName(w)}`, v[w]); };
  byWorld('Cost', b.cost);
  for (const w in b.cantBuild) if (b.cantBuild[w]) add(w === 'base' ? 'At home' : `On ${worldName(w)}`, `can't be built: ${b.cantBuild[w].replace(/^./, c => c.toLowerCase())}`);
  add('Makes', b.gen && `${num(b.gen)} MW`); add('Uses', b.use && `${num(b.use)} MW`); add('Workers', b.workers);
  add('Fuel made', b.fuel && `${b.fuel} a second`); add('Works on', b.on && b.on.join(', '));
  add('Upgrades from', b.from && b.from.map(f => CFG.buildings[f].name).join(', '));
  byWorld('Stores', b.store);
  const w = b.weapon && CFG.weapons[b.weapon];
  if (w) { add('Range', `${w.range} tiles`); add('Reload', `${w.reload} seconds`); add('Blast', `${w.radius} tiles`); byWorld('Each shot', w.cost); }
  return out;
}
const entries = [
  ...Object.entries(ITEMS).map(([id, b]) => {
    if (!CATS[b.group]) problems.push(`items.js, ${id}: unknown group "${b.group}" (add it to CATS in catalog/build.js)`);
    return entry(id, itemNotes(id, b), { name: b.name, group: CATS[b.group] || b.group, about: b.desc, facts: facts(id, b), define: `ITEMS.${id}` });
  }),
  ...Object.entries(notes.things).map(([id, n]) => entry(id, n, { name: n.name, group: n.group, about: n.about, facts: [], define: '' })),
].sort((a, b) => GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group));
for (const n of Object.keys(SHAPES)) if (!used.sprites.has(n)) problems.push(`the look "${n}" is on no page: add it to an item in prototype/items.js, or in catalog/notes.js`);
for (const n of pngs) if (!used.sprites.has(n) && !used.fx.has(n)) problems.push(`sprites/${n}.png is on no page: add it to an item in prototype/items.js, or in catalog/notes.js`);
for (const n of angles) if (!used.angles.has(n)) problems.push(`sprites/angles/${n}.png is on no page: add it to an item in prototype/items.js, or in catalog/notes.js`);

// ---------------------------------------------------------------- output
// (no game version or line numbers in the files: they would put the catalog out of date after every unrelated change)
const settings = readSettings();
const data = { groups: GROUPS, entries, where, settings, painting, paintCfg };
const dataJs = '// Made by catalog/build.js from the game. Don\'t edit it: change the game or catalog/notes.js, then run: node catalog/build.js\n'
  + `window.CATALOG = ${JSON.stringify(data, null, 1)};\n`;

const price = v => typeof v === 'object' ? Object.entries(v).map(([k, n]) => `${n} ${k}`).join(', ') : String(v);
const code = a => a.map(x => `\`${x}\``).join(', ');
const byFile = names => [...new Set(names.map(n => where[n]))].map(f => `${f}: ${code(names.filter(n => where[n] === f))}`).join(' · ');
function markdown() {
  const out = ['# Catalog: what can be edited, and where', '',
    'Made by `node catalog/build.js` from the game. Don\'t edit this file: change the game or `catalog/notes.js`, then run it again.', '',
    'Buildings, vehicles and weapons are in `prototype/items.js`, one entry each: names, prices, pictures, where they can go. Functions are listed under the file of `prototype/` they are in: search it for the name (`function drawPort`, or `drawPort =`). `CFG` is in `prototype/config.js`. A picture named `x` is `prototype/sprites/x.png`.',
    'A drawn look has no PNG: it is the `SHAPES` entry of that name. Running a sprite script overwrites the PNGs it makes.', '',
    '| Item | Key | Group |', '|---|---|---|', ...entries.map(e => `| [${e.name}](#${e.id}) | \`${e.id}\` | ${e.group} |`), ''];
  for (const e of entries) {
    out.push(`<a id="${e.id}"></a>`, `## ${e.name}`, '', e.about, '');
    if (e.define) out.push(`- **Defined in:** \`${e.define}\` in \`prototype/items.js\``);
    for (const [k, v] of e.facts) out.push(`- **${k}:** ${price(v)}`);
    const by = new Map();
    for (const l of [...e.looks, ...e.fx]) {
      const k = l.svg ? 'Drawn looks' : `Pictures (${l.madeBy || 'no script makes them'})`;
      by.set(k, [...(by.get(k) || []), `${l.label} \`${l.name}\``]);
    }
    for (const [k, v] of by) out.push(`- **${k}:** ${v.join(' · ')}`);
    if (e.angles.length) out.push(`- **Turning strips (tools/vehicle_angles.py):** ${code(e.angles.map(a => 'angles/' + a.name))}`);
    if (e.live.length) out.push(`- **Painted by code:** ${e.live.map(l => l[0]).join(' · ')}`);
    if (e.draw.length) out.push(`- **Drawing:** ${byFile(e.draw)}`);
    if (e.code.length) out.push(`- **Rules:** ${byFile(e.code)}`);
    if (e.settings.length) out.push(`- **Settings:** ${code(e.settings.map(s => s.key.startsWith('weapons.') ? s.key.replace('weapons', 'WEAPONS') : s.key.startsWith('WORLDS.') ? s.key : 'CFG.' + s.key))}`);
    if (e.table) out.push(`- **Levels (\`CFG.${e.table.key}\`):** ${e.table.rows.map(r => r.name).join(' → ')}`);
    if (e.note) out.push(`- **Note:** ${e.note}`);
    out.push('');
  }
  out.push('## All settings', '', 'The top-level keys of `CFG`, besides `buildings` (that is `ITEMS`; `weapons` is `WEAPONS`). The comment above each in `config.js` explains it.', '', code(settings.map(s => s.key)), '');
  return out.join('\n');
}

const outputs = { 'data.js': dataJs, 'CATALOG.md': markdown() };
if (problems.length) { console.error(`The catalog doesn't match the game:\n${problems.map(p => '  - ' + p).join('\n')}`); process.exit(1); }
const stale = Object.keys(outputs).filter(f => { const p = path.join(__dirname, f); return !fs.existsSync(p) || readText(p) !== outputs[f]; });
if (process.argv.includes('--check')) {
  if (stale.length) { console.error(`Out of date: ${stale.join(', ')}. Run: node catalog/build.js`); process.exit(1); }
  console.log(`The catalog matches the game, v${G.version}.`);
} else {
  for (const f of stale) fs.writeFileSync(path.join(__dirname, f), outputs[f]);
  const looks = entries.flatMap(e => e.looks), orphans = looks.filter(l => l.file && !l.madeBy).map(l => l.name);
  console.log(`The game, v${G.version}: ${entries.length} entries, ${looks.length} looks (${looks.filter(l => l.svg).length} drawn by code), ${settings.length} settings.`);
  if (orphans.length) console.log(`Pictures no script makes: ${orphans.join(', ')}`);
  console.log(stale.length ? `Wrote ${stale.join(' and ')}.` : 'Nothing changed.');
}
