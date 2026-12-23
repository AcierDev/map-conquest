'use strict';
/*
 * The settings of a new world: the owner's hidden panel (the gear next to New map on the home page) chooses them before
 * a world starts. They travel to the game in its link (only the ones that differ from the default, so an ordinary link
 * is unchanged), become part of the world in game.settings (saved with it, and sent to everyone who joins, so every
 * screen runs the same world), and are read with worldSetting(key).
 *
 * To add one: one line in WORLD_SETTINGS, and read it with worldSetting('key') where it matters. Its default must be what
 * the game did before, so worlds started without the panel (and old saves) play as they did.
 *   key       its name in the link (&key=value) and in game.settings
 *   name      what the panel calls it;  hint: one line under it (optional)
 *   choices   [[value, label], ...] (a third item: one line the panel shows under the chosen one)  or  min/max: a whole number in that range
 *   def       the default
 *   phone     what the home page starts it at on a phone, if not the default (it goes in the link like any other choice)
 *
 * The home page loads this file too (home/index.html, root index.html): after changing it, raise its ?v= there by hand.
 * Nothing at the top level may use another file of the game.
 */
const WORLD_SETTINGS = [
  // Test flight: the game as usual, but you start flying a fusion warship in low orbit over home whose helium-3 never
  // runs out (startTestShip in warship.js). For trying out flight. The panel shows this one as tabs at its top.
  { key: 'mode', name: 'Game', def: 0, choices: [[0, 'Normal'], [1, 'Test flight']] },
  { key: 'ai', name: 'AI players', hint: 'How many computer players the new map starts with', min: 0, max: 100, def: 50, phone: 20 },   // (a phone that hosts works out every one of them)
  { key: 'aiskill', name: 'AI strength', def: 0, hint: 'Mix gives new worlds rivals of every strength. Even Novices defend their cities.',
    choices: [[1, 'Novice', 'Novices defend their towns. Choose Mix to face stronger rivals who upgrade industry, fire missiles and form coalitions.'], [2, 'Learner'], [3, 'Player'], [4, 'Veteran'], [5, 'Expert'], [0, 'Mix', 'A mix of all five strengths. Smaller neighbours can team up after rapid conquests.']] },
  { key: 'aiturret', name: 'AI build gun turrets', def: 0, choices: [[0, 'No'], [1, 'Yes']] },
  // how keen AI players are to start wars with people, how hard they hit and how readily they make peace (AGGRO in aiplayer.js)
  { key: 'aiaggro', name: 'AI aggression', def: 3, choices: [
    [1, 'Peaceful', 'They never start a war with you. Attack them and they fight back, and take any truce you offer.'],
    [2, 'Calm', 'Only Player strength and up attack you, rarely and not before 20 minutes, and they take any truce you offer.'],
    [3, 'Normal', 'From 10 minutes in, Player strength and up may attack weak or busy rivals. Taking two cities in ten minutes can unite smaller neighbours against you.'],
    [4, 'Aggressive', 'Every AI, Novices too, attacks you often, from 6 minutes in, pushes harder and makes peace later.'],
    [5, 'Relentless', 'Every AI attacks you whenever it can, from 3 minutes in, with big pushes, and makes peace only when losing.']] },
];

// a value as the setting allows it, or its default
function cleanWorldSetting(S, v) {
  if (v == null || v === '') return S.def;
  const n = Math.round(+v);
  if (!isFinite(n)) return S.def;
  if (S.choices) return S.choices.some(c => c[0] === n) ? n : S.def;
  return Math.max(S.min, Math.min(S.max, n));
}
// every setting, from a lookup by key (the link's params, a save's settings): anything missing or wrong is the default
function worldSettingsFrom(get) {
  const out = {};
  for (const S of WORLD_SETTINGS) out[S.key] = cleanWorldSetting(S, get(S.key));
  return out;
}
// '&key=value' for each setting that isn't the default
function worldSettingsLink(set) {
  return WORLD_SETTINGS.filter(S => set[S.key] != null && set[S.key] !== S.def).map(S => `&${S.key}=${set[S.key]}`).join('');
}
// the settings that differ from the default (`def`: where this device starts them), in words ('' when none)
function worldSettingsWords(set, def = S => S.def) {
  return WORLD_SETTINGS.filter(S => set[S.key] != null && set[S.key] !== def(S))
    .map(S => `${S.name}: ${S.choices ? (S.choices.find(c => c[0] === set[S.key]) || [0, set[S.key]])[1] : set[S.key]}`).join(', ');
}
// this world's setting (game.settings; the default when the world has none)
function worldSetting(key) {
  const set = typeof game !== 'undefined' && game.settings;
  if (set && key in set) return set[key];
  const S = WORLD_SETTINGS.find(s => s.key === key);
  return S ? S.def : undefined;
}
