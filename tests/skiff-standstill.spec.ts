import {readFileSync} from 'node:fs';
import {expect, test} from '@playwright/test';
import fc from 'fast-check';
import {PIXELS_PER_KM} from '../content/flight';
import {SKIFF, skiffAggroKm, skiffCourse, skiffKeepMoving, skiffKeepsOff, standoffTurn, steerHeading} from '../content/hostiles';
import {expectClean, flyTo, launch, RICH} from './helpers';

// Out of a fight the Skiff steers by "to its post" and "away from the ship", and about 13.2 km from
// a ship it keeps off the two cancel out: it hung still there (content/hostiles.ts skiffKeepMoving).
// tests/skiff-arrival.spec.ts has the ships it would fight, which it no longer keeps off when they
// are parked. Here are the ones it does: a parked Shade, a ship parked past the 25 km leash and a
// slow one, stepped with fixed 1/60 s frames, so each case gives the same result every time.

const DT = 1 / 60;
/** A plain Ferrier's top speed at Navigation 0, px/s (content/flight.ts), which is the Skiff's own. */
const TOP = 88;
/** Every hull's signature but the Shade's, and the Shade's (constants.ts getShipSignatureKm). */
const [PLAIN_KM, SHADE_KM] = [8, 3];
/** Slower than this, in px/s, the Skiff counts as standing still, and this long in a row, in seconds, as hanging. */
const [STILL_PX_S, HANG_SEC] = [6, 20];
/** Nearer the post than this, in km, a ship it keeps off leaves the Skiff no way to stay home (content/hostiles.ts HOME_HOLDS_KM). */
const HOME_KM = 11.75;
/** The Skiff's patrol pace, a share of its top speed, and how far from its post its patrol zone goes, in px (content/hostiles.ts). */
const [PACE, ZONE_PX] = [0.4, SKIFF.patrolRadiusKm * PIXELS_PER_KM + 40];
type Skiff = {x: number; y: number; heading: number; patrolAngle: number};
type Ship = {x: number; y: number; vx: number; vy: number};
type Rule = typeof skiffKeepMoving;
/** Before the fix it flew skiffCourse as it came. */
const before: Rule = (_skiff, _ship, course) => course;
/**
 * The first fix (ca68eba), written out on its own: below the patrol pace, and outside the patrol
 * zone, it adds the way round the ship on the side the Skiff faces. It ended the hanging, but near
 * a Shade parked 10.85 to 11.7 km from the post the Skiff swung to and fro ("circles" below).
 */
const firstFix: Rule = (skiff, ship, course) => {
  if (!ship || course.speedShare >= PACE || Math.hypot(skiff.x - SKIFF.postX, skiff.y - SKIFF.postY) <= ZONE_PX) return course;
  const away = Math.atan2(skiff.y - ship.y, skiff.x - ship.x);
  const out = course.speedShare * Math.cos(course.heading - away);
  return {heading: away + Math.atan2((Math.sin(skiff.heading - away) >= 0 ? 1 : -1) * Math.sqrt(PACE ** 2 - out ** 2), out), speedShare: PACE};
};
const angles = (n: number) => Array.from({length: n}, (_, i) => (i * 2 * Math.PI) / n);
const kmApart = (a: {x: number; y: number}, b: {x: number; y: number}) => Math.hypot(a.x - b.x, a.y - b.y) / PIXELS_PER_KM;

/** Steps the Skiff as App.tsx does, in and out of a fight, with the ship moved by `fly` each frame. */
function meet(skiff: Skiff, ship: Ship, sec: number, signatureKm: number, rule: Rule, fly?: (ship: Ship, skiff: Skiff, sec: number) => void) {
  let [stillSec, longestStillSec, crossings, nearestKm, reversals] = [0, 0, 0, Infinity, 0];
  let [windowHeading, lastTurn] = [skiff.heading, 0];
  let was: boolean | null = null;
  for (let i = 0; i < Math.round(sec / DT); i++) {
    fly?.(ship, skiff, i * DT);
    ship.x += ship.vx * DT;
    ship.y += ship.vy * DT;
    const km = kmApart(skiff, ship);
    const fromPostKm = kmApart(ship, {x: SKIFF.postX, y: SKIFF.postY});
    const inside = km <= SKIFF.fireRangeKm;
    if (was !== null && inside !== was) crossings++;
    was = inside;
    nearestKm = Math.min(nearestKm, km);
    let share = 1;
    if (fromPostKm <= SKIFF.leashKm && km <= skiffAggroKm(signatureKm)) {
      steerHeading(skiff, Math.atan2(skiff.y - ship.y, skiff.x - ship.x) + Math.PI / 2 + standoffTurn(km, SKIFF.standoffKm, SKIFF.standoffBandKm), DT, SKIFF.turnRadS);
    } else {
      skiff.patrolAngle += 0.25 * DT;
      const keptOff = skiffKeepsOff({fromPostKm, signatureKm, warping: false, speedPx: Math.hypot(ship.vx, ship.vy)}) ? ship : null;
      const course = rule(skiff, keptOff, skiffCourse(skiff, keptOff, TOP));
      share = course.speedShare;
      if (TOP * share > 0.01) steerHeading(skiff, course.heading, DT, SKIFF.turnRadS);
    }
    skiff.x += Math.cos(skiff.heading) * TOP * share * DT;
    skiff.y += Math.sin(skiff.heading) * TOP * share * DT;
    stillSec = TOP * share < STILL_PX_S ? stillSec + DT : 0;
    longestStillSec = Math.max(longestStillSec, stillSec);
    // A reversal as tests/flight.ts counts one: a turn the other way, over 0.25 s windows.
    if (i % 15 === 14) {
      const rate = (skiff.heading - windowHeading) / 0.25;
      windowHeading = skiff.heading;
      const turn = Math.abs(rate) < 0.1 ? 0 : Math.sign(rate);
      if (turn && lastTurn && turn !== lastTurn) reversals++;
      if (turn) lastTurn = turn;
    }
  }
  return {longestStillSec, crossings, nearestKm, reversals, endFromPostKm: kmApart(skiff, {x: SKIFF.postX, y: SKIFF.postY})};
}

