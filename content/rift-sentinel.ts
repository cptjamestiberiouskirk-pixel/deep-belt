// How a Rift Sentinel steers in a fight and when it gives one up. App.tsx flies it from here: the
// guardian loop turns it to sentinelHeading through steerHeading, and both that loop and the
// defense drones read the `returning` flag that sentinelReturns sets. Its stats are RIFT_SENTINEL
// in content/hostiles.ts.

import {PIXELS_PER_KM} from './flight';
import {RIFT_SENTINEL, standoffTurn} from './hostiles';

/** A Sentinel gives up a fight once both it and the ship are farther than this from its post, in km. */
export const SENTINEL_LEASH_KM = 30;
/** Having given up, it fights again only once the ship is back within this distance of its post, in km. */
export const SENTINEL_REJOIN_KM = 28;
/** How far ahead, in seconds, it looks at the movement of a ship that comes nearer, before it picks a turn. */
export const SENTINEL_LOOK_AHEAD_SEC = 0.2;
/** The same for a ship that moves off. At 0.2 s it followed one so closely that it hit it once more in 2 of 3 played flights. */
export const SENTINEL_LOOK_AHEAD_LEAVING_SEC = 0.1;

/**
 * The heading of a Sentinel's orbit around the ship: standoffTurn, as every hostile flies it, for the
 * distance to where the ship's own speed takes it in a moment: SENTINEL_LOOK_AHEAD_SEC when it comes
 * nearer and SENTINEL_LOOK_AHEAD_LEAVING_SEC when it moves off. With the ship parked that is
 * standoffTurn for the distance as it is.
 *
 * It matters when a ship backs off and then charges. The Sentinel follows, turns out into its orbit as
 * it gets near, and has to keep turning out to get away from the charge. Steering by the distance
 * alone it saw the charge too late: it ended its turn, turned back in by a few degrees to settle into
 * the orbit, and turned out again as the ship came on. With the turn to follow the ship once it had
 * passed, that made three reversals, where tests/hostile-flight.spec.ts allows two.
 *
 * It takes only the ship's speed, not its own. Its own speed points where it heads, so with that in
 * it the heading would depend on itself, and its turn rate would shake from frame to frame.
 */
export function sentinelHeading(sentinel: {x: number; y: number}, ship: {x: number; y: number; vx: number; vy: number}): number {
  const dx = sentinel.x - ship.x;
  const dy = sentinel.y - ship.y;
  const distancePx = Math.hypot(dx, dy);
  // px/s at which the ship closes, below 0 when it moves off; 0 when the two are at the same spot, which has no direction.
  const closingPx = distancePx > 0 ? (ship.vx * dx + ship.vy * dy) / distancePx : 0;
  const aheadSec = closingPx > 0 ? SENTINEL_LOOK_AHEAD_SEC : SENTINEL_LOOK_AHEAD_LEAVING_SEC;
  const soonKm = (distancePx - closingPx * aheadSec) / PIXELS_PER_KM;
  return Math.atan2(dy, dx) + Math.PI / 2 + standoffTurn(soonKm, RIFT_SENTINEL.standoffKm, RIFT_SENTINEL.standoffBandKm);
}

/**
 * Whether a Sentinel is on its way back to its post, out of the fight. It gives up when it and the
 * ship are both past the leash, and stays out of the fight until the ship is back within
 * SENTINEL_REJOIN_KM of the post.
 *
 * It used to look only at its own distance, with one limit for giving up and for fighting again. So
 * it turned for home at 30 km, was back inside a moment later, turned about for the ship, and
 * crossed the line again, for as long as the ship stayed near. A ship parked 26 to 30 km from the
 * post had the same trouble, because the orbit around it reaches past 30 km: now it is fought there
 * as anywhere else. Only the ship can start or end the fight after that, so a Sentinel on its own
 * can't flip.
 */
export function sentinelReturns(returning: boolean, sentinelFromPostKm: number, shipFromPostKm: number): boolean {
  if (returning) return shipFromPostKm > SENTINEL_REJOIN_KM;
  return sentinelFromPostKm > SENTINEL_LEASH_KM && shipFromPostKm > SENTINEL_LEASH_KM;
}
