// Hostile catalog (design/content-tree.md, section 5, "A hostile that stands off past
// 8 km", step 49; built in step 50). It holds every hostile's stats: the Skiff (a HostileDef,
// with its post, patrol and leash), and the Belt Two pirate, the wave raiders, the Vael and
// Ash Drift heavy pirates, the Rift Corsair, the Rift Sentinels and the Rift Warden (each a
// HostileStats). App.tsx reads them; where each hostile is, how it flies and when it appears
// stay there, but for the Skiff's course out of a fight (skiffCourse, skiffKeepMoving). Every hostile turns
// through steerHeading here, and every engaged hostile but the Rift Warden steers to the turn
// standoffTurn gives (step 52).

import {PIXELS_PER_KM} from './flight';

/** The stats every hostile has. A field a hostile does not use is left out. */
export interface HostileStats {
  /** Its shield, armor and hull at full health. */
  shield: number;
  armor: number;
  hull: number;
  /** Share of a plain Ferrier's top speed at Navigation 0 (App.tsx hostileBaseSpeed, 88 px/s). */
  speedShare: number;
  /** The fastest it turns, in rad/s: steerHeading's cap for all its steering (step 52). Left out, it turns at steerHeading's own cap, HOSTILE_MAX_TURN_RAD_S. */
  turnRadS?: number;
  /** The distance it holds from the player, in km. */
  standoffKm: number;
  /** It closes or backs off when farther or nearer than the standoff by more than this; inside it, it orbits and steers back toward the standoff. */
  standoffBandKm: number;
  /** It fires only within this distance, in km, and only while the player is not warping. */
  fireRangeKm: number;
  /** Damage per bolt. */
  boltDamage: number;
  /** Seconds between bolts. */
  fireCycleSec: number;
  /** Seconds before it comes back after a kill. Left out for a hostile that does not come back on a wait of its own after a kill. */
  respawnSec?: number;
  /** MARKS for a kill: paid to the wallet, but for a Rift guardian banked in the run's manifest. */
  bounty: number;
}

export interface HostileDef extends HostileStats {
  /** Starts with `raider_`, so App.tsx isHostileTarget treats it as hostile. */
  id: string;
  name: string;
  /** The fastest it turns, in rad/s: steerHeading's cap for all its steering (step 52). */
  turnRadS: number;
  /** Seconds before it comes back after a kill. The wait counts down in any system while the ship is undocked, as the pirates' waits do. */
  respawnSec: number;
  /** Its post in its system, in world px: it patrols here and returns here when not fighting. */
  postX: number;
  postY: number;
  /** The radius of the circle it patrols around its post when not fighting, in km. */
  patrolRadiusKm: number;
  /** It stops fighting and goes back to its post once the player is farther than this from the post, in km. */
  leashKm: number;
  /** It (re)appears only while the player is farther than this from its post, in km, so it never pops into view, or as the player arrives in its system. */
  spawnClearKm: number;
}

/**
 * The Skiff (step 50): a light kiting hostile in Vael that holds 9.5 km and fires from
 * up to 12 km at the player's own top speed, so a Light Cannon (8 km) cannot reach it
 * without Navigation. A Lance Driver (12 km) can, and a warp ends its fire at once.
 * Raider-light: a raider's 60 shield, 40 armor and 30 hull, and a raider's 8-damage bolt
 * every 3 s. Its post is 10.5 km from both places a ship comes out by the Vael gate: a jump
 * from Harrow (App.tsx puts the ship at -2200, 1580) and a warp to the gate (the ship comes to
 * rest near -2311, 1696, measured). It patrols only 1.2 km around the post, so either arrival
 * is 9.3 to 11.7 km from it: inside its 12 km sight, outside a Light Cannon's 8 km. It meets
 * every ship that comes into Vael, and it does not join the Vael pirate's fight at the Vael
 * Belt (the probe lost a Gunnery III ship parked there in about 30 s, most of it to that
 * pirate, so a Skiff there could not be measured).
 * Shown as "Raider Skiff": the hangar already has a player hull called the Shade Skiff.
 * It turns at 3.5 rad/s, not the 1.5 of the other hostiles: a kiter must turn about faster
 * than a charging ship closes its 1.5 km margin over a Light Cannon (at 1.5 rad/s a ship
 * charging it got to 6.2 km, step 52's probe).
 */
