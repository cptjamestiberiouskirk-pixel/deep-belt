// How a Rift Sentinel flies, fights and gives up a fight. App.tsx's guardian loop calls stepSentinel
// once a frame for each one, draws what it did and puts the bolt it returns into the game. The
// defense drones read the `returning` flag that it sets. The stats are RIFT_SENTINEL in
// content/hostiles.ts.

import {RIFT_STAGES} from '../constants';
import {PIXELS_PER_KM} from './flight';
import {RIFT_SENTINEL, standoffTurn, steerHeading} from './hostiles';

/** A guardian this near the ship, in km, jams its upload from a data container. */
export const JAM_RANGE_KM = 10;
/** A ship uploads from a data container within this distance of it, in km. */
export const UPLOAD_RANGE_KM = 2;
/** How far a Sentinel goes from its post, in km, before it asks whether to give up the fight (sentinelGiveUpKm). */
export const SENTINEL_LEASH_KM = 30;
/** Having given up, it fights again only once the ship is this much nearer its post than where it gave up, in km. */
export const SENTINEL_REJOIN_GAP_KM = 2;
/** It fights a ship that comes within this distance, in km. */
export const SENTINEL_AGGRO_KM = 12;
/** How far ahead, in seconds, it looks at the movement of a ship that comes nearer, before it picks a turn. */
export const SENTINEL_LOOK_AHEAD_SEC = 0.2;
/** The same for a ship that moves off: the time at which it follows one that flees at the distance it did before it looked ahead. At 0.2 s it stayed closer, and in played flights the ship lost half as much health again; at 0.1 s it lost less than before. */
export const SENTINEL_LOOK_AHEAD_LEAVING_SEC = 0.12;
/** The same for its own movement. Kept this short because its own speed points where it heads: at 0.2 s its turn rate shakes from frame to frame. */
export const SENTINEL_OWN_LOOK_AHEAD_SEC = 0.07;

/**
 * The heading of a Sentinel's orbit around the ship: standoffTurn, as every hostile flies it, for the
 * distance the two are about to be apart, not for the distance as it is. The ship's speed counts for
 * SENTINEL_LOOK_AHEAD_SEC when it comes nearer and for SENTINEL_LOOK_AHEAD_LEAVING_SEC when it moves
 * off, and the Sentinel's own for SENTINEL_OWN_LOOK_AHEAD_SEC. On a steady orbit neither changes the
 * distance, so a parked ship is circled at the same distance as with standoffTurn alone.
 *
 * It matters when a ship backs off and then charges. The Sentinel follows, turns out into its orbit as
 * it gets near, and has to keep turning out to get away from the charge. Steering by the distance
 * alone it saw the charge too late: it ended its turn, turned back in by a few degrees to settle into
 * the orbit, and turned out again as the ship came on. With the turn to follow the ship once it had
 * passed, that made three reversals, where tests/hostile-flight.spec.ts allows two.
 *
 * Its own speed matters when the ship flies about as fast as the Sentinel, at 0.75 to 0.85 of a
 * Ferrier's top speed. Behind such a ship it turned too far and back for seconds, because it saw how
 * fast it closed only once it was near.
 */
export function sentinelHeading(sentinel: {x: number; y: number; vx: number; vy: number}, ship: {x: number; y: number; vx: number; vy: number}): number {
  const dx = sentinel.x - ship.x;
  const dy = sentinel.y - ship.y;
  const distancePx = Math.hypot(dx, dy);
  // px/s at which each of the two makes the distance smaller, below 0 when it makes it larger. At the same spot there is no direction, so 0.
  const shipClosing = distancePx > 0 ? (ship.vx * dx + ship.vy * dy) / distancePx : 0;
  const ownClosing = distancePx > 0 ? -(sentinel.vx * dx + sentinel.vy * dy) / distancePx : 0;
  const shipAheadSec = shipClosing > 0 ? SENTINEL_LOOK_AHEAD_SEC : SENTINEL_LOOK_AHEAD_LEAVING_SEC;
  const soonKm = (distancePx - shipClosing * shipAheadSec - ownClosing * SENTINEL_OWN_LOOK_AHEAD_SEC) / PIXELS_PER_KM;
  return Math.atan2(dy, dx) + Math.PI / 2 + standoffTurn(soonKm, RIFT_SENTINEL.standoffKm, RIFT_SENTINEL.standoffBandKm);
}