/** 256 starts: the Skiff 18 km from the ship on 16 sides, facing 4 ways, the ship heading 4 ways. */
function starts(postKm: number, speed: number) {
  const all: (() => [Skiff, Ship])[] = [];
  for (const from of angles(16)) for (const heading of angles(4)) for (const course of angles(4)) {
    all.push(() => {
      const ship = {x: SKIFF.postX + postKm * PIXELS_PER_KM, y: SKIFF.postY, vx: Math.cos(course) * speed, vy: Math.sin(course) * speed};
      return [{x: ship.x + Math.cos(from) * 18 * PIXELS_PER_KM, y: ship.y + Math.sin(from) * 18 * PIXELS_PER_KM, heading, patrolAngle: 0}, ship];
    });
  }
  return all;
}

// The last column is how many of the 256 starts hung before the fix, in the same 60 s.
const CASES: {who: string; postKm: number; signatureKm: number; speed: number; hungBefore: number}[] = [
  {who: 'a Shade parked 2 km from the post', postKm: 2, signatureKm: SHADE_KM, speed: 0, hungBefore: 256},
  {who: 'a Shade parked 6 km from the post', postKm: 6, signatureKm: SHADE_KM, speed: 0, hungBefore: 104},
  {who: 'a Shade parked 10.5 km from the post', postKm: 10.5, signatureKm: SHADE_KM, speed: 0, hungBefore: 160},
  {who: 'a Shade parked 12 km from the post', postKm: 12, signatureKm: SHADE_KM, speed: 0, hungBefore: 16},
  {who: 'a ship at 5.01 px/s', postKm: 10.5, signatureKm: PLAIN_KM, speed: 5.01, hungBefore: 64},
  {who: 'a ship at 6 px/s', postKm: 10.5, signatureKm: PLAIN_KM, speed: 6, hungBefore: 22},
  {who: 'a ship at 8 px/s', postKm: 10.5, signatureKm: PLAIN_KM, speed: 8, hungBefore: 8},
  {who: 'a ship at 10 px/s', postKm: 10.5, signatureKm: PLAIN_KM, speed: 10, hungBefore: 4},
  {who: 'a ship parked 25.1 km from the post', postKm: 25.1, signatureKm: PLAIN_KM, speed: 0, hungBefore: 16},
  {who: 'a ship parked 32 km from the post', postKm: 32, signatureKm: PLAIN_KM, speed: 0, hungBefore: 16},
];

for (const {who, postKm, signatureKm, speed, hungBefore} of CASES) {
  test(`standstill: near ${who} the Skiff keeps moving and stays beyond 12 km`, () => {
    const was = starts(postKm, speed).map((start) => meet(...start(), 60, signatureKm, before));
    expect(was.filter((r) => r.longestStillSec >= HANG_SEC), 'before the fix').toHaveLength(hungBefore);
    const now = starts(postKm, speed).map((start) => meet(...start(), 60, signatureKm, skiffKeepMoving));
    expect(Math.max(...now.map((r) => r.longestStillSec))).toBeLessThan(10);
    expect(Math.min(...now.map((r) => r.nearestKm))).toBeGreaterThan(SKIFF.fireRangeKm);
  });
}

test('past the leash: the Skiff flies round a ship parked between it and its post, and gets home', () => {
  // Straight behind the ship, facing it: before the fix it hung there for good.
  for (const postKm of [25.1, 28, 32]) for (const at of angles(8)) {
    const start = (): [Skiff, Ship] => {
      const ship = {x: SKIFF.postX + Math.cos(at) * postKm * PIXELS_PER_KM, y: SKIFF.postY + Math.sin(at) * postKm * PIXELS_PER_KM, vx: 0, vy: 0};
      return [{x: ship.x + Math.cos(at) * 18 * PIXELS_PER_KM, y: ship.y + Math.sin(at) * 18 * PIXELS_PER_KM, heading: at + Math.PI, patrolAngle: 0}, ship];
    };
    expect(meet(...start(), 90, PLAIN_KM, before).endFromPostKm).toBeGreaterThan(postKm + 13);
    expect(meet(...start(), 90, PLAIN_KM, skiffKeepMoving).endFromPostKm).toBeLessThan(2.1);
  }
});

test('smooth: near a parked Shade it does not turn left and right by turns more than before', () => {
  // Only the starts that did not hang before are compared: one that hung has no turns to count.
  let compared = 0;
  for (const postKm of [2, 6, 10.5, 12, 13, 14]) {
    let [was, now, flew] = [0, 0, 0];
    for (const start of starts(postKm, 0).filter((_, i) => i % 4 === 0)) {
      const old = meet(...start(), 120, SHADE_KM, before);
      if (old.longestStillSec >= HANG_SEC) continue;
      flew++;
      was += old.reversals / 2;
      now += meet(...start(), 120, SHADE_KM, skiffKeepMoving).reversals / 2;
    }
    compared += flew;
    if (flew) console.log(`Shade ${postKm} km from the post: ${(now / flew).toFixed(2)} reversals a minute, ${(was / flew).toFixed(2)} before, ${flew} starts`);
    if (flew) expect(now / flew, `reversals a minute, Shade ${postKm} km from the post`).toBeLessThan(was / flew + 1);
  }
  expect(compared).toBeGreaterThan(150);
});