export const SKIFF: HostileDef = {
  id: 'raider_skiff',
  name: 'Raider Skiff',
  shield: 60,
  armor: 40,
  hull: 30,
  speedShare: 1.0,
  turnRadS: 3.5,
  standoffKm: 9.5,
  standoffBandKm: 0.6,
  fireRangeKm: 12,
  boltDamage: 8,
  fireCycleSec: 3,
  respawnSec: 180,
  bounty: 300,
  postX: -2629,
  postY: 1281,
  patrolRadiusKm: 1.2,
  leashKm: 25,
  spawnClearKm: 20,
};

/**
 * The Pirate Frigate at Belt Two (-1500, 1100) in Harrow: the first hostile a new pilot
 * meets, and the Pest Control mission's target. Its HP is 1.4x the first tuning (60 shield,
 * 40 armor, 30 hull): that one died in about 18 s and cost a new pilot 35 shield. It flies
 * at 80% of a plain Ferrier's speed, holds 5.0 km and fires within 8.0 km, an 8-damage bolt
 * every 3.0 s. A kill pays 250 MARKS and starts a 180 s wait, after which it comes back at
 * Belt Two once the ship is more than 20 km away.
 */
export const BELT_PIRATE = {
  shield: 84,
  armor: 56,
  hull: 42,
  speedShare: 0.80,
  standoffKm: 5.0,
  standoffBandKm: 0.6,
  fireRangeKm: 8.0,
  boltDamage: 8,
  fireCycleSec: 3.0,
  respawnSec: 180,
  bounty: 250,
} satisfies HostileStats;

/**
 * A wave raider, two of which a Notice heat wave sends after the ship: the Belt Two pirate's
 * flight and fire (80% speed, 5.0 km standoff, an 8-damage bolt every 3.0 s within 8.0 km)
 * on its first tuning's HP. It does not respawn. Its 250 MARKS bounty is the Belt Two
 * pirate's, whether a weapon or defense drone makes the kill in Harrow or Vael.
 */
export const RAIDER = {
  shield: 60,
  armor: 40,
  hull: 30,
  speedShare: 0.80,
  standoffKm: 5.0,
  standoffBandKm: 0.6,
  fireRangeKm: 8.0,
  boltDamage: 8,
  fireCycleSec: 3.0,
  bounty: 250,
} satisfies HostileStats;

/**
 * The Heavy Pirate Frigate at Vael Belt (1400, -900): 200 shield, armor and hull and a
 * 22-damage bolt every 3.0 s within 8.0 km. It flies at 75% speed and holds 5.8 km. A kill
 * pays 600 MARKS and starts a 180 s wait, as the Belt Two pirate's does.
 */
export const VAEL_PIRATE = {
  shield: 200,
  armor: 200,
  hull: 200,
  speedShare: 0.75,
  standoffKm: 5.8,
  standoffBandKm: 0.6,
  fireRangeKm: 8.0,
  boltDamage: 22,
  fireCycleSec: 3.0,
  respawnSec: 180,
  bounty: 600,
} satisfies HostileStats;

/**
 * The recurring Heavy Pirate Frigate at Ash Drift (3000, -2000) in Harrow: the Vael pirate's
 * stats. It has no respawn wait of its own: App.tsx brings it in 8 km from the ship on Ash
 * Drift's fixed 90 s countdown while the ship is there.
 */
export const ASH_PIRATE = {
  shield: 200,
  armor: 200,
  hull: 200,
  speedShare: 0.75,
  standoffKm: 5.8,
  standoffBandKm: 0.6,
  fireRangeKm: 8.0,
  boltDamage: 22,
  fireCycleSec: 3.0,
  bounty: 600,
} satisfies HostileStats;

/**
 * The Rift Corsair, parked at Cinder Rift (-3500, 2200) in Harrow: the heavy pirates' stats,
 * back 60 s after a kill. Its wreck carries a Rift Sync.
 */
export const RIFT_CORSAIR = {
  shield: 200,
  armor: 200,
  hull: 200,
  speedShare: 0.75,
  standoffKm: 5.8,
  standoffBandKm: 0.6,
  fireRangeKm: 8.0,
  boltDamage: 22,
  fireCycleSec: 3.0,
  respawnSec: 60.0,
  bounty: 600,
} satisfies HostileStats;

