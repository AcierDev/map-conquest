#!/usr/bin/env node
'use strict';
// Raises the version of the game:      node tools/bump.js
//
// A player's browser keeps each file until the ?v= after its name changes. All of the game's files carry the same number, so
// nobody has to remember which ones changed, and nobody gets a mix of old and new. Run it once before a change goes live;
// `node tools/check.js` says when it's due. In a shared world, players with different numbers are kept apart (mp.js).
const fs = require('fs'), path = require('path');
const GAME = path.join(__dirname, '..', 'prototype');
// where the numbers are: the page, and the two test scripts that start() in game.js adds to it
const PLACES = { 'index.html': /((?:src|href)="[\w-]+\.(?:js|css)\?v=)(\d+)/g, 'game.js': /('(?:arena|bot)\.js\?v=)(\d+)/g };

// [{ file, v }] for every file that has a number
function versions(game = GAME) {
  return Object.entries(PLACES).flatMap(([f, re]) => [...fs.readFileSync(path.join(game, f), 'utf8').matchAll(re)].map(m => ({ file: /([\w-]+\.\w+)\?/.exec(m[1])[1], v: +m[2] })));
}
function bump() {
  const to = Math.max(...versions().map(x => x.v)) + 1;
  for (const [f, re] of Object.entries(PLACES)) {
    const p = path.join(GAME, f);
    fs.writeFileSync(p, fs.readFileSync(p, 'utf8').replace(re, (_, before) => before + to));
  }
  console.log(`The game is now version ${to}, in all ${versions().length} files.`);
}
module.exports = { versions };
if (require.main === module) bump();