// The ship here has the 8 km signature and starts 12 to 20 km from the post, so its flights are a guard: they
// also pass without skiffKeepMoving. "moving Shade" below flies the Shade, where the rule makes the difference.
test('moving: at any speed the ship is not crossed back and forth, and a chase gets no nearer than before', () => {
  let cases = 0;
  const wrong: string[] = [];
  for (const speed of [1, 5, 5.01, 7, 10, 15, 30, 50, 70, TOP]) for (const turn of [0, 0.1, -0.2]) for (const postKm of [12, 16, 20]) for (const at of angles(4)) for (const course of angles(8)) {
    cases++;
    const skiff = {x: SKIFF.postX + SKIFF.patrolRadiusKm * PIXELS_PER_KM, y: SKIFF.postY, heading: Math.PI / 2, patrolAngle: 0};
    const ship = {x: SKIFF.postX + Math.cos(at) * postKm * PIXELS_PER_KM, y: SKIFF.postY + Math.sin(at) * postKm * PIXELS_PER_KM, vx: 0, vy: 0};
    const {crossings} = meet(skiff, ship, 40, PLAIN_KM, skiffKeepMoving, (s, _skiff, sec) => {
      s.vx = Math.cos(course + turn * sec) * speed;
      s.vy = Math.sin(course + turn * sec) * speed;
    });
    if (crossings > 3) wrong.push(`${speed} px/s, turn ${turn}, ${postKm} km at ${at.toFixed(2)}, course ${course.toFixed(2)}: ${crossings} crossings`);
  }
  expect(cases).toBe(2880);
  expect(wrong).toEqual([]);

  // A Shade that parks for 20 s and then flies at the Skiff at the Skiff's own speed.
  const nearest = (rule: Rule) => Math.min(...[6, 10.5].flatMap((postKm) => starts(postKm, 0).map((start) => {
    let nearestKm = Infinity;
    meet(...start(), 60, SHADE_KM, rule, (s, k, sec) => {
      if (sec < 20) return;
      const a = Math.atan2(k.y - s.y, k.x - s.x);
      s.vx = Math.cos(a) * TOP;
      s.vy = Math.sin(a) * TOP;
      nearestKm = Math.min(nearestKm, kmApart(k, s));
    });
    return nearestKm;
  })));
  expect(nearest(skiffKeepMoving)).toBeGreaterThanOrEqual(nearest(before));
});

test('moving Shade: of 4,800 flights at most one still hangs, and none crosses 12 km more than 3 times', () => {
  const total = {flights: 0, hungBefore: 0, hung: 0, over3Before: 0, over3: 0, mostCrossings: 0, mostReversalsBefore: 0, mostReversals: 0};
  for (const speed of [1, 5, 5.01, 7, 10, 15, 30, 50, 70, TOP]) for (const turn of [0, 0.1, -0.2]) for (const postKm of [2, 6, 12, 16, 20]) for (const at of angles(4)) for (const course of angles(8)) {
    const flight = (rule: Rule) => {
      const skiff = {x: SKIFF.postX + SKIFF.patrolRadiusKm * PIXELS_PER_KM, y: SKIFF.postY, heading: Math.PI / 2, patrolAngle: 0};
      const ship = {x: SKIFF.postX + Math.cos(at) * postKm * PIXELS_PER_KM, y: SKIFF.postY + Math.sin(at) * postKm * PIXELS_PER_KM, vx: 0, vy: 0};
      return meet(skiff, ship, 60, SHADE_KM, rule, (s, _skiff, sec) => {
        s.vx = Math.cos(course + turn * sec) * speed;
        s.vy = Math.sin(course + turn * sec) * speed;
      });
    };
    const [was, now] = [flight(before), flight(skiffKeepMoving)];
    total.flights++;
    if (was.longestStillSec >= HANG_SEC) total.hungBefore++;
    if (now.longestStillSec >= HANG_SEC) total.hung++;
    if (was.crossings > 3) total.over3Before++;
    if (now.crossings > 3) total.over3++;
    total.mostCrossings = Math.max(total.mostCrossings, now.crossings);
    total.mostReversalsBefore = Math.max(total.mostReversalsBefore, was.reversals);
    total.mostReversals = Math.max(total.mostReversals, now.reversals);
    // Every flight the limits below are about, before -> now.
    if (now.longestStillSec >= HANG_SEC || now.crossings > 3 || was.crossings > 3) {
      console.log(`Shade at ${speed} px/s, turn ${turn}, ${postKm} km at ${at.toFixed(2)}, course ${course.toFixed(2)}: still ${was.longestStillSec.toFixed(1)} -> ${now.longestStillSec.toFixed(1)} s, crossings ${was.crossings} -> ${now.crossings}, nearest ${was.nearestKm.toFixed(2)} -> ${now.nearestKm.toFixed(2)} km`);
    }
  }
  console.log('moving Shade, 60 s flights', JSON.stringify(total));
  expect(total.flights).toBe(4800);
  expect(total.hungBefore).toBeGreaterThan(100);
  expect(total.hung).toBeLessThanOrEqual(1);
  expect(total.over3).toBe(0);
  expect(total.mostCrossings).toBeLessThanOrEqual(3);
});

/** It has turned back when it has come this far back round the ship, in radians: 15 degrees, about 170 px of its way. */
const BACK = Math.PI / 12;
/** How long each flight is, and how much of its start, in which the Skiff arrives, is not counted, in seconds. */
const [FLIGHT_SEC, ARRIVE_SEC] = [300, 60];

/** Counts how far round the ship the Skiff has gone, and how often it has turned back. Call it once a frame. */
function lap() {
  let [last, round, farthest, way, turnedBack]: [number | null, number, number, number, number] = [null, 0, 0, 0, 0];
  return {
    see(ship: {x: number; y: number}, skiff: {x: number; y: number}) {
      const angle = Math.atan2(skiff.y - ship.y, skiff.x - ship.x);
      if (last !== null) round += Math.atan2(Math.sin(angle - last), Math.cos(angle - last));
      last = angle;
      if (way === 0) {
        if (Math.abs(round) >= BACK) [way, farthest] = [Math.sign(round), round];
      } else if (way * (round - farthest) > 0) farthest = round;
      else if (way * (farthest - round) >= BACK) [turnedBack, way, farthest] = [turnedBack + 1, -way, round];
    },
    result: () => ({turnedBack, rounds: Math.abs(round) / (2 * Math.PI)}),
  };
}

