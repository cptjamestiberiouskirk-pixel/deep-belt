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
/**
 * How far ahead, in seconds, it looks at its distance to the ship before it picks a turn. Its turn
 * takes a third of a second to stop (steerHeading: at most 1.5 rad/s, changing by at most 4.5 rad/s
 * in a second). Without looking ahead it flew past the course it was turning to, by up to 8
 * degrees, and turned back.
 */
export const SENTINEL_LOOK_AHEAD_SEC = 0.2;

type Moving = {x: number; y: number; vx: number; vy: number};

/**
 * The heading of a Sentinel's orbit around the ship: standoffTurn, for the distance it will have
 * SENTINEL_LOOK_AHEAD_SEC from now at the present speeds. On a steady orbit the distance does not
 * change, so looking ahead changes nothing there and it holds the same 4 km.
 *
 * It matters when a ship backs off and then charges. The Sentinel follows, turns out into its orbit
 * as it gets near, and the charge then pushes it away. It used to turn out too far, back in by a few
 * degrees, and out again: a left, right, left within a second, and a fourth turn to follow the ship
 * once it had passed. That is three reversals, where tests/hostile-flight.spec.ts allows two.
 */
export function sentinelHeading(sentinel: Moving, ship: Moving): number {
  const dx = sentinel.x - ship.x;
  const dy = sentinel.y - ship.y;
  const distancePx = Math.hypot(dx, dy);
  // px/s by which the distance grows; 0 when the two are at the same spot, which has no direction.
  const openingPx = distancePx > 0 ? ((sentinel.vx - ship.vx) * dx + (sentinel.vy - ship.vy) * dy) / distancePx : 0;
  const soonKm = Math.max(0, distancePx + openingPx * SENTINEL_LOOK_AHEAD_SEC) / PIXELS_PER_KM;
  return Math.atan2(dy, dx) + Math.PI / 2 + standoffTurn(soonKm, RIFT_SENTINEL.standoffKm, RIFT_SENTINEL.standoffBandKm);
}

/**
 * Whether a Sentinel is on its way back to its post, out of the fight. It gives up when it and the
 * ship are both past the leash, and stays out of the fight until the ship is back within
 * SENTINEL_REJOIN_KM of the post.
 *
 * It used to look only at its own distance, with one limit for giving up and for fighting again. So
 * it turned for home at 30 km, was back inside a moment later, turned about for the ship, and
 * crossed the line again, for as long as the ship stayed near. A ship parked 27 to 30 km from the
 * post had the same trouble, because the orbit around it reaches past 30 km: now it is fought there
 * as anywhere else. Only the ship can start or end the fight after that, so a Sentinel on its own
 * can't flip.
 */
export function sentinelReturns(returning: boolean, sentinelFromPostKm: number, shipFromPostKm: number): boolean {
  if (returning) return shipFromPostKm > SENTINEL_REJOIN_KM;
  return sentinelFromPostKm > SENTINEL_LEASH_KM && shipFromPostKm > SENTINEL_LEASH_KM;
}