/**
 * A Rift Sentinel, guarding a Rift stage: 40 shield, armor and hull, 80% speed, a 4.0 km
 * (200 px) orbit and a 10-damage plasma bolt every 2.5 s within 7.0 km (350 px). A kill
 * banks 250 MARKS in the run's manifest; a killed sentinel stays dead for the run.
 */
export const RIFT_SENTINEL = {
  shield: 40,
  armor: 40,
  hull: 40,
  speedShare: 0.8,
  standoffKm: 4.0,
  standoffBandKm: 0.5,
  fireRangeKm: 7.0,
  boltDamage: 10,
  fireCycleSec: 2.5,
  bounty: 250,
} satisfies HostileStats;

/**
 * The Rift Warden, by the Collapse Gate in Rift Stage 3: 120 shield, armor and hull, 50% speed,
 * a 5.0 km (250 px) standoff and a 12-damage heavy bolt every 3.0 s within 9.0 km (450 px).
 * Its shockwave stays in App.tsx. A kill banks 2,500 MARKS (and an Integrity Seal) in the
 * run's manifest and unlocks the gate.
 */
export const RIFT_WARDEN = {
  shield: 120,
  armor: 120,
  hull: 120,
  speedShare: 0.5,
  standoffKm: 5.0,
  standoffBandKm: 0.6,
  fireRangeKm: 9.0,
  boltDamage: 12,
  fireCycleSec: 3.0,
  bounty: 2500,
} satisfies HostileStats;

/**
 * How near the player must be before the Skiff starts a fight unprovoked, in km: its
 * fire range for a ship with the usual 8 km signature, and less for a quieter one in
 * the same proportion (the Shade's 3 km signature gives 4.5 km). The Vael pirate's
 * trigger is the signature itself; the Skiff sees farther because it fights farther.
 */
export function skiffAggroKm(signatureKm: number): number {
  return SKIFF.fireRangeKm * (signatureKm / 8);
}

/** At or below this speed, in px/s, the Skiff takes a ship for parked (skiffKeepsOff): 0.1 km/s. */
export const PARKED_PX_S = 5;

/**
 * Whether the Skiff, out of a fight, keeps an undocked ship beyond its fire range on its way to
 * its post (skiffCourse). It does, unless the ship is one it fights on sight at 12 km and is
 * parked inside its leash: then it flies straight to its post, and fights that ship if it comes
 * within 12 km of it on the way or on its patrol. So it keeps off a ship past its leash, one that
 * is warping, one too quiet for it to see at its fire range (the Shade), and one on the move.
 *
 * When it kept off a parked ship too, 8 of 120 recorded arrivals at the Vael gate had no fight.
 * The ship came out of its warp at 11.1 to 11.5 km while the Skiff faced away on its patrol. The
 * fight began, the Skiff passed 12 km as it turned about, and the fight ended. Then "to the post"
 * and "away from the ship" cancelled out at 13.18 km, and it hung still there for as long as the
 * ship stayed parked.
 *
 * It still keeps off a ship on the move, because flying home past one sent it back and forth
 * across 12 km again: up to 63 times in 40 s in the flights of tests/skiff-arrival.spec.ts
 * ("moving"), against 3 at most with the rule as it is.
 */
export function skiffKeepsOff(ship: {fromPostKm: number; signatureKm: number; warping: boolean; speedPx: number}): boolean {
  return ship.fromPostKm > SKIFF.leashKm || ship.warping || skiffAggroKm(ship.signatureKm) < SKIFF.fireRangeKm || ship.speedPx > PARKED_PX_S;
}

/** Where the Skiff steers and how fast it flies out of a fight: a heading in radians and a share of its top speed. */
export type SkiffCourse = {heading: number; speedShare: number};

/** Its pace round its patrol circle, as a share of its top speed. */
const PATROL_SHARE = 0.4;
/** Its pace on the way back to its post, as a share of its top speed. */
const RETURN_SHARE = 0.7;
const PATROL_PX = SKIFF.patrolRadiusKm * PIXELS_PER_KM;