/** One flight near a Shade, with what "swing", "circles" and "drifting" look at. */
function circle([skiff, ship]: [Skiff, Ship], rule: Rule, sec = FLIGHT_SEC, signatureKm = SHADE_KM, fly?: (ship: Ship, sec: number) => void) {
  const laps = lap();
  let nearestPostKm = Infinity;
  const flown = meet(skiff, ship, sec, signatureKm, rule, (s, k, t) => {
    fly?.(s, t);
    if (t < ARRIVE_SEC) return;
    laps.see(s, k);
    nearestPostKm = Math.min(nearestPostKm, kmApart(k, {x: SKIFF.postX, y: SKIFF.postY}));
  });
  return {...flown, ...laps.result(), nearestPostKm};
}
const median = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
const spread = (values: number[], digits: number) => [Math.min(...values), median(values), Math.max(...values)].map((v) => v.toFixed(digits)).join(' / ');

test('swing: with a Shade parked 10.5 to 13 km from the post the Skiff keeps moving, beyond 12 km, and never turns back', () => {
  for (const postKm of [10.5, 10.85, 10.95, 11, 11.1, 11.18, 11.3, 11.5, 11.8, 12, 12.5, 13]) for (const [name, rule] of [['before', before], ['now', skiffKeepMoving]] as const) {
    // A parked ship has no course, so 64 of the 256 starts differ.
    const flights = starts(postKm, 0).filter((_, i) => i % 4 === 0).map((start) => circle(start(), rule));
    console.log(`Shade ${postKm} km from the post, ${name}, ${flights.length} starts, min / median / max: turned back ${spread(flights.map((f) => f.turnedBack), 0)} times in ${FLIGHT_SEC - ARRIVE_SEC} s (${flights.filter((f) => f.turnedBack > 1).length} starts more than once), net rounds of the ship ${spread(flights.map((f) => f.rounds), 2)}, reversals in ${FLIGHT_SEC} s ${spread(flights.map((f) => f.reversals), 0)}, nearest the post ${spread(flights.map((f) => f.nearestPostKm), 2)} km, longest still ${spread(flights.map((f) => f.longestStillSec), 1)} s`);
    if (rule === before) continue;
    expect(flights).toHaveLength(64);
    expect(Math.max(...flights.map((f) => f.longestStillSec)), `longest still, Shade ${postKm} km from the post`).toBeLessThan(HANG_SEC);
    expect(Math.min(...flights.map((f) => f.nearestKm)), `nearest, Shade ${postKm} km from the post`).toBeGreaterThan(SKIFF.fireRangeKm);
    expect(Math.max(...flights.map((f) => f.turnedBack)), `most times turned back, Shade ${postKm} km from the post`).toBe(0);
  }
});

// Here the Skiff cannot stay home: the ship pushes it out of its patrol zone. So it has to circle. The last column is how often it turned back with the first fix, the median of its 64 starts from 18 km.
const SWUNG: [number, number][] = [[10.85, 10], [10.95, 12], [11, 12], [11.1, 14], [11.18, 14], [11.3, 15], [11.5, 18], [11.7, 18]];
for (const [postKm, swung] of SWUNG) {
  test(`circles: round a Shade parked ${postKm} km from the post the Skiff flies one way, from every start, and does not turn back`, () => {
    const parked = () => ({x: SKIFF.postX + postKm * PIXELS_PER_KM, y: SKIFF.postY, vx: 0, vy: 0});
    const cases: {name: string; start: () => [Skiff, Ship]}[] = [];
    // From 18 km, from the distance it keeps, from inside its fire range but outside the Shade's 4.5 km aggro range, and from its patrol: every side, every way it can face.
    for (const from of angles(16)) for (const heading of angles(4)) {
      for (const km of [18, 13.2, 9]) {
        cases.push({name: `${km} km off at ${from.toFixed(2)}, facing ${heading.toFixed(2)}`, start: () => {
          const ship = parked();
          return [{x: ship.x + Math.cos(from) * km * PIXELS_PER_KM, y: ship.y + Math.sin(from) * km * PIXELS_PER_KM, heading, patrolAngle: 0}, ship];
        }});
      }
      cases.push({name: `on its patrol at ${from.toFixed(2)}, facing ${heading.toFixed(2)}`, start: () => [{x: SKIFF.postX + Math.cos(from) * SKIFF.patrolRadiusKm * PIXELS_PER_KM, y: SKIFF.postY + Math.sin(from) * SKIFF.patrolRadiusKm * PIXELS_PER_KM, heading, patrolAngle: from}, parked()]});
    }
    expect(cases).toHaveLength(256);

    // The same measure finds the swing in the first fix, so a pass below is not a blind one.
    expect(median(starts(postKm, 0).filter((_, i) => i % 4 === 0).map((start) => circle(start(), firstFix).turnedBack)), 'turned back with the first fix').toBe(swung);

    // At the pace, 35.2 px/s, 240 s is 2.04 rounds at 13.2 km from the ship.
    const expectedRounds = (PACE * TOP * (FLIGHT_SEC - ARRIVE_SEC)) / (2 * Math.PI * 13.2 * PIXELS_PER_KM);
    const wrong: string[] = [];
    for (const {name, start} of cases) {
      const f = circle(start(), skiffKeepMoving);
      if (f.turnedBack !== 0 || Math.abs(f.rounds - expectedRounds) > 0.05 || f.longestStillSec > 0 || f.reversals > 3 || (!/ 9 km|^9 km|patrol/.test(name) && f.nearestKm <= SKIFF.fireRangeKm)) {
        wrong.push(`${name}: turned back ${f.turnedBack}, ${f.rounds.toFixed(2)} rounds, still ${f.longestStillSec.toFixed(1)} s, ${f.reversals} reversals, nearest ${f.nearestKm.toFixed(2)} km`);
      }
    }
    expect(wrong).toEqual([]);
  });
}