/**
 * How far from a Sentinel's post the ship has to be, in km, before the Sentinel gives up the fight.
 *
 * A post guards the data containers of its stage that lie within the leash plus the jamming range: a
 * Sentinel at the end of its leash still jams an upload there. It must not leave a ship alone at one of
 * those, so the ship has to be past the farthest of them by the distance from which it can upload.
 * That is 34.6 km for the post near c2a, and 35.9 km for the two near c3a and c3b. A post with none
 * past the leash gives up at the leash. c2b, 40.4 km from the nearest post, is not guarded.
 */
export function sentinelGiveUpKm(stageId: string, post: {x: number; y: number}): number {
  const containers = RIFT_STAGES.find((stage) => stage.id === stageId)?.caches ?? [];
  const guarded = containers
    .map((container) => Math.hypot(container.x - post.x, container.y - post.y) / PIXELS_PER_KM)
    .filter((km) => km <= SENTINEL_LEASH_KM + JAM_RANGE_KM);
  return Math.max(SENTINEL_LEASH_KM, ...guarded.map((km) => km + UPLOAD_RANGE_KM));
}

/**
 * Whether a Sentinel has given up the fight, to fly back to its post and stay there. It gives up when
 * it is past its leash and the ship is past giveUpKm (sentinelGiveUpKm), and stays out of the fight
 * until the ship is SENTINEL_REJOIN_GAP_KM nearer the post than that.
 *
 * It used to look only at its own distance, with one limit for giving up and for fighting again. So
 * it turned for home at 30 km, was back inside a moment later, turned about for the ship, and
 * crossed the line again, for as long as the ship stayed near. A ship parked 26 to 30 km from the
 * post had the same trouble, because the orbit around it reaches past 30 km: now it is fought there
 * as anywhere else. Once it has given up, only the ship can start the fight again, so a Sentinel on
 * its own can't flip.
 */
export function sentinelReturns(returning: boolean, sentinelFromPostKm: number, shipFromPostKm: number, giveUpKm: number): boolean {
  if (returning) return shipFromPostKm > giveUpKm - SENTINEL_REJOIN_GAP_KM;
  return sentinelFromPostKm > SENTINEL_LEASH_KM && shipFromPostKm > giveUpKm;
}

/** A Sentinel this near its post, in px, is at it. */
const AT_POST_PX = 100;
/** What it repairs of each of its shield, armor and hull in a second on its way home. */
const REPAIR_PER_SEC = 40;
/** A bolt's speed in px/s, and how far ahead of the Sentinel's middle it leaves, in px. */
const [BOLT_PX_S, PROW_PX] = [700, 18];
/** Out of range its next bolt gets ready up to this many seconds, so the first one comes 0.5 s after it is back in range. */
const READY_OUT_OF_RANGE_SEC = 2;

export interface SentinelState {
  stageId: string;
  x: number;
  y: number;
  homeX: number;
  homeY: number;
  vx: number;
  vy: number;
  heading: number;
  shield: number;
  maxShield: number;
  armor: number;
  maxArmor: number;
  hull: number;
  maxHull: number;
  fireTimer: number;
  returning?: boolean;
}

export interface SentinelScene {
  ship: {x: number; y: number; vx: number; vy: number};
  /** The speed that RIFT_SENTINEL.speedShare is a share of, px/s (App.tsx hostileBaseSpeed). */
  baseSpeed: number;
  /** The ship is near enough to provoke it and has it selected or locked. */
  provoked: boolean;
  /** The ship is in space, not docked and not in a warp. */
  shipInSpace: boolean;
  /** The gate or conduit dialog is open, which freezes combat. */
  frozen: boolean;
}

/**
 * One frame of a Sentinel, `dt` seconds long: it moves and repairs `g`, and returns the bolt it fires,
 * or null. It fights a ship that comes near, provokes it or has damaged it. Out of a fight it flies
 * back to its post: at full speed, repairing itself, when it gave the fight up, and at two fifths of
 * that otherwise.
 */
