#!/usr/bin/env node
'use strict';
// Did a change break the game?      node tools/check.js
//
// Plays the real files in prototype/ in Node, with a pretend browser and a pretend network (nothing goes online), for about
// a minute. See tools/check/README.md for what it covers and what it can't.
//
//   node tools/check.js                 everything
//   node tools/check.js --quick         a small fix: only the short parts, about 30 seconds (the full check before big changes)
//   node tools/check.js tour saves      only these parts
//   node tools/check.js --record        the rules were changed on purpose: take today's game as the right one
//   node tools/check.js --add-save      also keep a save made by today's game, to prove later versions still load it
//   node tools/check.js --replace-saves old games need not load any more: drop the old saves, keep one from today's game
const fs = require('fs'), os = require('os'), path = require('path'), { fork } = require('child_process');
const DIR = path.join(__dirname, 'check'), BASE = path.join(DIR, 'baseline.json');
const FLAGS = ['--experimental-vm-modules', '--no-warnings'];

// (the long ones first: one started late is left running alone at the end)
const ABOUT = {
  zeus: 'the three moons of Zeus', poseidon: 'the moons of Poseidon', long: 'a world of AI players for 10 minutes', longAgain: 'the same world on a phone, not drawn', together: 'a friend joins a shared world', tour: 'every order, weapon and vehicle, the Moon, save and load', aries: 'a far world: cruise, land, settle, build, shuttles', vulcan: 'another, with lava and no fuel',
  settings: 'a new map with the owner\'s settings: 5 Expert AIs with turrets', lobby: 'a new game waits: picking where to start, then the host starts it', saves: 'saves from older versions load', again: 'the first world once more, on a phone', newWorlds: 'the ground and ores of new worlds', trouble: 'senseless orders, errors, and players who leave or lose', names: 'nothing missing, and what unlocks when', arena: 'the AI test world runs', catalog: 'the catalog matches', version: 'one version number for all files',
};
// --quick: the short parts, for a small fix (the long games of AI players, the far worlds and multiplayer are left out)
const QUICK = ['version', 'catalog', 'names', 'arena', 'again', 'newWorlds'];

// ---------------------------------------------------------------- one part, in a process of its own
if (process.argv[2] === '--part') {
  const say = m => process.send(m, () => process.exit());
  process.on('unhandledRejection', e => say({ error: e && e.stack || String(e) }));
  try { os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL); } catch { /* as it is, then */ }
  Promise.resolve().then(() => require('./check/parts.js').parts[process.argv[3]]())
    .then(r => say({ points: JSON.parse(JSON.stringify(r.points)), same: r.same, notes: r.notes, save: r.save, oldSaves: r.oldSaves }),
      // our own sentences need no stack; the game's errors carry theirs in the message
      e => say({ error: e && e.name === 'Error' ? e.message : e && e.stack || String(e) }));
} else main();

