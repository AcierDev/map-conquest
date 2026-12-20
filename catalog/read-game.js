'use strict';
// Reads the items, settings and skins out of prototype/game.js by running the top of that file (everything before its
// "world state" heading: CFG, the small helpers and the sprites) with the browser parts stubbed out. The values are
// the game's own, never a copy kept by hand.
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..'), GAME = path.join(ROOT, 'prototype');
const read = f => fs.readFileSync(path.join(GAME, f), 'utf8').replace(/\r\n/g, '\n');

const WANTED = ['CFG', 'SHAPES', 'SVG', 'MOON_CARD', 'MOON_SKIN', 'NOT_ON_MOON', 'ANG_SCALE', 'RES_ICON', 'DEP_SPRITE', 'DEP_RES', 'DEP_COLOR', 'BLD_COLOR'];

function readGame() {
  const source = read('game.js');
  const end = source.search(/^\/\/ =+\n\/\/ world state$/m);
  if (end < 0) throw new Error('game.js has no "world state" heading any more: fix readGame() in catalog/read-game.js');
  const never = new Promise(() => {});
  const el = () => new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => '' : el(), set: () => true, apply: () => el(), construct: () => ({}) });
  const sandbox = {
    console, URLSearchParams, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, requestAnimationFrame: () => 0,
    performance: { now: () => 0 }, location: { search: '', href: '', reload() {} }, navigator: { userAgent: '', maxTouchPoints: 0 },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, matchMedia: () => ({ matches: false, addEventListener() {} }),
    addEventListener() {}, devicePixelRatio: 1, innerWidth: 1280, innerHeight: 800, document: el(), Image: class {}, fetch: () => never,
  };
  sandbox.window = sandbox.self = sandbox;
  const game = vm.runInNewContext(source.slice(0, end) + `\n;({ ${WANTED.join(', ')} })`, sandbox, { filename: 'prototype/game.js' });
  const version = /game\.js\?v=(\d+)/.exec(read('index.html'));
  return { ...game, source, version: version ? +version[1] : 0 };
}
module.exports = { ROOT, GAME, read, readGame };