/** How much a ship `distanceKm` from the Skiff pushes it away: 1 within its fire range, falling to 0 at 2 km past it, 14 km. */
function pushOff(distanceKm: number): number {
  return Math.max(0, Math.min(1, (SKIFF.fireRangeKm + 2 - distanceKm) / 2));
}

/** Whether the Skiff is on its way back to its post, farther from it than its patrol goes. */
function awayFromPost(skiff: {x: number; y: number}): boolean {
  return Math.hypot(skiff.x - SKIFF.postX, skiff.y - SKIFF.postY) > PATROL_PX + 40;
}

/**
 * The Skiff's course out of a fight: back to its post, then round its patrol circle, while it
 * keeps `ship` beyond its own fire range. `ship` is null when there is none to keep off: the ship
 * is docked, or is parked where the Skiff would fight it (skiffKeepsOff).
 *
 * It blends two directions, "to the post" and "away from the ship". Away from the ship counts
 * in full within the 12 km fire range and not at all past 14 km: a hard switch at 12 km sent
 * the Skiff back across it every few seconds. It starts at 12 km, not at the 8.9 km band edge,
 * because turning about from a homeward heading takes about a second while the two close at
 * up to 150 px/s (a test saw 4.7 km).
 *
 * For the heading, away from the ship also counts only as far as the way to the post fails to
 * open the distance: in full when flying there would close on the ship or hold its distance,
 * and not at all when it would open it at the Skiff's top speed or faster. So a ship that flies
 * off past the leash is no reason to turn away from it first and to the post after, which swung
 * the Skiff back the other way as it turned for home (Q80: 5 of 23 recorded runs of
 * tests/hostile-flight.spec.ts reversed three times). A ship much slower than the Skiff still
 * leaves part of that swing. The speed comes from the blend without that.
 *
 * The two directions can cancel out, about 13.2 km from the ship: skiffKeepMoving takes it from there.
 */
export function skiffCourse(skiff: {x: number; y: number; patrolAngle: number}, ship: {x: number; y: number; vx: number; vy: number} | null, topSpeedPx: number): SkiffCourse {
  const returning = awayFromPost(skiff);
  const goalX = returning ? SKIFF.postX : SKIFF.postX + Math.cos(skiff.patrolAngle) * PATROL_PX;
  const goalY = returning ? SKIFF.postY : SKIFF.postY + Math.sin(skiff.patrolAngle) * PATROL_PX;
  const patrolHeading = Math.atan2(goalY - skiff.y, goalX - skiff.x);
  const patrolShare = returning ? RETURN_SHARE : PATROL_SHARE;
  if (!ship) return {heading: patrolHeading, speedShare: patrolShare};

  const awayHeading = Math.atan2(skiff.y - ship.y, skiff.x - ship.x);
  const blend = (avoidance: number) => ({
    x: Math.cos(patrolHeading) * (1 - avoidance) * patrolShare + Math.cos(awayHeading) * avoidance,
    y: Math.sin(patrolHeading) * (1 - avoidance) * patrolShare + Math.sin(awayHeading) * avoidance,
  });
  const distanceKm = Math.hypot(skiff.x - ship.x, skiff.y - ship.y) / PIXELS_PER_KM;
  const near = pushOff(distanceKm);
  const flown = blend(near);
  const speedShare = Math.hypot(flown.x, flown.y);
  // How fast the way to the post closes on the ship, in the Skiff's top speeds: below 0, it opens the distance.
  const shipToward = (ship.vx * Math.cos(awayHeading) + ship.vy * Math.sin(awayHeading)) / topSpeedPx;
  const closing = shipToward - speedShare * Math.cos(patrolHeading - awayHeading);
  const steered = blend(near * Math.max(0, Math.min(1, 1 + closing)));
  return {heading: Math.atan2(steered.y, steered.x), speedShare};
}

