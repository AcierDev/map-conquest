#!/usr/bin/env node
'use strict';
// How prototype/game.js (one file of 16,706 lines until December 2026) was cut into the files of today, by line ranges:
// nothing was retyped. Kept so that a change made to the old single file (on main, say) can be carried over.
// Delete it once nothing uses the old file any more.
//
//   node tools/split-game.js OLD.js OUTDIR            cuts a copy of the old file into OUTDIR
//   node tools/split-game.js --prove OLD.js [DIR]     compares the old file with the files in DIR (default prototype/),
//                                                     line by line: what is missing, what is new
//   node tools/split-game.js --carry OLD.js NEW.js    OLD is the single file before a change, NEW after it: brings the
//                                                     change into the files in prototype/ (git merge-file for each)
const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
if (!process.execArgv.includes('--expose-internals')) {           // (Node's own copy of the acorn parser)
  process.exit(spawnSync(process.execPath, ['--expose-internals', '--no-warnings', __filename, ...process.argv.slice(2)], { stdio: 'inherit' }).status);
}
const acorn = require('internal/deps/acorn/acorn/dist/acorn');
const GAME = path.join(__dirname, '..', 'prototype');

// The plan: going down the old file, from each of these names on, the code goes to that file (until the next name).
// The comments above a name go with it.
const PLAN = `
  config: $
  pictures: cot
  ground: DEP_SPRITE
  economy: BLD_CODE
  worlds: OCEAN
  ground: generateTerrain
  countries: chooseSpawn
  ground: growBlob
  worlds: MOON_LM
  ground: generateMoon
  countries: okCol
  transport: roads
  flight: rocketState
  warship: WARSHIP
  weapons: plantGoesUp
  ground: seabedCol
  warship: shipAhead
  weapons: SSC
  warship: toggleLaser
  flight: launchRocket
  transport: pipes
  economy: servStamp
  transport: legTo
  economy: isCoastal
  transport: bridgeCost
  countries: pushId
  transport: KIT_RES
  input: blueprint
  game: netTimer
  weapons: weaponOf
  ground: blastReach
  drawing: easeOutBack
  economy: outputOf
  interface: buildingCard
  drawing: RES_COLOR
  ground: terrainCanvas
  drawing: canvas
  worlds: MF
  drawing: lead
  worlds: drawMoonImage
  drawing: tileCenter
  sky: STAR_TILE
  worlds: MOON
  sky: SUN
  worlds: moonBiomeAt
  sky: BODY
  pictures: portPiers
  transport: tracePath
  pictures: drawTurnedSprite
  transport: cargoLabel
  countries: FRONT_GLOW
  drawing: render
  ground: GROUND
  pictures: sprawlOf
  drawing: FAR_MARK
  input: kindOf
  interface: inspect
  drawing: reachOf
  transport: drawVehicle
  drawing: drawSelection
  input: mouse
  game: applyCommand
  input: clickAt
  interface: iconFill
  weapons: WEAPON_RING
  drawing: drawWorkedTiles
  game: shownPos
`.trim().split('\n').map(l => l.trim().split(': '));

const FILES = ['config', 'pictures', 'worlds', 'ground', 'sky', 'countries', 'economy', 'transport', 'weapons', 'flight', 'warship', 'drawing', 'interface', 'input', 'game'];

