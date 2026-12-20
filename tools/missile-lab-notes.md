# Missile and nuke visuals: study notes

Demo: `tools/missile-lab.html` (open it in a browser; no server needed). Four panels fly the same shots over a
stand-in map: Today, Shadow that drifts, Boost-coast-dive, Smoke that lingers.

## What is game logic and what is drawing (prototype/game.js, since split: see weapons.js)

- Logic, must stay the same on every screen: `launchShot` (adds `{x0,y0,x1,y1,t,dur,w,ai}` to `game.missiles`),
  the step in the update loop (`m.t += dt / m.dur`, explode at 1), `dur = max(minDur, dist / speed)`, and the ground
  position from `flight()` (x, y): `tryIntercept` runs once the shot is past t 0.45 and within 1.5 x air-defense range
  of its target. Changing the ground curve or the timing is a balance change.
- Drawing only: `flight()`'s height (s, H), `liftPx`, the skins, flame, shadow, target ring, smoke circles, blast
  sprites (`blastM`/`blastS`/`blastA`), the nuke fireball, `game.flash`, the mushroom made of 40 smoke puffs.
- Catch: `game.smoke`, `blasts`, `scorch`, `tracers`, `fallout`, `flash` live in the shared `game` object and are
  spawned in the sim step with `Math.random`. They are not in `worldHash`, so no desync today, but they are in every
  snapshot and save. New effects should go in a screen-only list (outside `game`, or in mp.js `LOCAL`) and must
  never call `simRand` / the shared random (that advances `game.rs` and desyncs).

## Recommendation

- Silo missile: Boost-coast-dive (cold pop, bright climb, burnout puff ring, quiet coast, glowing nose in the dive),
  plus the ground shadow that slides back under the missile at impact. Short trails, so salvos stay cheap.
- Nuke: hazard-striped skin with a blinking beacon, a thick lingering smoke column (~15 s), a target warning (hazard
  ring, quickening pulse, countdown, ground darkening at the end, red screen edges), then flash, hard shake, dust
  skirt and a rolling mushroom cloud.
- Shake and flash need an off switch and must respect prefers-reduced-motion. Shake only if the impact is on screen.
- Far zoom (< ~2 px a tile): glowing dot plus a short heading line instead of skins.

## Cost and work

Measured with a 24-missile salvo: ~0.5 ms a frame for Today / Shadow / Boost-coast-dive, ~1.2 ms for lingering smoke.
Estimate to build: 350-450 new lines in game.js (mostly drawing), ~60 removed; a day or two. Test in a shared world
with two tabs, firing salvos and nukes, and compare world fingerprints.

## Risks

Merge clashes with other sessions editing game.js; phone cost of lingering smoke; flash/shake comfort; an effect that
accidentally uses the shared random numbers.

## Owner's pick (2026-12-17)

The owner likes "Smoke that lingers" and especially the zoomed-out look: a glowing head with a tongue of fire,
leaving lingering smoke, with the rocket skin shown only when zoomed in close. Added as the "Glowing comet" panel
(top of the lab): comet drawn at a fixed screen size at every zoom, crossfading to the skin between 8 and 12 px a
tile; trails, launch billows and impacts as in "Smoke that lingers"; the nuke keeps its target warning and mushroom.