/** What skiffKeepMoving remembers of a Skiff from one frame to the next. A side is 1 or -1, the sign of the turn from "away from the ship" to its way round it. */
type SkiffMemory = {
  /** Where the Skiff was when it was last asked, in px. */
  x: number;
  y: number;
  /** How much rules 1 and 2 count for the ship, 0 to 1 (OUTPACED). */
  pace: number;
  /** Rule 2: the side it goes round the ship on and how much of the rule has come in, 0 to 1, or null when it does not go round. */
  round: {side: 1 | -1; strength: number} | null;
  /** Rule 3: how long it has stood still in its patrol zone, in seconds, and the side it flies on by since then, or null. */
  stillSec: number;
  onSide: 1 | -1 | null;
};
// Beside the Skiff, not on it, so nothing is saved (as turnStates below).
const memories = new WeakMap<object, SkiffMemory>();
/** Farther than this from where it was when last asked, in px, the Skiff has been in a fight since, and remembers nothing. It flies about 1.5 px a frame. A new Skiff after a kill is a new object, with no memory. */
const MEMORY_LOST_PX = 10;

/**
 * How far a ship must be from the post, in km, for the Skiff to stay home on its patrol while it
 * keeps that ship off. On patrol it settles about 13.4 km from the ship. A nearer ship pushes it
 * out of its patrol zone (2 km round the post): measured with a parked Shade, up to 11.72 km.
 */
const HOME_HOLDS_KM = 11.75;
// Rule 2 comes in little by little, so the course does not jump when the ship comes near the post or the Skiff near the ship. It ends at once when the Skiff is home and can stay:
/** With the ship nearer the post than HOME_HOLDS_KM: from nothing there to in full this much nearer, 11.6 km. */
const ROUND_FADE_KM = 0.15;
/** And from what that gives to in full within this many seconds. Without this a Shade parked at 11.68 to 11.74 km would hold the rule at a part for good, and the Skiff shook left and right at the edge of its patrol zone, up to 50 times a minute. */
const ROUND_GROW_SEC = 2;
/** With the Skiff nearer the ship than 14 km: from nothing there to in full at this push (pushOff), 13.6 km. */
const ROUND_FULL_PUSH = 0.2;

/** Rules 1 and 2 count in full for a ship up to the Skiff's own top speed, and not at all for one this many times as fast or faster. The Skiff cannot keep a faster ship off, and load gives a Ferrier with Navigation I every speed from 88 to 96.8 px/s: with 1.1 here, from just over 88.4 to 91.1 px/s up to twice as many flights near its post came to a fight as without the two rules ("looping" in tests/skiff-standstill.spec.ts), and with 1.01 none more. That is for a steady speed and even frame times. */
const OUTPACED = 1.01;
/**
 * They stop counting at once when the ship flies faster, and come back, once it is slow again,
 * over this many seconds. A fast ship slows down each time it turns. When they came back at once,
 * one turning to and fro past the post kept some flights of the Skiff from getting home for good,
 * and one that slowed for 0.2 s each second had it turn left and right six times as often.
 */
const PACE_BACK_SEC = 20;

/** Slower than this, in px/s, the Skiff counts as standing still, and after this many seconds of it in its patrol zone it flies on (rule 3). */
const [STILL_PX_S, STILL_SEC] = [6, 12];

/**
 * How the Skiff goes round `ship`, or null when it does not. It starts when the ship is too near
 * the post for the Skiff to stay home (HOME_HOLDS_KM) and pushes it off, on the side the Skiff
 * faces then (`faced`). It keeps to that side until the ship is 14 km from the post or farther,
 * or until the Skiff is home, within its patrol zone, and can stay. skiffKeepMoving also ends it
 * for a ship the Skiff cannot keep off (OUTPACED).
 */
function goRound(last: SkiffMemory['round'], shipFromPostKm: number, distanceKm: number, returning: boolean, faced: 1 | -1, dt: number): SkiffMemory['round'] {
  const barred = Math.max(0, Math.min(1, (HOME_HOLDS_KM - shipFromPostKm) / ROUND_FADE_KM));
  if (last && (barred > 0 || (pushOff(shipFromPostKm) > 0 && returning))) return {side: last.side, strength: Math.max(barred, Math.min(1, last.strength + dt / ROUND_GROW_SEC))};
  return barred > 0 && pushOff(distanceKm) > 0 ? {side: faced, strength: barred} : null;
}