test('home: when the Shade it circles flies off, the Skiff goes home, and with one parked 11.75 km from the post or farther it gets there and stays', () => {
  const home = (skiff: Skiff) => kmApart(skiff, {x: SKIFF.postX, y: SKIFF.postY}) <= ZONE_PX / PIXELS_PER_KM + 0.1;
  const late: string[] = [];
  let cases = 0;
  // Circling for a minute; then the ship is far away. The farthest side of the ring is 24.7 km from the post: 20 s at the 0.7 share it flies home at.
  for (const postKm of [2, 6, 10.5, ...SWUNG.map(([km]) => km), 11.74]) for (const [i, start] of starts(postKm, 0).filter((_, n) => n % 4 === 0).entries()) {
    cases++;
    const [skiff, ship] = start();
    meet(skiff, ship, 60, SHADE_KM, skiffKeepMoving);
    ship.x += 200 * PIXELS_PER_KM;
    let sec = 0;
    meet(skiff, ship, 40, SHADE_KM, skiffKeepMoving, (_ship, k, t) => {
      if (!sec && home(k)) sec = t + DT;
    });
    if (!sec || sec > 21) late.push(`ship ${postKm} km from the post, start ${i}: home after ${sec.toFixed(1)} s`);
  }
  // Parked at 11.75 km or farther, it gets home past the ship, from every start.
  for (const postKm of [11.75, 11.8, 11.9, 11.99, 12, 12.5, 13, 13.5, 14, 16, 20, 24, 25.1, 28, 32]) for (const [i, start] of starts(postKm, 0).filter((_, n) => n % 4 === 0).entries()) {
    cases++;
    const [skiff, ship] = start();
    let sec = 0;
    meet(skiff, ship, 100, SHADE_KM, skiffKeepMoving, (_ship, k, t) => {
      if (!sec && home(k)) sec = t + DT;
    });
    if (!sec) late.push(`ship ${postKm} km from the post, start ${i}: not home in 100 s`);
  }
  // And there it stays: from every place on its patrol, facing every way, it is in its patrol zone from 60 s to 300 s. Before, the ship may push it out once.
  for (const postKm of [11.75, 11.8, 11.9, 11.99, 12, 12.5, 13, 13.5, 14]) for (const from of angles(16)) for (const heading of angles(4)) {
    cases++;
    const skiff = {x: SKIFF.postX + Math.cos(from) * SKIFF.patrolRadiusKm * PIXELS_PER_KM, y: SKIFF.postY + Math.sin(from) * SKIFF.patrolRadiusKm * PIXELS_PER_KM, heading, patrolAngle: from};
    let farthest = 0;
    meet(skiff, {x: SKIFF.postX + postKm * PIXELS_PER_KM, y: SKIFF.postY, vx: 0, vy: 0}, 300, SHADE_KM, skiffKeepMoving, (_ship, k, t) => {
      if (t >= ARRIVE_SEC) farthest = Math.max(farthest, kmApart(k, {x: SKIFF.postX, y: SKIFF.postY}));
    });
    if (farthest > ZONE_PX / PIXELS_PER_KM + 0.1) late.push(`ship ${postKm} km from the post, on patrol at ${from.toFixed(2)}, facing ${heading.toFixed(2)}: ${farthest.toFixed(2)} km from home`);
  }
  expect(cases).toBe(64 * (12 + 15 + 9));
  expect(late).toEqual([]);
});

// A ship that flies in circles about 12 km from the post, where the Skiff goes from circling it to going home and back.
// This is why it remembers its side: taken from its heading each frame, it turned back 997 times in these flights, not
// 158. It chooses anew when it gets home while it can stay there, so it may turn back then.
test('drifting: near a ship that circles about 12 km from the post, the Skiff turns back only after it got home, and less than before', () => {
  const wrong: string[] = [];
  const total = {flights: 0, before: 0, firstFix: 0, now: 0};
  for (const signatureKm of [SHADE_KM, PLAIN_KM]) for (const speed of [5.01, 10, 20, 40]) for (const radiusKm of [0.3, 1]) for (const centreKm of [11.7, 12, 12.3]) for (const phase of angles(8)) for (const patrolling of [false, true]) {
    total.flights++;
    const flight = (rule: Rule) => {
      const at = (sec: number) => phase + ((speed / (radiusKm * PIXELS_PER_KM)) * sec);
      const ship = {x: SKIFF.postX + (centreKm + Math.cos(phase) * radiusKm) * PIXELS_PER_KM, y: SKIFF.postY + Math.sin(phase) * radiusKm * PIXELS_PER_KM, vx: 0, vy: 0};
      const skiff = patrolling
        ? {x: SKIFF.postX - 60, y: SKIFF.postY, heading: 1.5, patrolAngle: 0}
        : {x: ship.x + Math.cos(phase) * 18 * PIXELS_PER_KM, y: ship.y + Math.sin(phase) * 18 * PIXELS_PER_KM, heading: phase, patrolAngle: 0};
      // Its stays in the patrol zone in which the ship was at some moment far enough from the post for it to stay home.
      let [stays, counted] = [0, false];
      const flown = circle([skiff, ship], rule, 210, signatureKm, (s, sec) => {
        s.vx = -Math.sin(at(sec)) * speed;
        s.vy = Math.cos(at(sec)) * speed;
        if (Math.hypot(skiff.x - SKIFF.postX, skiff.y - SKIFF.postY) > ZONE_PX) counted = false;
        else if (!counted && kmApart(s, {x: SKIFF.postX, y: SKIFF.postY}) >= HOME_KM) [stays, counted] = [stays + 1, true];
      });
      return {...flown, stays};
    };
    const now = flight(skiffKeepMoving);
    total.now += now.turnedBack;
    total.firstFix += flight(firstFix).turnedBack;
    total.before += flight(before).turnedBack;
    if (now.turnedBack > now.stays || now.longestStillSec >= 10) wrong.push(`signature ${signatureKm} km, ${speed} px/s on ${radiusKm} km round ${centreKm} km, phase ${phase.toFixed(2)}, ${patrolling ? 'on patrol' : 'from 18 km'}: turned back ${now.turnedBack}, home ${now.stays} times, still ${now.longestStillSec.toFixed(1)} s`);
  }
  console.log('drifting ship, 210 s flights, times turned back', JSON.stringify(total));
  expect(total.flights).toBe(768);
  expect(wrong).toEqual([]);
  expect(total.now).toBeLessThan(total.before);
  // The first fix swings in the same flights: more than once each, on average.
  expect(total.firstFix / total.flights).toBeGreaterThan(1.5);
});

