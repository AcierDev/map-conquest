'use strict';
// Reads the items, settings and skins by running the first files of the game (world-sheets.js, items.js, config.js and
// pictures.js, which need none of the others) with the browser parts stubbed out. The values are the game's own, never a copy kept by hand.
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..'), GAME = path.join(ROOT, 'prototype');
const read = f => fs.readFileSync(path.join(GAME, f), 'utf8').replace(/\r\n/g, '\n');

const WANTED = ['CFG', 'WORLDS', 'ITEMS', 'SHAPES', 'SVG', 'STAND_IN'];

function readGame() {
  const html = read('index.html');
  // every script of the game's page: { 'config.js': its text, ... }
  const sources = Object.fromEntries([...html.matchAll(/<script src="([\w-]+\.js)/g)].map(m => [m[1], read(m[1])]));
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
  for (const f of ['world-sheets.js', 'items.js', 'config.js', 'pictures.js']) vm.runInContext(sources[f], sandbox, { filename: 'prototype/' + f });
  const game = vm.runInContext(`({ ${WANTED.join(', ')} })`, sandbox);
  const version = /game\.js\?v=(\d+)/.exec(html);
  // the file that declares a function, const or let at its top level, or undefined
  const fileOf = n => Object.keys(sources).find(f => new RegExp(`^(?:async )?(?:function ${n}\\(|(?:const|let) ${n} = )`, 'm').test(sources[f]));
  return { ...game, sources, fileOf, version: version ? +version[1] : 0 };
}
module.exports = { ROOT, GAME, read, readGame };