/**
 * `course` (skiffCourse), but the Skiff neither hangs still nor swings to and fro near `ship`,
 * the one it keeps off. "To the post" and "away from the ship" cancel out about 13.2 km from the
 * ship, and the Skiff hung still there: near a parked Shade, near a ship parked past the leash,
 * near one moving at up to about 10 px/s, and at home while a ship flew round its post. Three
 * rules change the course's way round the ship, the first two only near a ship that is not faster
 * than the Skiff and has not been for 20 s:
 *
 * 1. On its way back to its post it is never slower than the patrol pace. Where the course is, the
 *    Skiff adds as much of the way round the ship as brings it up to the pace, on the side it
 *    faces. So it passes a ship parked between it and its post, and gets home.
 * 2. With the ship too near the post (HOME_HOLDS_KM), the Skiff cannot stay home. Then it flies
 *    round the ship, at the pace or faster, always on one side (goRound), until the ship is gone
 *    or the Skiff can be home. Its circle can lead through its patrol zone: there it steers by the
 *    way back to its post, not round its patrol.
 * 3. In its patrol zone, once it has stood still for 12 s, it flies on as under rule 1, on the
 *    side it faced then, until its course is at the pace again or it is out of the zone.
 *
 * Rule 2 remembers its side because the course alone cannot keep it. From about 10.85 km between
 * the ship and the post, the course reaches the pace on part of the way round and points back to
 * the post's side. With rule 1 alone the Skiff turned back there, on one side and then the other:
 * 10 to 18 times in 240 s with a Shade parked 10.85 to 11.7 km from the post (medians of 64
 * starts, "circles" in tests/skiff-standstill.spec.ts), where it now circles and never turns
 * back. Taking the side from its heading each frame is enough near a parked ship. Near one that
 * drifts about 12 km from the post it is not: in the 768 flights of "drifting" there, the Skiff
 * then turned back 970 times, against 128 with the side remembered, and 387 without these rules.
 * The price of the memory: when the ship moves off to 12 to 14 km from the post, the Skiff goes on
 * round it to get home, not back the shorter way.
 *
 * Rules 1 and 2 are for a ship no faster than the Skiff (`topSpeedPx`), and fade out for one up to
 * a hundredth faster (OUTPACED, PACE_BACK_SEC). From there the Skiff steers by the course alone,
 * but for rule 3. Rule 2 took it out to a fast ship that flew round near its post and came past
 * again: at 97 to 132 px/s, in loops of 13 km round a point 2 km from the post, it fired 311 shots
 * in 48 flights that have no fight without the rule. Rule 1 made it turn left and right by turns
 * near some fast ships that circle: up to 41 times in 90 s, against once without it.
 *
 * Where it can stay home, the course within the patrol is left alone until rule 3: there the goal
 * itself goes round, so near a parked ship the Skiff was slow for at most about 10 s at a time in
 * the cases of tests/skiff-standstill.spec.ts, and a pace held there sent it left and right by
 * turns (24 reversals a minute for 4, simulated with a Shade parked 12 km from the post).
 *
 * A parked ship it keeps off, and one moving at 5 to 10 px/s, stay beyond the 12 km fire range in
 * the cases of that test file. A ship as fast as the Skiff or faster can come nearer, with or
 * without these rules.
 */