test('edge: near a ship too near the post for it to stay home the course never jumps, from 12 to 15 km off, on any side', () => {
  /** The largest change of heading, in degrees, for a step of 0.01 km toward or away from the ship. */
  const largest = (rule: Rule) => {
    let most = 0;
    for (const postKm of [0.5, 2, 6, 10.5, ...SWUNG.map(([km]) => km), 11.74]) for (const from of angles(120)) for (const heading of angles(8)) {
      const ship = {x: SKIFF.postX + postKm * PIXELS_PER_KM, y: SKIFF.postY, vx: 0, vy: 0};
      let last: number | null = null;
      for (let step = 1200; step <= 1500; step++) {
        // A fresh Skiff each time, facing the same way (off the exact line to the ship, where the side is a coin toss).
        const skiff = {x: ship.x + Math.cos(from) * (step / 100) * PIXELS_PER_KM, y: ship.y + Math.sin(from) * (step / 100) * PIXELS_PER_KM, heading: heading + 0.001, patrolAngle: 0};
        const flown = rule(skiff, ship, skiffCourse(skiff, ship, TOP)).heading;
        if (last !== null) most = Math.max(most, Math.abs(Math.atan2(Math.sin(flown - last), Math.cos(flown - last))));
        last = flown;
      }
    }
    return (most * 180) / Math.PI;
  };
  expect(largest(firstFix), 'the first fix turned the course about').toBeGreaterThan(170);
  expect(largest(skiffKeepMoving)).toBeLessThan(15);
});

test('side: it keeps the side it chose while the ship is in the way, and chooses anew at home, after a gap, or with the ship gone', () => {
  const shipAt = (postKm: number): Ship => ({x: SKIFF.postX + postKm * PIXELS_PER_KM, y: SKIFF.postY, vx: 0, vy: 0});
  /** Which way round the ship the Skiff is told to fly: 1 or -1. */
  const way = (skiff: Skiff, postKm: number) => {
    const ship = shipAt(postKm);
    const {heading} = skiffKeepMoving(skiff, ship, skiffCourse(skiff, ship, TOP));
    return Math.sign(Math.sin(heading - Math.atan2(skiff.y - ship.y, skiff.x - ship.x)));
  };
  let cases = 0;
  for (const side of [1, -1]) for (const postKm of [2, 6, 10.5, 11.3, 11.74]) for (const beyond of [true, false]) {
    /** A Skiff 13.2 km from the ship, beyond it from the post or on the post's side, that has chosen `side`, and is then turned about. */
    const chosen = () => {
      const skiff: Skiff = {x: SKIFF.postX + (postKm + (beyond ? 13.2 : -13.2)) * PIXELS_PER_KM, y: SKIFF.postY, heading: ((beyond ? side : -side) * Math.PI) / 2, patrolAngle: 0};
      expect(way(skiff, postKm), 'the side it faces first').toBe(side);
      skiff.heading = -skiff.heading;
      return skiff;
    };
    const kept = chosen();
    expect(way(kept, postKm), 'kept').toBe(side);
    kept.x += 9;
    expect(way(kept, postKm), 'kept within 10 px').toBe(side);
    kept.x += 11;
    expect(way(kept, postKm), 'anew after a fight or a respawn moved it').toBe(-side);

    const alone = chosen();
    const slow = {heading: 0, speedShare: 0.1};
    expect(skiffKeepMoving(alone, null, slow)).toBe(slow);
    expect(way(alone, postKm), 'anew after the ship was gone').toBe(-side);

    const left = chosen();
    way(left, 14.01);
    expect(way(left, postKm), 'anew after the ship was 14 km from the post').toBe(-side);

    // With the ship just far enough from the post it goes on, unless it is home: then it stays.
    const passing = chosen();
    const isHome = Math.abs(passing.x - SKIFF.postX) <= ZONE_PX;
    expect(isHome).toBe(!beyond && postKm > 11.2);
    way(passing, 11.76);
    expect(way(passing, postKm), isHome ? 'anew after it was home' : 'kept past 11.75 km').toBe(isHome ? -side : side);
    cases++;
  }
  expect(cases).toBe(20);
});