function run(part) {
  return new Promise(done => {
    const t = Date.now(), p = fork(__filename, ['--part', part], { execArgv: FLAGS, stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
    let got = null, text = '';
    for (const s of [p.stdout, p.stderr]) s.on('data', d => { text = (text + d).slice(-4000); });
    const late = setTimeout(() => { got = { error: 'It was still going after 5 minutes and was stopped (an endless loop?)' }; p.kill(); }, 300000);
    p.on('message', m => { got = m; });
    p.on('close', code => { clearTimeout(late); done({ part, secs: (Date.now() - t) / 1000, ...(got || { error: `It stopped without an answer (code ${code}). ${text}` }) }); });
  });
}

// ---------------------------------------------------------------- comparing two runs
const label = p => p.order ? `the order "${p.order}" (step ${p.step})` : p.after ? `the end of "${p.after}"` : p.save ? `${p.save}${p.step ? ` at step ${p.step}` : ''}` : p.step ? `step ${p.step}` : 'the list';
function flat(v, at = '', out = {}) {
  if (v && typeof v === 'object') { for (const k in v) flat(v[k], at ? `${at}: ${k}` : k, out); } else out[at] = v;
  return out;
}
// the first place two runs part, in words
function firstDifference(was, now) {
  for (let i = 0; i < Math.max(was.length, now.length); i++) {
    if (!was[i] || !now[i]) return { i, where: label(was[i] || now[i]), what: [was[i] ? 'it is no longer reached' : 'it was not there before'] };
    const a = flat(was[i]), b = flat(now[i]), what = [], parts = [], inner = [];
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (a[k] !== b[k]) {
      if (k.startsWith('every field: ')) { if (k in a) inner.push(k.slice(13)); continue; }   // (a field that is new is only noted: see newFields)
      const place = k.startsWith('ground: ') ? k.slice(8) : '';
      if (place.startsWith('part: ')) { parts.push(place.slice(6)); continue; }
      if (place) { what.push(`${place}: was ${a[k] ?? 0}, now ${b[k] ?? 0}`); continue; }
      if (k === 'hash' || k.startsWith('part: ')) parts.push(k === 'hash' ? 'the multiplayer fingerprint' : k.slice(6)); else what.push(`${k}: was ${a[k] ?? 'nothing'}, now ${b[k] ?? 'nothing'}`);
    }
    if (parts.length) what.push(`fingerprints that differ: ${parts.join(', ')}`);
    if (inner.length) what.push(`fields that differ or are gone: ${inner.slice(0, 8).join(', ')}${inner.length > 8 ? ` and ${inner.length - 8} more` : ''}`);
    if (what.length) return { i, where: label(now[i]), what: what.slice(0, 10) };
  }
  return null;
}

// fields the world has now and had not in the baseline: no change for players by itself, so only mentioned
const newFields = (was, now) => now.flatMap((p, i) => Object.keys(p['every field'] || {}).filter(k => was[i] && was[i]['every field'] && !(k in was[i]['every field'])));

async function main() {
  const args = process.argv.slice(2), all = Object.keys(ABOUT), replace = args.includes('--replace-saves');
  if (replace || args.includes('--add-save')) return keepSave(replace);
  const record = args.includes('--record'), picked = args.includes('--quick') ? QUICK : args.filter(a => !a.startsWith('-')), unknown = [...picked.filter(a => !all.includes(a)), ...args.filter(a => a.startsWith('-') && a !== '--record' && a !== '--quick')];
  if (unknown.length) { console.error(`Unknown: ${unknown.join(', ')}. Parts: ${all.join(', ')}. Flags: --record, --add-save, --replace-saves (these on their own)`); process.exit(2); }
  const todo = picked.length ? all.filter(p => picked.includes(p)) : all, t0 = Date.now();
  // half the processors or so, at low priority, so the computer stays usable
  const width = Math.max(1, Math.min(7, Math.floor(os.cpus().length * 0.6))), queue = [...todo], got = {};
  console.log(`Checking the game: ${todo.length} parts, ${width} at a time, about a minute and a half...\n`);
  await Promise.all(Array.from({ length: width }, async () => {
    while (queue.length) { const r = await run(queue.shift()); got[r.part] = r; console.log(`  ${r.error ? 'FAILED' : 'played'}  ${r.part.padEnd(10)} ${ABOUT[r.part]} (${r.secs.toFixed(0)} s)`); }
  }));

  const base = fs.existsSync(BASE) ? JSON.parse(fs.readFileSync(BASE, 'utf8')) : { parts: {} }, broken = [], changed = [], notes = [], oldSaves = [];
  for (const p of todo) {
    const r = got[p];
    if (r.error) { broken.push(`${p}: ${ABOUT[p]}\n${r.error}`); continue; }
    notes.push(...(r.notes || []));
    if (r.oldSaves && r.oldSaves.length) { oldSaves.push(...r.oldSaves); continue; }   // (which says more than the baseline could)
    if (r.same) {                                       // a second run of another part: held against that run, not the baseline
      const twin = got[r.same] ? got[r.same].points : (base.parts[r.same] || null);
      if (!twin) { if (!(got[r.same] && got[r.same].error)) notes.push(`${p} had nothing to be compared with`); continue; }
      const steps = new Set(r.points.map(x => x.step)), d = firstDifference(twin.filter(x => steps.has(x.step)), r.points);
      if (d) broken.push(`${p}: ${ABOUT[p]}\nTHE SAME WORLD DID NOT COME OUT THE SAME TWICE, so players' screens would drift apart. Something in the rules depends on the screen:\n` +
        `Math.random, the clock, the order of a loop, or drawing code changing the world. First at ${d.where} ("${r.same}" / this run):\n  ${d.what.join('\n  ')}`);
      continue;
    }
    if (record) continue;
    if (!base.parts[p]) { if (r.points.length) broken.push(`${p}: there's nothing in tools/check/baseline.json to compare it with. Record it on a version known to be good: node tools/check.js --record`); continue; }
    const added = [...new Set(newFields(base.parts[p], r.points))];
    if (added.length) notes.push(`${p}: the world has fields it did not have in the baseline (fine if you added them): ${added.slice(0, 8).join(', ')}${added.length > 8 ? ` and ${added.length - 8} more` : ''}`);
    const d = firstDifference(base.parts[p], r.points);
    if (d) changed.push(`${p}: ${ABOUT[p]}\nFirst at ${d.where}:\n  ${d.what.join('\n  ')}`);
  }

  const list = xs => { for (const x of xs) console.log('\n* ' + x.replace(/\n/g, '\n    ')); };
  const secs = `${((Date.now() - t0) / 1000).toFixed(0)} seconds`;
  for (const n of notes) console.log(`\nNote: ${n}`);
  if (broken.length) { console.log(`\nBROKEN`); list(broken); }
  if (oldSaves.length) {
    console.log(`\nOLD SAVES NO LONGER LOAD`); list(oldSaves);
    console.log(`\nWhat that means:\n  - If this change was not meant to drop existing games, it is a mistake: players would lose theirs.\n  - If it was decided that old games need not survive it, replace the kept saves with one from today's game:\n      node tools/check.js --replace-saves\n` +
      `    and commit tools/check with the change. Saving and loading today's own worlds is checked separately, in the tour: that must always work.`);
  }
  if (changed.length) {
    console.log(`\nTHE GAME PLAYS DIFFERENTLY from the recorded baseline`); list(changed);
    console.log(`\nWhat that means:\n  - If the change was only meant to move or tidy code, it broke something: find it before it goes live.\n` +
      `  - If it was meant to change the rules, the numbers or the map, and nothing else is listed as broken: check the differences above are the ones you meant, then run\n      node tools/check.js --record\n    and commit tools/check/baseline.json with the change.`);
    if (base.v8 && base.v8 !== process.versions.v8) console.log(`  - The baseline was recorded with another version of Node (${base.node}, this is ${process.version}), whose sums can differ in the last digit. If the game's files haven't changed at all, that is why: record again.`);
  }
  if (record && !broken.length && !oldSaves.length) {
    for (const p of todo) if (!got[p].same && got[p].points.length) base.parts[p] = got[p].points;
    const lines = Object.entries(base.parts).map(([p, points]) => `  ${JSON.stringify(p)}: [\n${points.map(x => '    ' + JSON.stringify(x)).join(',\n')}\n  ]`);
    fs.writeFileSync(BASE, `{\n"node": ${JSON.stringify(process.version)},\n"v8": ${JSON.stringify(process.versions.v8)},\n"parts": {\n${lines.join(',\n')}\n}\n}\n`);
    console.log(`\nRecorded today's game in tools/check/baseline.json, in ${secs}. Commit it with the change it belongs to.`);
  } else if (record) console.log('\nNothing was recorded: the game is broken, see above.');
  else if (!broken.length && !changed.length && !oldSaves.length) console.log(`\nALL GOOD, in ${secs}: nothing broke, and the game plays exactly as it did when the baseline was recorded.`);
  if (broken.length || changed.length || oldSaves.length) { console.log(`\nNOT OK, in ${secs}.`); process.exitCode = 1; }
}

// keep a save made by today's game (the tour's world, at its fullest); `replace`: and drop the older ones
async function keepSave(replace) {
  const dir = path.join(DIR, 'saves'), html = fs.readFileSync(path.join(process.env.CHECK_ROOT || path.join(__dirname, '..'), 'prototype', 'index.html'), 'utf8');
  const name = `save-v${(/game\.js\?v=(\d+)/.exec(html) || [0, new Date().toISOString().slice(0, 10)])[1]}.json`, file = path.join(dir, name);
  if (!replace && fs.existsSync(file)) { console.error(`${name} is there already: saves of older versions are only replaced with --replace-saves.`); process.exit(2); }
  console.log('Playing the tour to make a save (half a minute)...');
  const r = await run('tour');
  if (r.error) { console.error(`No save was made and nothing was replaced, because the tour fails:\n${r.error}`); process.exit(1); }
  fs.mkdirSync(dir, { recursive: true });
  if (replace) for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.json'))) { fs.unlinkSync(path.join(dir, f)); console.log(`Dropped ${f}`); }
  fs.writeFileSync(file, r.save);
  console.log(`Kept ${name}. Now run: node tools/check.js --record`);
}