export function skiffKeepMoving(skiff: {x: number; y: number; heading: number}, ship: {x: number; y: number; vx: number; vy: number} | null, course: SkiffCourse, topSpeedPx: number, dt: number): SkiffCourse {
  if (!ship) {
    memories.delete(skiff);
    return course;
  }
  const awayHeading = Math.atan2(skiff.y - ship.y, skiff.x - ship.x);
  const faced = Math.sin(skiff.heading - awayHeading) >= 0 ? 1 : -1;
  const returning = awayFromPost(skiff);
  const distanceKm = Math.hypot(skiff.x - ship.x, skiff.y - ship.y) / PIXELS_PER_KM;

  const last = memories.get(skiff);
  const known = last && Math.hypot(skiff.x - last.x, skiff.y - last.y) <= MEMORY_LOST_PX ? last : null;
  // How much rules 1 and 2 count. The third power, so that half way through the fade an eighth of them is left.
  const paceNow = Math.max(0, Math.min(1, (OUTPACED - Math.hypot(ship.vx, ship.vy) / topSpeedPx) / (OUTPACED - 1))) ** 3;
  const pace = known ? Math.min(paceNow, known.pace + dt / PACE_BACK_SEC) : paceNow;
  const round = pace > 0 ? goRound(known?.round ?? null, Math.hypot(ship.x - SKIFF.postX, ship.y - SKIFF.postY) / PIXELS_PER_KM, distanceKm, returning, faced, dt) : null;
  let [stillSec, onSide] = [known?.stillSec ?? 0, known?.onSide ?? null];
  if (returning || course.speedShare >= PATROL_SHARE) [stillSec, onSide] = [0, null];
  else if (onSide === null) {
    stillSec = course.speedShare * topSpeedPx < STILL_PX_S ? stillSec + dt : 0;
    if (stillSec >= STILL_SEC) onSide = faced;
  }
  memories.set(skiff, {x: skiff.x, y: skiff.y, pace, round, stillSec, onSide});

  // Each course as its way out from the ship and its way round it.
  const split = (c: SkiffCourse) => ({out: c.speedShare * Math.cos(c.heading - awayHeading), round: c.speedShare * Math.sin(c.heading - awayHeading)});
  const join = (out: number, around: number): SkiffCourse => ({heading: awayHeading + Math.atan2(around, out), speedShare: Math.hypot(out, around)});
  /** How fast round the ship brings a course with this way out up to the pace. */
  const paceRound = (out: number) => Math.sqrt(Math.max(0, PATROL_SHARE ** 2 - out ** 2));
  const mix = (from: number, to: number, part: number) => from + (to - from) * part;

  const own = split(course);
  // Rules 1 and 3: the way round on that side, up to the pace.
  const wayOn = course.speedShare >= PATROL_SHARE ? null : returning ? faced : onSide;
  const passing = wayOn === null ? own : {out: own.out, round: wayOn * paceRound(own.out)};
  const passed = wayOn === null ? course : {heading: join(passing.out, passing.round).heading, speedShare: PATROL_SHARE};
  // A ship it cannot keep off: rule 3 only.
  const plain = returning ? course : passed;
  if (pace <= 0) return plain;

  let flown = passed;
  const near = pushOff(distanceKm);
  if (round && near > 0) {
    // Rule 2. Within the patrol zone, the way back to the post in place of the patrol's.
    let circling = own;
    if (!returning) {
      const homeHeading = Math.atan2(SKIFF.postY - skiff.y, SKIFF.postX - skiff.x) - awayHeading;
      const home = (1 - near) * RETURN_SHARE;
      circling = {out: Math.cos(homeHeading) * home + near, round: Math.sin(homeHeading) * home};
    }
    const part = round.strength * Math.min(1, near / ROUND_FULL_PUSH);
    const mixed = join(mix(passing.out, circling.out, part), mix(passing.round, round.side * Math.max(Math.abs(circling.round), paceRound(circling.out)), part));
    // The two can cancel out in the mix as well. Away from home it stays at the pace, and at home it comes up to it as the rule comes in.
    flown = {heading: mixed.heading, speedShare: Math.max(returning || wayOn !== null ? PATROL_SHARE : PATROL_SHARE * part, mixed.speedShare)};
  }
  if (pace >= 1 || flown === plain) return flown;
  // A ship a little faster than the Skiff: part of the way from the one course to the other. These can cancel out too, and the Skiff then stood still for up to 13.2 s and turned left and right more: so up to the pace, the speed is mixed by itself.
  const [from, to] = [split(plain), split(flown)];
  const mixed = join(mix(from.out, to.out, pace), mix(from.round, to.round, pace));
  return {heading: mixed.heading, speedShare: Math.max(mixed.speedShare, Math.min(PATROL_SHARE, mix(plain.speedShare, flown.speedShare, pace)))};
}

/**
 * The turn, in radians, that a hostile inside its standoff band adds to the tangent of its
 * orbit around the ship: it steers to angleFromPlayer + pi/2 + this, where angleFromPlayer
 * points from the ship to the hostile. A positive turn bends the orbit inward and a negative
 * one outward, so a hostile past its standoff turns in, one short of it turns out, and one at
 * it flies the tangent: it holds its standoff. At most 0.4 rad (about 23 degrees). Since step
 * 52 App.tsx reaches it through standoffTurn, which is this inside the band: the Belt Two and
 * Vael pirate, the raider loop (wave raiders and the Skiff), the Ash Drift heavy pirate, the
 * Rift Corsair and the Rift Sentinel. The Rift Warden flies the plain tangent, with no turn.
 * Before step 51, App.tsx had five copies with the opposite sign, so a hostile rode a band
 * edge; step 50 had turned around only the Skiff's branch of the raider copy.
 */