test('property: skiffKeepMoving gives the course back, the patrol pace on the side it faces, or, with the post in the ship\'s way, its way round on that side', () => {
  const between = (min: number, max: number) => fc.double({min, max, noNaN: true});
  // Half of the positions are drawn from near the post, and half of the speeds from below the pace, so that both sides of each limit come up.
  const offset = fc.oneof(fc.record({x: between(-150, 150), y: between(-150, 150)}), fc.record({x: between(-2000, 2000), y: between(-2000, 2000)}));
  const velocity = {vx: between(-TOP, TOP), vy: between(-TOP, TOP)};
  const anywhere = fc.record({at: offset, other: fc.option(fc.record({at: offset, ...velocity}))});
  // And as many with the Skiff 11.5 to 14.5 km from the ship, where it circles: half with the ship up to 13 km from the post, half with it where the first fix swung.
  const turn = between(-10, 10);
  // Drawn in whole metres and thousandths of a turn: fc.double puts most of its draws at the ends of its range.
  const polar = (min: number, max: number) => fc.tuple(fc.integer({min: min * 1000, max: max * 1000}), fc.integer({min: 0, max: 999})).map(([m, a]) => ({x: Math.cos((a * Math.PI) / 500) * (m / 1000) * PIXELS_PER_KM, y: Math.sin((a * Math.PI) / 500) * (m / 1000) * PIXELS_PER_KM}));
  const circlingPlace = fc.record({ship: fc.oneof(polar(0, 13), polar(10.8, HOME_KM)), away: polar(11.5, 14.5), ...velocity}).map(({ship, away, vx, vy}) => ({at: {x: ship.x + away.x, y: ship.y + away.y}, other: {at: {x: -away.x, y: -away.y}, vx, vy}}));
  const share = fc.oneof(between(0, PACE), between(0, 1));
  const seen = {pace: 0, circling: 0, circlingAtHome: 0, fading: 0, fromSwing: 0};
  fc.assert(
    fc.property(fc.oneof(anywhere, circlingPlace), turn, turn, turn, share, ({at, other}, heading, patrolAngle, courseHeading, speedShare) => {
      const place = {x: SKIFF.postX + at.x, y: SKIFF.postY + at.y, heading, patrolAngle};
      const ship = other && {x: place.x + other.at.x, y: place.y + other.at.y, vx: other.vx, vy: other.vy};
      // Any course at all, and the one the Skiff would have there.
      for (const course of [{heading: courseHeading, speedShare}, skiffCourse(place, ship, TOP)]) {
        const skiff = {...place};
        const flown = skiffKeepMoving(skiff, ship, course);
        const atHome = Math.hypot(skiff.x - SKIFF.postX, skiff.y - SKIFF.postY) <= ZONE_PX;
        const km = ship ? kmApart(skiff, ship) : Infinity;
        const circling = Boolean(ship) && km < SKIFF.fireRangeKm + 2 && kmApart(ship!, {x: SKIFF.postX, y: SKIFF.postY}) < HOME_KM;
        if (!ship || (!circling && (course.speedShare >= PACE || atHome))) {
          expect(flown).toBe(course);
          continue;
        }
        expect(Number.isFinite(flown.heading)).toBe(true);
        const away = Math.atan2(skiff.y - ship.y, skiff.x - ship.x);
        // It goes round on the side it already faces.
        const side = Math.sin(heading - away) >= 0 ? 1 : -1;
        const [out, round] = [flown.speedShare * Math.cos(flown.heading - away), flown.speedShare * Math.sin(flown.heading - away)];
        const [courseOut, courseRound] = [course.speedShare * Math.cos(course.heading - away), course.speedShare * Math.sin(course.heading - away)];
        if (!circling) {
          seen.pace++;
          expect(flown.speedShare).toBe(PACE);
          expect(out).toBeCloseTo(courseOut, 9);
          expect(side * Math.sin(flown.heading - away)).toBeGreaterThan(-1e-6);
          continue;
        }
        expect(flown.speedShare).toBeGreaterThanOrEqual(PACE);
        if (kmApart(ship, {x: SKIFF.postX, y: SKIFF.postY}) > 10.8) seen.fromSwing++;
        // Toward or away from the ship as the course has it, or, within the patrol zone, as the way back to the post would; and round it, on that side, at the pace or faster.
        const paceRound = (toward: number) => Math.sqrt(Math.max(0, PACE ** 2 - toward ** 2));
        const push = Math.min(1, (SKIFF.fireRangeKm + 2 - km) / 2);
        const homeward = Math.atan2(SKIFF.postY - skiff.y, SKIFF.postX - skiff.x) - away;
        const wantOut = atHome ? 0.7 * (1 - push) * Math.cos(homeward) + push : courseOut;
        const wantRound = side * Math.max(Math.abs(atHome ? 0.7 * (1 - push) * Math.sin(homeward) : courseRound), paceRound(wantOut));
        if (km < SKIFF.fireRangeKm + 1.6 - 1e-6) {
          seen.circling++;
          if (atHome) seen.circlingAtHome++;
          expect(out).toBeCloseTo(wantOut, 9);
          expect(round).toBeCloseTo(wantRound, 9);
          continue;
        }
        // From 14 to 13.6 km it fades in, over what the course would be without it: the course, or the pace on that side.
        seen.fading++;
        const part = Math.min(1, (SKIFF.fireRangeKm + 2 - km) / 0.4);
        const plainRound = !atHome && course.speedShare < PACE ? side * paceRound(courseOut) : courseRound;
        const [mixOut, mixRound] = [courseOut + (wantOut - courseOut) * part, plainRound + (wantRound - plainRound) * part];
        const scale = Math.max(1, PACE / Math.hypot(mixOut, mixRound));
        expect(out).toBeCloseTo(mixOut * scale, 6);
        expect(round).toBeCloseTo(mixRound * scale, 6);
      }
    }),
    {numRuns: 2000},
  );
  console.log('property cases', JSON.stringify(seen));
  expect(seen.pace).toBeGreaterThan(200);
  expect(seen.circling).toBeGreaterThan(200);
  expect(seen.circlingAtHome).toBeGreaterThan(100);
  expect(seen.fading).toBeGreaterThan(100);
  // Where the first fix swung: the ship 10.8 to 11.75 km from the post.
  expect(seen.fromSwing).toBeGreaterThan(200);
});

test('course: it is left alone with no ship to keep off, at the patrol pace or faster, and within the patrol', () => {
  const ship = {x: SKIFF.postX + 13.2 * PIXELS_PER_KM, y: SKIFF.postY};
  const far = {x: SKIFF.postX - 10 * PIXELS_PER_KM, y: SKIFF.postY, heading: 1};
  const slow = {heading: 0.3, speedShare: 0.1};
  expect(skiffKeepMoving(far, null, slow)).toBe(slow);
  const atPace = {heading: 0.3, speedShare: 0.4};
  expect(skiffKeepMoving(far, ship, atPace)).toBe(atPace);
  expect(skiffKeepMoving({x: SKIFF.postX + 60, y: SKIFF.postY, heading: 1}, ship, slow)).toBe(slow);
  expect(skiffKeepMoving(far, ship, slow).speedShare).toBe(0.4);
});

