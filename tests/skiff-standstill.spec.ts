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
type Skiff = {x: number; y: number; heading: number; patrolAngle: number};
type Ship = {x: number; y: number; vx: number; vy: number};
type Rule = typeof skiffKeepMoving;
/** Before the fix it flew skiffCourse as it came. */
const before: Rule = (_skiff, _ship, course) => course;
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

test('moving Shade: of 4,800 flights at most one still hangs, and at most two cross 12 km more than 3 times', () => {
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
  expect(total.over3).toBeLessThanOrEqual(2);
  expect(total.mostCrossings).toBeLessThanOrEqual(4);
});

// By the formulas, with a Shade parked about 10.85 km from the post or farther the course is at the patrol pace
// or faster in part of the way round, and points back to the post's side there. skiffKeepMoving leaves it alone,
// so the Skiff turns back, on one side and then the other: a known limit, measured here at 10.85 to 11.5 km and
// gone at 11.8 km. It checks only that the Skiff keeps moving and stays beyond 12 km; the turns are printed and
// not judged.
test('swing: with a Shade parked 10.5 to 13 km from the post the Skiff keeps moving, beyond 12 km', () => {
  /** It has turned back when it has come this far back round the ship, in radians: 15 degrees, about 170 px of its way. */
  const BACK = Math.PI / 12;
  /** The first minute, in which it arrives, is not counted. */
  const [ARRIVE_SEC, FLIGHT_SEC] = [60, 300];
  const spread = (values: number[], digits: number) => {
    const sorted = [...values].sort((a, b) => a - b);
    return [sorted[0], sorted[Math.floor(sorted.length / 2)], sorted[sorted.length - 1]].map((v) => v.toFixed(digits)).join(' / ');
  };
  for (const postKm of [10.5, 10.85, 10.95, 11, 11.1, 11.18, 11.3, 11.5, 11.8, 12, 12.5, 13]) for (const [name, rule] of [['before', before], ['now', skiffKeepMoving]] as const) {
    // A parked ship has no course, so 64 of the 256 starts differ.
    const flights = starts(postKm, 0).filter((_, i) => i % 4 === 0).map((start) => {
      let [last, round, farthest, way, turnedBack, nearestPostKm] = [0, 0, 0, 0, 0, Infinity];
      const flown = meet(...start(), FLIGHT_SEC, SHADE_KM, rule, (ship, skiff, sec) => {
        const angle = Math.atan2(skiff.y - ship.y, skiff.x - ship.x);
        if (sec >= ARRIVE_SEC) {
          round += Math.atan2(Math.sin(angle - last), Math.cos(angle - last));
          nearestPostKm = Math.min(nearestPostKm, kmApart(skiff, {x: SKIFF.postX, y: SKIFF.postY}));
          if (way === 0) {
            if (Math.abs(round) >= BACK) [way, farthest] = [Math.sign(round), round];
          } else if (way * (round - farthest) > 0) farthest = round;
          else if (way * (farthest - round) >= BACK) [turnedBack, way, farthest] = [turnedBack + 1, -way, round];
        }
        last = angle;
      });
      return {...flown, turnedBack, rounds: Math.abs(round) / (2 * Math.PI), nearestPostKm};
    });
    console.log(`Shade ${postKm} km from the post, ${name}, ${flights.length} starts, min / median / max: turned back ${spread(flights.map((f) => f.turnedBack), 0)} times in ${FLIGHT_SEC - ARRIVE_SEC} s (${flights.filter((f) => f.turnedBack > 1).length} starts more than once), net rounds of the ship ${spread(flights.map((f) => f.rounds), 2)}, reversals in ${FLIGHT_SEC} s ${spread(flights.map((f) => f.reversals), 0)}, nearest the post ${spread(flights.map((f) => f.nearestPostKm), 2)} km, longest still ${spread(flights.map((f) => f.longestStillSec), 1)} s`);
    if (rule === before) continue;
    expect(flights).toHaveLength(64);
    expect(Math.max(...flights.map((f) => f.longestStillSec)), `longest still, Shade ${postKm} km from the post`).toBeLessThan(HANG_SEC);
    expect(Math.min(...flights.map((f) => f.nearestKm)), `nearest, Shade ${postKm} km from the post`).toBeGreaterThan(SKIFF.fireRangeKm);
  }
});

test('property: skiffKeepMoving gives the course back or the patrol pace, and never changes the way toward or away from the ship', () => {
  const PACE = 0.4;
  const patrolPx = SKIFF.patrolRadiusKm * PIXELS_PER_KM + 40;
  const between = (min: number, max: number) => fc.double({min, max, noNaN: true});
  // Half of the positions are drawn from near the post, and half of the speeds from below the pace, so that both sides of each limit come up.
  const offset = fc.oneof(fc.record({x: between(-150, 150), y: between(-150, 150)}), fc.record({x: between(-2000, 2000), y: between(-2000, 2000)}));
  const turn = between(-10, 10);
  const share = fc.oneof(between(0, PACE), between(0, 1));
  let acted = 0;
  fc.assert(
    fc.property(offset, turn, turn, fc.option(fc.record({at: offset, vx: between(-TOP, TOP), vy: between(-TOP, TOP)})), turn, share, (at, heading, patrolAngle, other, courseHeading, speedShare) => {
      const skiff = {x: SKIFF.postX + at.x, y: SKIFF.postY + at.y, heading, patrolAngle};
      const ship = other && {x: skiff.x + other.at.x, y: skiff.y + other.at.y, vx: other.vx, vy: other.vy};
      // Any course at all, and the one the Skiff would have there.
      for (const course of [{heading: courseHeading, speedShare}, skiffCourse(skiff, ship, TOP)]) {
        const flown = skiffKeepMoving(skiff, ship, course);
        if (!ship || course.speedShare >= PACE || Math.hypot(skiff.x - SKIFF.postX, skiff.y - SKIFF.postY) <= patrolPx) {
          expect(flown).toBe(course);
          continue;
        }
        acted++;
        expect(flown.speedShare).toBe(PACE);
        expect(Number.isFinite(flown.heading)).toBe(true);
        const away = Math.atan2(skiff.y - ship.y, skiff.x - ship.x);
        expect(flown.speedShare * Math.cos(flown.heading - away)).toBeCloseTo(course.speedShare * Math.cos(course.heading - away), 9);
        // It goes round on the side it already faces.
        const side = Math.sin(heading - away) >= 0 ? 1 : -1;
        expect(side * Math.sin(flown.heading - away)).toBeGreaterThan(-1e-6);
      }
    }),
    {numRuns: 2000},
  );
  expect(acted).toBeGreaterThan(200);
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