// what each file says at its top
const HEADS = {
  config: `Settings and small helpers. Loaded first, after items.js.
CFG: every number of the rules that isn't an item's own (those are in items.js). Then the helpers everything uses:
clamp, lerp, the seeded random numbers (mulberry32, hash2, vnoise), fmtNum, MinHeap.`,
  pictures: `What things look like.
SHAPES: the drawn pictures. Loading the PNGs of sprites/ over them, the effect strips and the turning vehicles.
Which picture an item or a city wears (pictureFor, settleSprite, lookOf), and the buildings painted by code: the port,
the station, the nuclear and fusion plants, the ice drill, the houses round a city, turrets that turn.
Ground and deposits: ground.js. Rockets: flight.js. The warship: warship.js. Planets: sky.js.`,
  worlds: `The worlds you can stand on, and what is stored about them.
Where each world lies in the one long list of tiles (onMoon, worldAt, MOON_Y0), the lists themselves (biome, owner,
building ...), \`game\` (everything else a save holds), and whose screen this is (ME, PID, asPlayer).
The Moon as a place: its ground (computeMoon), where it is in the sky (moonAt), from its tiles to space and back
(moonToWorld, worldToMoon), and drawing it (drawMoon). Its ores are in ground.js, the other planets in sky.js.`,
  ground: `The ground: making it, what lies in it, and what is done to it.
The map of a new world (generateWorld), the deposits and the Moon's ores, painting the ground (paintTerrain,
paintDeposits), and what bombs leave: craters, fallout, boiled sea.`,
  sky: `The sky: stars, the Sun, and the planets and moons that nobody can land on yet.
Vulcan, Aries, Zeus, Poseidon, their moons and the planet made from the map's seed: where they are, how they are
painted, and locking the camera onto one (LOCKABLE). The Moon is in worlds.js.`,
  countries: `Countries and who owns what.
Starting and joining a world, claiming land, borders and their colours, pushes (left-click), names and titles, the old AI
nations with their wars, truces, and losing. The AI players of today are in aiplayer.js.`,
  economy: `Cities, people, goods and building.
What a settlement reaches and holds, city levels, people, collectors, what each country has and needs, what is unlocked,
and what can be built where for how much (canBuild, costAt, tryBuild). What an item is and costs: items.js.`,
  transport: `Everything that moves people and goods over the ground and the sea, and between pads.
Roads, pipes, rail and sea lines, bridges, supply shuttles, and the trucks and boats you drive out (expeditions):
their rules and how they are drawn. Rockets you fly are in flight.js.`,
  weapons: `Mortars, missiles, nuclear bombs, air defense and turrets.
Aiming and firing, also out into space, what a hit does, taking buildings down, and drawing shots, blasts and mushroom
clouds. Craters and fallout are in ground.js, the warship's laser in warship.js.`,
  flight: `Rockets: building and fuelling them on a pad, flying them by hand, gravity and air, landing and settling,
their flames and smoke, and the panel you fly with. Supply shuttles fly themselves: transport.js.`,
  warship: `The fusion warship: star docks, how it looks, its laser, being hit and destroyed, and flying it in a fight.
How it flies is the rockets' own code, in flight.js.`,
  drawing: `The camera, and drawing a frame of the map.
Map to screen and back (toScreen, toWorld), render() and the order things are drawn in, borders, the far view, city
centres, names on the map, small effects, and the preview of what you are about to build.`,
  interface: `The panels around the map: an open building's card, the build bar and menu, the tech tree, messages, tips, the top
bar and the tooltip.`,
  input: `Mouse, keyboard and touch: what a click or a key does, what you are pointing at, copy and paste, the phone's buttons,
moving and zooming the camera, following a planet. What a player orders goes out through act() (game.js).`,
  game: `Runs the game. Loaded last: init() at the bottom starts it.
tick(), one step of the world; applyCommand(), everything a player can order; saving and loading; start() and the loop
that steps and draws. Everything else is in the files named for it: see the list in CLAUDE.md.`,
};
const head = f => `/*\n${HEADS[f].split('\n').map(l => ` * ${l}`).join('\n')}\n */`.split('\n');