test('wiring: App.tsx flies the course skiffKeepMoving gives, for the same ship', () => {
  const app = readFileSync('App.tsx', 'utf8').replace(/\s+/g, ' ');
  expect(app).toContain('const flown = skiffKeepMoving(raider, keepsOff ? p : null, course); const cruise = raiderMaxSpeed * flown.speedShare; if (cruise > 0.01) steerHeading(raider, flown.heading, dt, SKIFF.turnRadS);');
});

test('played: with a Shade parked at the Vael gate the Skiff keeps flying, beyond 12 km, and does not fire', async ({page}) => {
  const problems = await launch(page, {...RICH, milestoneIndustrialistClaimed: true, hasGatePermit: true, isDocked: true, currentSystem: 'Vael', activeHull: 'shade', activeHullId: 'shade', ownedHulls: ['ferrier', 'shade']});
  await flyTo(page, 'Gate (Harrow)');
  // The Skiff takes a few seconds to back off to about 13.2 km, then it is watched for 20 s.
  const sample = await page.evaluate(async (km) => {
    const probe = (window as any).__DEEP_BELT_PROBE__;
    const seen: {t: number; x: number; y: number; km: number}[] = [];
    const begin = performance.now();
    await new Promise<void>((done) => {
      const step = (now: number) => {
        const [p, s] = [probe.player(), probe.skiff()];
        const t = (now - begin) / 1000;
        if (t > 10 && s.isAlive) seen.push({t, x: s.x, y: s.y, km: Math.hypot(s.x - p.x, s.y - p.y) / km});
        if (t >= 30) done();
        else requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
    let flownPx = 0;
    for (let i = 1; i < seen.length; i++) flownPx += Math.hypot(seen[i].x - seen[i - 1].x, seen[i].y - seen[i - 1].y);
    return {frames: seen.length, sec: seen[seen.length - 1].t - seen[0].t, flownPx, nearestKm: Math.min(...seen.map((s) => s.km)), farthestKm: Math.max(...seen.map((s) => s.km)), shots: probe.skiff().shots};
  }, PIXELS_PER_KM);
  console.log('Skiff near a parked Shade', sample);
  expect(sample.frames).toBeGreaterThan(60);
  // About 35 px/s at the patrol pace; it hung at under 6 before.
  expect(sample.flownPx / sample.sec).toBeGreaterThan(15);
  expect(sample.nearestKm).toBeGreaterThan(SKIFF.fireRangeKm);
  expect(sample.shots).toBe(0);
  expectClean(problems);
});

test('played: with a Shade parked about 11.3 km from its post the Skiff flies round it one way', async ({page}) => {
  test.setTimeout(240_000);
  const problems = await launch(page, {...RICH, milestoneIndustrialistClaimed: true, hasGatePermit: true, isDocked: true, currentSystem: 'Vael', activeHull: 'shade', activeHullId: 'shade', ownedHulls: ['ferrier', 'shade']});
  await flyTo(page, 'Gate (Harrow)');
  // The gate is about 10.5 km from the post, where it circled already. Turn the ship away from the post and
  // tap the thrust until it is 11.2 km from it, and let it coast to a stop: where the first fix swung.
  const player = () => page.evaluate(() => (window as any).__DEEP_BELT_PROBE__.player() as {x: number; y: number; heading: number; speed: number});
  const fromPost = (p: {x: number; y: number}) => kmApart(p, {x: SKIFF.postX, y: SKIFF.postY});
  const hold = async (key: string, ms: number) => {
    await page.keyboard.down(key);
    await page.waitForTimeout(ms);
    await page.keyboard.up(key);
  };
  for (let tries = 0; tries < 80; tries++) {
    const p = await player();
    if (p.speed > 1) {
      await page.waitForTimeout(100);
      continue;
    }
    if (fromPost(p) >= 11.2) break;
    const off = Math.atan2(p.y - SKIFF.postY, p.x - SKIFF.postX) - p.heading;
    const turn = Math.atan2(Math.sin(off), Math.cos(off));
    if (Math.abs(turn) > 0.2) await hold(turn > 0 ? 'd' : 'a', Math.max(30, Math.min(200, Math.abs(turn) * 150)));
    else await hold('w', 80);
  }
  const parked = await player();
  expect(fromPost(parked), 'parked where the first fix swung').toBeGreaterThan(11.1);
  expect(fromPost(parked), 'parked where the first fix swung').toBeLessThan(11.7);
  // 20 s for the Skiff to back off, then 80 s of its flight. The first fix turned back every 16 s or so.
  const seen = await page.evaluate(async () => {
    const probe = (window as any).__DEEP_BELT_PROBE__;
    const frames: {t: number; skiff: {x: number; y: number}; ship: {x: number; y: number}}[] = [];
    const begin = performance.now();
    await new Promise<void>((done) => {
      const step = (now: number) => {
        const [p, s] = [probe.player(), probe.skiff()];
        const t = (now - begin) / 1000;
        if (t > 20 && s.isAlive) frames.push({t, skiff: {x: s.x, y: s.y}, ship: {x: p.x, y: p.y}});
        if (t >= 100) done();
        else requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
    return {frames, shots: probe.skiff().shots as number};
  });
  const laps = lap();
  for (const {ship, skiff} of seen.frames) laps.see(ship, skiff);
  const [first, last] = [seen.frames[0], seen.frames[seen.frames.length - 1]];
  const {turnedBack, rounds} = laps.result();
  const nearestKm = Math.min(...seen.frames.map((f) => kmApart(f.ship, f.skiff)));
  console.log('Skiff round a Shade parked past the gate', {shipFromPostKm: fromPost(parked), frames: seen.frames.length, sec: last.t - first.t, turnedBack, rounds, nearestKm, shots: seen.shots});
  expect(seen.frames.length).toBeGreaterThan(240);
  expect(turnedBack).toBe(0);
  // At its pace it flies about 0.68 of a round in 80 s.
  expect(rounds).toBeGreaterThan(0.5);
  expect(nearestKm).toBeGreaterThan(SKIFF.fireRangeKm);
  expect(seen.shots).toBe(0);
  expectClean(problems);
});
