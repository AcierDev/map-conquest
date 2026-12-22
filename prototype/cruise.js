'use strict';
/*
 * How long a rocket takes from world to world, and the view over a far world for the warship you fly. Rockets fly by
 * themselves: travel.js. Which worlds are far: farWorld in worlds.js.
 */
const theName = w => w === HOME ? 'Earth' : w.the;
const CR = () => CFG.rocket.cruise;
// seconds a rocket takes from one world to another: the longer of their `flight.cruise`, or a short hop between neighbours
const cruiseTime = (a, b) => nearby(a, b) ? CR().near : Math.max(a.flight.cruise || 0, b.flight.cruise || 0);
// an orbit close round world w: how far out
const holdR = w => w === HOME ? DISK.R + CFG.rocket.flight.atm + CR().above : w.r * CR().out;
// The view for the warship you fly, whenever what it is doing changes: over a far world's ground it is locked onto that world, and
// moves along with the ship.
function flightView(f) {
  if (game.flying !== f || (f.player ?? 0) !== ME) return;
  const w = awayOver(f);
  camRide = null; cam.anim = null;
  if (w && farWorld(w)) {
    if (cam.follow !== w.key) { followBody(w.key, { quiet: true, zoom: Math.max(cam.zoom, 1.5) }); cam.offX = 0; cam.offY = TOUCH ? -45 / cam.zoom : 0; }   // (a phone: clear of the panel above)
    return applyFollow();
  }
  if (cam.follow) stopFollow();
}
// over a far world the view moves along with the rocket, in that world's own frame (its ground turns and rushes through space).
// true: done. (Let go of the lock, it rides along as anywhere else.)
function rideOver(f, dt) {
  const w = f && awayOver(f);
  if (!w || !farWorld(w) || cam.follow !== w.key || lookAway === f) return false;   // (lookAway: you are at a message's place)
  const k = Math.min(1, dt * 6), [x, y] = spaceToWorld(w, ...shownFlight(f));
  cam.offX += (x - w.gx - cam.offX) * k; cam.offY += (y - w.gy - cam.offY) * k;
  fitLanding(dt);
  return true;
}