export function inBandTurn(distanceKm: number, standoffKm: number): number {
  return Math.max(-0.4, Math.min(0.4, (distanceKm - standoffKm) * 0.4));
}

/** The width, in km, of the outer part of each side of a band, over which the turn off the tangent grows to a quarter turn (standoffTurn). */
export const STANDOFF_RAMP_KM = 0.3;

/**
 * The turn off the tangent of a hostile's orbit around the ship, for every distance (step 52):
 * App.tsx steers an engaged hostile to angleFromPlayer + pi/2 + this. In the middle of the band
 * it is inBandTurn; over the band's last STANDOFF_RAMP_KM on each side it grows to a quarter
 * turn, pi/2, reached at the edge and held past it: straight at the ship past the outer edge and
 * straight away from it inside the inner edge, from the same edges as the old approach and
 * back-off cases. It never jumps: before, the target heading jumped about 76 degrees at each band
 * edge, and a hostile flying at an edge flipped between two headings. A ramp past the edges
 * instead let a ship that charged the Skiff at its own speed settle at 8.6 km, not 8.9.
 */
export function standoffTurn(distanceKm: number, standoffKm: number, bandKm: number): number {
  const off = distanceKm - standoffKm;
  const ramp = Math.min(STANDOFF_RAMP_KM, bandKm);
  const inner = bandKm - ramp;
  if (Math.abs(off) <= inner) return inBandTurn(distanceKm, standoffKm);
  const side = Math.sign(off);
  const start = Math.abs(inBandTurn(standoffKm + side * inner, standoffKm));
  return side * (start + (Math.PI / 2 - start) * Math.min(1, (Math.abs(off) - inner) / ramp));
}

/** The fastest a hostile turns, in radians a second (86 degrees a second), unless steerHeading is given another cap (the Skiff's turnRadS). */
export const HOSTILE_MAX_TURN_RAD_S = 1.5;
/** The most a hostile's turn rate changes in a second at that cap: a turn starts and ends over a third of a second. A cap given to steerHeading gets the same third of a second. */
export const HOSTILE_TURN_ACCEL_RAD_S2 = 4.5;
/** Per second, the share of the gap between heading and target that a hostile turns to close, on top of the target's own rotation. */
const TURN_GAIN_PER_S = 3;

const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const clampAbs = (x: number, most: number) => Math.max(-most, Math.min(most, x));

type TurnState = {heading: number; rate: number; target: number | null};
// Beside each hostile, not on it, so nothing is saved. Hostile objects live across frames.
const turnStates = new WeakMap<object, TurnState>();

/**
 * Turns `ship` toward `target` for a step of `dt` seconds, as a ship turns (step 52): at most
 * `maxRate` rad/s, its turn rate changing by at most three times `maxRate` a second, so it flies
 * straight or in a steady arc and never flips from frame to frame. It adds the target's own
 * rotation, so it holds a steady orbit without lagging outward. It starts from no turn whenever
 * the heading was set outside it (a spawn, a respawn), and a step of 0 s or less changes nothing.
 * Every hostile turn in App.tsx goes through it; only a spawn or respawn sets a heading outright.
 */
export function steerHeading(ship: {heading: number}, target: number, dt: number, maxRate = HOSTILE_MAX_TURN_RAD_S): void {
  if (!(dt > 0)) return;
  let st = turnStates.get(ship);
  if (!st || st.heading !== ship.heading) {
    st = {heading: ship.heading, rate: 0, target: null};
    turnStates.set(ship, st);
  }
  const targetRate = st.target === null ? 0 : clampAbs(wrapAngle(target - st.target) / dt, maxRate);
  const want = clampAbs(targetRate + TURN_GAIN_PER_S * wrapAngle(target - ship.heading), maxRate);
  const accel = maxRate * (HOSTILE_TURN_ACCEL_RAD_S2 / HOSTILE_MAX_TURN_RAD_S);
  st.rate += clampAbs(want - st.rate, accel * dt);
  ship.heading += st.rate * dt;
  st.heading = ship.heading;
  st.target = target;
}