const readLines = f => { const t = fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n'); return (t.endsWith('\n') ? t.slice(0, -1) : t).split('\n'); };
const write = (f, lines) => fs.writeFileSync(f, lines.join(os.EOL) + os.EOL);

// the old file's lines, each with the file it goes to
function cut(lines) {
  const body = acorn.parse(lines.join('\n'), { ecmaVersion: 'latest', locations: true }).body;
  const named = s => s.id ? s.id.name : s.declarations && s.declarations[0].id.name;
  const to = new Array(lines.length), plan = [...PLAN], pieces = [];
  let file = 'config', from = 0;
  for (const s of body) {
    if (plan.length && named(s) === plan[0][1]) file = plan.shift()[0];
    if (s.loc.start.line - 1 < from) throw new Error(`two statements on line ${s.loc.start.line}`);
    const end = s === body[body.length - 1] ? lines.length : s.loc.end.line, last = pieces[pieces.length - 1];
    if (last && last.file !== file) {                              // a stray comment above a heading stays where it was
      let h = s.loc.start.line - 1;
      while (h > from && !/^\/\/ -{4,} /.test(lines[h])) h--;
      if (h > from && lines.slice(from, h).some(l => l)) { to.fill(last.file, from, h); last.end = from = h; }
    }
    if (last && last.file === file) last.end = end; else pieces.push({ file, start: from + 1, end, first: named(s) });
    to.fill(file, from, end); from = end;
  }
  if (plan.length) throw new Error(`the old file has no top-level "${plan[0][1]}" after the one before it in the plan`);
  return { to, pieces };
}
function split(lines) {
  const { to, pieces } = cut(lines), out = {};
  for (const f of FILES) {
    const mine = lines.filter((_, i) => to[i] === f);
    if (f === 'config') mine.shift();                              // ('use strict', which every file begins with)
    out[f] = ["'use strict';", ...head(f), ...(mine[0] ? [''] : []), ...mine];
  }
  return { out, pieces };
}

const args = process.argv.slice(2);
if (args[0] === '--prove') {
  const dir = args[2] || GAME, left = new Map(), extra = [];
  const old = readLines(args[1]);
  for (const l of old) left.set(l, (left.get(l) || 0) + 1);
  let total = 0;
  for (const f of FILES) readLines(path.join(dir, f + '.js')).forEach((l, i) => { total++; const n = left.get(l) || 0; if (n) left.set(l, n - 1); else extra.push(`${f}.js:${i + 1}: ${l}`); });
  const gone = [...left].filter(([, n]) => n).flatMap(([l, n]) => Array(n).fill(l));
  const isHead = new Set(["'use strict';", '', ...FILES.flatMap(head)]), added = extra.filter(l => !isHead.has(l.replace(/^\w+\.js:\d+: /, '')));
  console.log(`The old file: ${old.length} lines. The ${FILES.length} files: ${total}.`);
  console.log(`Old lines in no file: ${gone.length}`); for (const l of gone) console.log('  - ' + l);
  console.log(`New lines, besides each file's 'use strict' and the note at its top (${extra.length - added.length} lines): ${added.length}`); for (const l of added) console.log('  + ' + l);
} else if (args[0] === '--carry') {
  const was = split(readLines(args[1])).out, now = split(readLines(args[2])).out, tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'carry-'));
  for (const f of FILES) {
    if (was[f].join('\n') === now[f].join('\n')) continue;
    const a = path.join(tmp, f + '.was.js'), b = path.join(tmp, f + '.now.js'), mine = path.join(GAME, f + '.js');
    const crlf = fs.readFileSync(mine, 'utf8').includes('\r\n') ? '\r\n' : '\n';
    fs.writeFileSync(a, was[f].join(crlf) + crlf); fs.writeFileSync(b, now[f].join(crlf) + crlf);
    const r = spawnSync('git', ['merge-file', '-L', 'prototype/' + f + '.js', '-L', 'before', '-L', 'the change', mine, a, b], { stdio: 'inherit' });
    console.log(`${f}.js: ${r.status === 0 ? 'changed' : `${r.status} conflicts to settle by hand (<<<<<<<)`}`);
  }
  fs.rmSync(tmp, { recursive: true });
  console.log('Then raise the version (node tools/bump.js) and run node tools/check.js.');
} else if (args.length === 2) {
  const { out, pieces } = split(readLines(args[0]));
  fs.mkdirSync(args[1], { recursive: true });
  for (const f of FILES) { write(path.join(args[1], f + '.js'), out[f]); console.log(`${(f + '.js').padEnd(14)} ${String(out[f].length).padStart(5)} lines  from ${pieces.filter(p => p.file === f).map(p => `${p.start}-${p.end}`).join(', ')}`); }
} else { console.error('See the top of this file for how to use it.'); process.exit(2); }