export function stepSentinel(g: SentinelState, {ship, baseSpeed, provoked, shipInSpace, frozen}: SentinelScene, dt: number): {x: number; y: number; vx: number; vy: number} | null {
  const cruise = baseSpeed * RIFT_SENTINEL.speedShare;
  const distancePx = Math.hypot(ship.x - g.x, ship.y - g.y);
  const fromPostPx = Math.hypot(g.x - g.homeX, g.y - g.homeY);
  const shipFromPostKm = Math.hypot(ship.x - g.homeX, ship.y - g.homeY) / PIXELS_PER_KM;
  g.returning = sentinelReturns(g.returning === true, fromPostPx / PIXELS_PER_KM, shipFromPostKm, sentinelGiveUpKm(g.stageId, {x: g.homeX, y: g.homeY}));

  const damaged = g.shield < g.maxShield || g.armor < g.maxArmor || g.hull < g.maxHull;
  const fights = !g.returning && shipInSpace && (distancePx / PIXELS_PER_KM <= SENTINEL_AGGRO_KM || damaged || provoked);
  if (frozen || !fights) {
    g.fireTimer = 0;
    if (frozen) {
      // It stays where it is, and gets going again from a stop.
      g.vx *= 0.95;
      g.vy *= 0.95;
      return null;
    }
    flyHome(g, g.returning ? cruise : cruise * 0.4, cruise, fromPostPx, dt);
    if (g.returning && fromPostPx > AT_POST_PX) {
      g.shield = Math.min(g.maxShield, g.shield + REPAIR_PER_SEC * dt);
      g.armor = Math.min(g.maxArmor, g.armor + REPAIR_PER_SEC * dt);
      g.hull = Math.min(g.maxHull, g.hull + REPAIR_PER_SEC * dt);
    }
    return null;
  }

  steerHeading(g, sentinelHeading(g, ship), dt);
  move(g, cruise, dt);
  if (distancePx / PIXELS_PER_KM > RIFT_SENTINEL.fireRangeKm) {
    g.fireTimer = Math.min(g.fireTimer, READY_OUT_OF_RANGE_SEC);
    return null;
  }
  g.fireTimer += dt;
  if (g.fireTimer < RIFT_SENTINEL.fireCycleSec) return null;
  g.fireTimer = 0;
  // Aimed at where the ship is after four fifths of the bolt's flight.
  const x = g.x + Math.cos(g.heading) * PROW_PX;
  const y = g.y + Math.sin(g.heading) * PROW_PX;
  const flightSec = distancePx / BOLT_PX_S;
  const aim = Math.atan2(ship.y + ship.vy * flightSec * 0.8 - y, ship.x + ship.vx * flightSec * 0.8 - x);
  return {x, y, vx: Math.cos(aim) * BOLT_PX_S, vy: Math.sin(aim) * BOLT_PX_S};
}

function move(g: SentinelState, speed: number, dt: number) {
  g.vx = Math.cos(g.heading) * speed;
  g.vy = Math.sin(g.heading) * speed;
  g.x += g.vx * dt;
  g.y += g.vy * dt;
}

/**
 * Flies `g` to its post at `speed` and lets it slow down there to a stop. Its speed changes by at most
 * its cruise speed in a second, as the Warden's does, so it slows over its last half second of way.
 */
function flyHome(g: SentinelState, speed: number, cruise: number, fromPostPx: number, dt: number) {
  const toPostPx = fromPostPx - AT_POST_PX;
  // The speed from which it still comes to a stop in the way that is left.
  const wanted = toPostPx > 0 ? Math.min(speed, Math.sqrt(2 * cruise * toPostPx)) : 0;
  const is = Math.hypot(g.vx, g.vy);
  const next = is + Math.max(-cruise * dt, Math.min(cruise * dt, wanted - is));
  if (toPostPx > 0) steerHeading(g, Math.atan2(g.homeY - g.y, g.homeX - g.x), dt);
  move(g, next, dt);
}
