'use strict';
// Reads the items, settings and skins by running prototype/items.js and the top of prototype/game.js (everything before
// its "world state" heading: CFG, the small helpers and the sprites) with the browser parts stubbed out. The values are
// the game's own, never a copy kept by hand.
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..'), GAME = path.join(ROOT, 'prototype');
const read = f => fs.readFileSync(path.join(GAME, f), 'utf8').replace(/\r\n/g, '\n');

const WANTED = ['CFG', 'ITEMS', 'SHAPES', 'SVG', 'STAND_IN'];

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
  vm.createContext(sandbox);
  vm.runInContext(read('items.js'), sandbox, { filename: 'prototype/items.js' });
  const game = vm.runInContext(source.slice(0, end) + `\n;({ ${WANTED.join(', ')} })`, sandbox, { filename: 'prototype/game.js' });
  const version = /game\.js\?v=(\d+)/.exec(read('index.html'));
  return { ...game, source, version: version ? +version[1] : 0 };
}
module.exports = { ROOT, GAME, read, readGame };
