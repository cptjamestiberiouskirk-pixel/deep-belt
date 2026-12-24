import {readFileSync} from 'node:fs';
import {expect, test} from '@playwright/test';
import {PIXELS_PER_KM, SPACE_DRAG} from '../content/flight';
import {SKIFF, skiffAggroKm, skiffCourse, skiffKeepsOff, standoffTurn, steerHeading} from '../content/hostiles';

// A ship that warps to the Vael gate and stays there meets the Skiff every time. tests/skiff.spec.ts
// ("band") and tests/hostile-flight.spec.ts (the Skiff) wait up to 60 s for its first shot, and now
// and then it never came: the Skiff began the fight facing away, passed 12 km as it turned about, and
// then hung still 13.18 km off (content/hostiles.ts skiffKeepsOff). Here the same arrivals are
// stepped with fixed 1/60 s frames, so each gives the same result every time.

const DT = 1 / 60;
/** A plain Ferrier's top speed at Navigation 0, px/s (content/flight.ts), which is the Skiff's own. */
const TOP = 88;
/** Every hull's signature but the Shade's, and the Shade's (constants.ts getShipSignatureKm). */
const [PLAIN_KM, SHADE_KM] = [8, 3];
type Skiff = {x: number; y: number; heading: number; patrolAngle: number};
type Ship = {x: number; y: number; vx: number; vy: number};
type KeepsOff = typeof skiffKeepsOff;
const kmApart = (a: {x: number; y: number}, b: {x: number; y: number}) => Math.hypot(a.x - b.x, a.y - b.y) / PIXELS_PER_KM;
/** Before the fix it kept off every undocked ship. */
const always: KeepsOff = () => true;
/** The first try at the fix: it kept off no ship that it would fight, on the move or not. */
const parkedOrNot: KeepsOff = (ship) => skiffKeepsOff({...ship, speedPx: 0});

/** Turns the Skiff at `rate` rad/s from the start, as it was turning when the ship came out. */
function turning(skiff: Skiff, rate: number) {
  skiff.heading -= 2 * rate * DT;
  steerHeading(skiff, skiff.heading + rate / 3, DT, 1000); // A cap this high takes the rate up in one step.
  steerHeading(skiff, skiff.heading, DT, 1e-9); // And one this low keeps it: the target is now where it points.
}

/** The Skiff and an idle ship for `sec` seconds, as App.tsx flies them: in the fight within its aggro range and leash, on its course to the post outside them. `fly` moves the ship; without it, it coasts to a stop. */
function meet(skiff: Skiff, ship: Ship, sec: number, keepsOff: KeepsOff, signatureKm = PLAIN_KM, fly?: (ship: Ship, sec: number) => void) {
  let shots = 0;
  let crossings = 0;
  let was: boolean | null = null;
  let timer = 0;
  let nearestKm = Infinity;
  for (let i = 0; i < Math.round(sec / DT); i++) {
    // With no pilot, the ship coasts to a stop under space drag.
    if (fly) fly(ship, i * DT);
    else {
      ship.vx *= 0.96;
      ship.vy *= 0.96;
    }
    ship.x += ship.vx * DT;
    ship.y += ship.vy * DT;
    const km = kmApart(skiff, ship);
    const fromPostKm = kmApart(ship, {x: SKIFF.postX, y: SKIFF.postY});
    const inside = km <= SKIFF.fireRangeKm;
    if (was !== null && inside !== was) crossings++;
    was = inside;
    let share = 1;
    if (fromPostKm <= SKIFF.leashKm && km <= skiffAggroKm(signatureKm)) {
      timer += DT;
      if (timer >= SKIFF.fireCycleSec) {
        timer = 0;
        shots++;
      }
      steerHeading(skiff, Math.atan2(skiff.y - ship.y, skiff.x - ship.x) + Math.PI / 2 + standoffTurn(km, SKIFF.standoffKm, SKIFF.standoffBandKm), DT, SKIFF.turnRadS);
    } else {
      timer = 0;
      skiff.patrolAngle += 0.25 * DT;
      const off = keepsOff({fromPostKm, signatureKm, warping: false, speedPx: Math.hypot(ship.vx, ship.vy)});
      const course = skiffCourse(skiff, off ? ship : null, TOP);
      share = course.speedShare;
      if (TOP * share > 0.01) steerHeading(skiff, course.heading, DT, SKIFF.turnRadS);
    }
    skiff.x += Math.cos(skiff.heading) * TOP * share * DT;
    skiff.y += Math.sin(skiff.heading) * TOP * share * DT;
    nearestKm = Math.min(nearestKm, kmApart(skiff, ship));
  }
  return {shots, crossings, nearestKm, endKm: kmApart(skiff, ship)};
}

/**
 * 120 recorded arrivals on main at d93a5b4 (GitHub run 51611875261): the Skiff's x, y, heading and
 * turn rate on the frame the ship came out of its warp, and whether it fired within 20 s (1) or not
 * (0). The ship came out at the same place each time, still moving at 40 px/s.
 */
const ARRIVALS: [number, number, number, number, 0 | 1][] = [
  [-2627.21, 1240.77, 9.725, 3.49, 0], [-2589.46, 1256.52, 3.688, 3.49, 1], [-2658.71, 1236.92, 6.82, 3.49, 1], [-2592.61, 1250.37, 3.314, 3.49, 1],
  [-2589.35, 1260.56, 11.582, 3.51, 1], [-2646.73, 1237.79, 8.511, 3.49, 1], [-2682.61, 1282.46, 6.33, 3.49, 1], [-2616.04, 1320.25, 12.806, 3.49, 1],
  [-2596.79, 1329.54, 8.394, 1.71, 1], [-2625.97, 1222.19, 5.955, 1.9, 1], [-2614.59, 1327.3, 10.713, 3.49, 1], [-2590.59, 1240.22, 2.149, 3.49, 1],
  [-2674.1, 1317.86, 9.849, 1.79, 1], [-2603.87, 1324.3, 7.388, 3.49, 1], [-2608.26, 1327.76, 4.646, 3.49, 1], [-2591.93, 1319.87, 7.435, 3.49, 1],
  [-2597.1, 1329.93, 3.699, 3.51, 1], [-2627.34, 1321, 12.347, 3.49, 1], [-2618.58, 1333.31, 7.925, 3.51, 1], [-2583.25, 1246.64, 12.438, 3.49, 1],
  [-2594.53, 1315.77, 6.541, 3.49, 1], [-2591.03, 1253.72, 4.593, 3.49, 1], [-2631.34, 1322.1, 12.041, 3.49, 1], [-2583.52, 1295.86, 5.894, 3.49, 1],
  [-2688.85, 1277.11, 10.923, 2.97, 1], [-2584.96, 1253.12, 12.177, 3.49, 1], [-2627.99, 1227.56, 11.158, 3.49, 1], [-2634.16, 1227.71, 11.238, 3.51, 1],
  [-2643.24, 1226.36, 11.124, 3.51, 1], [-2644.1, 1329.08, 11.131, 3.49, 1], [-2650.17, 1236.83, 10.496, 3.47, 1], [-2592.81, 1235.74, 1.882, 3.51, 1],
  [-2598.25, 1242.21, 11.655, 3.49, 1], [-2662.25, 1248.38, 9.91, 3.49, 0], [-2610.6, 1236.97, 10.684, 3.51, 1], [-2626.56, 1233.2, 10.386, 3.51, 1],
  [-2588.14, 1268.91, 9.857, 3.51, 1], [-2633.98, 1228.49, 10.933, 3.49, 1], [-2654.03, 1324.47, 8.167, 3.51, 1], [-2605.21, 1327.31, 7.556, 3.51, 1],
  [-2623.5, 1323.51, 6.981, 3.49, 1], [-2601.64, 1233.37, 11.909, 3.49, 1], [-2599.57, 1332.59, 8.601, 2.14, 1], [-2631.18, 1320.94, 12.493, 3.49, 1],
  [-2673.19, 1273.06, 9.13, 3.49, 1], [-2615.46, 1236.58, 10.347, 3.49, 1], [-2661.79, 1303.83, 7.188, 3.47, 1], [-2589.05, 1313.56, 6.956, 3.49, 1],
  [-2590.8, 1237.89, 6.517, 1.54, 1], [-2679.26, 1248.15, 5.314, 3.49, 1], [-2686.37, 1290.78, 10.378, 1.69, 1], [-2578.42, 1249.33, 7.047, 2.42, 1],
  [-2597.92, 1318.71, 6.619, 3.49, 1], [-2655.61, 1239.83, 10.369, 3.49, 1], [-2672.34, 1313.7, 9.692, 1.15, 1], [-2674.09, 1304.37, 8.846, 3.49, 1],
  [-2686.68, 1270.34, 6.024, 3.51, 1], [-2569.2, 1278.61, 7.974, 3.51, 1], [-2680.2, 1260.71, 6.021, 3.51, 1], [-2625.03, 1228.62, 11.332, 3.49, 1],
  [-2583.94, 1257.84, 12.195, 3.49, 1], [-2673.63, 1301.77, 8.972, 3.51, 1], [-2612.76, 1324.35, 6.392, 3.49, 1], [-2620.34, 1236.23, 3.476, 3.49, 0],
  [-2577.06, 1273.94, 6.162, 3.49, 1], [-2595.11, 1257.46, 10.93, 3.49, 1], [-2608.66, 1233.58, 11.356, 3.49, 1], [-2592.98, 1313.96, 13.25, 3.51, 1],
  [-2687.2, 1278.78, 10.589, 1.69, 1], [-2630.42, 1327.67, 11.232, 3.51, 1], [-2588.26, 1304.3, 12.839, 3.51, 1], [-2646.95, 1231.77, 10.746, 3.49, 1],
  [-2573.91, 1277.24, 7.154, 1.26, 1], [-2678.76, 1289.68, 9.004, 3.51, 1], [-2573.75, 1267.09, 2.621, 3.49, 1], [-2599.03, 1238.64, 2.46, 3.51, 1],
  [-2599.83, 1253.34, 10.453, 3.49, 1], [-2660.83, 1241.49, 10.103, 3.51, 0], [-2648.69, 1326.16, 8.244, 3.49, 1], [-2663.95, 1310.12, 8.323, 3.49, 1],
  [-2685.96, 1298.62, 5.414, 3.49, 1], [-2592.1, 1320.09, 7.475, 3.51, 1], [-2625.29, 1227.52, 11.406, 3.49, 1], [-2571.64, 1293.56, 7.673, 1.82, 1],
  [-2589.91, 1257.6, 4.206, 3.49, 1], [-2605.55, 1322.16, 6.52, 3.49, 1], [-2586.98, 1240.14, 6.667, 1.84, 1], [-2668.86, 1303.03, 7.473, 3.51, 1],
  [-2672.31, 1311.44, 8.911, 3.47, 1], [-2597.5, 1256.07, 10.53, 3.49, 1], [-2599.07, 1243.69, 11.491, 3.47, 1], [-2634.18, 1226.32, 5.559, 1.2, 1],
  [-2584.46, 1272.65, 4.467, 3.51, 1], [-2676.74, 1317.37, 10.399, 3.51, 1], [-2669.03, 1305.12, 8.013, 3.49, 1], [-2655.48, 1325.28, 8.506, 3.51, 1],
  [-2647.77, 1239.46, 7.758, 3.51, 1], [-2586.01, 1260.84, 11.915, 3.49, 1], [-2653.19, 1327.22, 11.136, 3.49, 1], [-2570.98, 1275.52, 8.283, 3.49, 1],
  [-2597.91, 1312.31, 10.72, 3.49, 1], [-2589.16, 1284.39, 11.138, 3.49, 1], [-2609.83, 1234.8, 8.115, 3.51, 1], [-2582.57, 1258.41, 2.999, 3.49, 1],
  [-2628.85, 1232.57, 8.576, 3.47, 1], [-2615.46, 1338.89, 9.485, 3.51, 1], [-2673.32, 1258.36, 9.621, 3.49, 0], [-2648.12, 1240, 9.066, 3.49, 0],
  [-2606.86, 1241.34, 3.721, 3.51, 1], [-2677.79, 1273.16, 9.558, 3.47, 0], [-2682.23, 1306.6, 5.354, 3.51, 1], [-2626.54, 1332.11, 7.778, 3.51, 1],
  [-2602.74, 1244.03, 3.675, 3.49, 1], [-2592.97, 1260.8, 11.034, 3.49, 1], [-2587.66, 1261.67, 4.664, 3.51, 1], [-2580.18, 1293.64, 3.842, 3.49, 1],
  [-2668.7, 1249.86, 9.977, 3.49, 0], [-2617.28, 1320.95, 11.599, 3.49, 1], [-2626.31, 1323.28, 11.691, 3.51, 1], [-2573.83, 1286.51, 7.351, 1.23, 1],
];
const arrive = ([x, y, heading, rate]: (typeof ARRIVALS)[number], keepsOff: KeepsOff) => {
  const skiff = {x, y, heading, patrolAngle: 0};
  turning(skiff, rate);
  Object.assign(skiff, {x, y});
  return meet(skiff, {x: -2300, y: 1690, vx: -35.25, vy: 18.75}, 20, keepsOff);
};

test('arrival: from each of 120 recorded starts at the Vael gate the Skiff fights, and before the fix it hung in the same 8 as in the game', () => {
  expect(ARRIVALS).toHaveLength(120);
  const before = ARRIVALS.map((a) => arrive(a, always));
  expect(before.map((r) => (r.shots > 0 ? 1 : 0))).toEqual(ARRIVALS.map((a) => a[4]));
  const hung = before.filter((r) => r.shots === 0);
  expect(hung).toHaveLength(8);
  for (const r of hung) expect(r.endKm).toBeCloseTo(13.176, 2);
  const after = ARRIVALS.map((a) => arrive(a, skiffKeepsOff));
  expect(after.filter((r) => r.shots === 0)).toEqual([]);
  // And it holds its standoff, not some other distance.
  for (const r of after) expect(Math.abs(r.endKm - SKIFF.standoffKm)).toBeLessThan(SKIFF.standoffBandKm);
});

const angles = (n: number) => Array.from({length: n}, (_, i) => (i * 2 * Math.PI) / n);

test('parked: wherever a ship stops within 12 km of the post and wherever the Skiff is past 12 km from it, the Skiff comes back and fights', () => {
  const idle: string[] = [];
  let hungBefore = 0;
  let cases = 0;
  for (const postKm of [2, 6, 10.5, 12]) for (const at of angles(8)) for (const km of [12.05, 13.18, 14, 18]) for (const from of angles(8)) for (const heading of angles(4)) {
    cases++;
    const start = () => {
      const ship = {x: SKIFF.postX + Math.cos(at) * postKm * PIXELS_PER_KM, y: SKIFF.postY + Math.sin(at) * postKm * PIXELS_PER_KM, vx: 0, vy: 0};
      return [{x: ship.x + Math.cos(from) * km * PIXELS_PER_KM, y: ship.y + Math.sin(from) * km * PIXELS_PER_KM, heading, patrolAngle: 0}, ship] as const;
    };
    if (meet(...start(), 40, always).shots === 0) hungBefore++;
    if (meet(...start(), 40, skiffKeepsOff).shots === 0) idle.push(`ship ${postKm} km at ${at.toFixed(2)}, Skiff ${km} km from ${from.toFixed(2)} facing ${heading.toFixed(2)}`);
  }
  expect(cases).toBe(4096);
  expect(hungBefore, 'before the fix').toBe(3712);
  expect(idle).toEqual([]);
});

test('moving: a ship that flies about at any speed does not send the Skiff back and forth across 12 km', () => {
  const back: string[] = [];
  let worstFirstTry = 0;
  let cases = 0;
  // The ship starts 12 to 20 km from the post, flies straight or in a circle, and the Skiff starts on patrol.
  for (const speed of [1, 5, 5.01, 7, 10, 15, 30, 50, 70, TOP]) for (const turn of [0, 0.1, -0.2]) for (const postKm of [12, 16, 20]) for (const at of angles(4)) for (const course of angles(8)) {
    cases++;
    const start = () => {
      const ship = {x: SKIFF.postX + Math.cos(at) * postKm * PIXELS_PER_KM, y: SKIFF.postY + Math.sin(at) * postKm * PIXELS_PER_KM, vx: 0, vy: 0};
      return [{x: SKIFF.postX + SKIFF.patrolRadiusKm * PIXELS_PER_KM, y: SKIFF.postY, heading: Math.PI / 2, patrolAngle: 0}, ship] as const;
    };
    const fly = (ship: Ship, sec: number) => {
      ship.vx = Math.cos(course + turn * sec) * speed;
      ship.vy = Math.sin(course + turn * sec) * speed;
    };
    const now = meet(...start(), 40, skiffKeepsOff, PLAIN_KM, fly);
    if (now.crossings > 3) back.push(`${speed} px/s, turn ${turn}, ${postKm} km at ${at.toFixed(2)}, course ${course.toFixed(2)}: ${now.crossings} crossings`);
    worstFirstTry = Math.max(worstFirstTry, meet(...start(), 40, parkedOrNot, PLAIN_KM, fly).crossings);
  }
  expect(cases).toBe(2880);
  expect(back).toEqual([]);
  // The same flights show the fault when the Skiff keeps off no ship it would fight.
  expect(worstFirstTry).toBe(63);
});

test('grazing: from every start on its patrol circle the Skiff fights a ship parked 13.19 km from its post, and crosses 12 km 7 times at most', () => {
  // 13.19 km, not 13.2: the patrol circle has a radius of 1.2 km, so for a ship at 13.2 km it only
  // just touches 12 km, and a small difference in the start decides whether the Skiff fights.
  let firedBefore = 0;
  let most = 0;
  const idle: string[] = [];
  const headings: [string, (at: number) => number][] = [['along the circle', (at) => at + Math.PI / 2], ['outward', (at) => at], ['0 rad', () => 0]];
  for (const at of angles(128)) for (const [name, heading] of headings) {
    const start = () => {
      const skiff = {x: SKIFF.postX + Math.cos(at) * SKIFF.patrolRadiusKm * PIXELS_PER_KM, y: SKIFF.postY + Math.sin(at) * SKIFF.patrolRadiusKm * PIXELS_PER_KM, heading: heading(at), patrolAngle: at};
      return [skiff, {x: SKIFF.postX + 13.19 * PIXELS_PER_KM, y: SKIFF.postY, vx: 0, vy: 0}] as const;
    };
    const now = meet(...start(), 120, skiffKeepsOff);
    if (now.shots === 0) idle.push(`from ${at.toFixed(2)} facing ${name}`);
    most = Math.max(most, now.crossings);
    if (meet(...start(), 120, always).shots > 0) firedBefore++;
  }
  expect(idle).toEqual([]);
  expect(most).toBeLessThanOrEqual(7);
  // With the old rule it fought from only some of the 384 starts.
  expect(firedBefore).toBe(81);
});

test('charge: a ship that parks until the Skiff is 12.5 or 13 km off and then flies at it never gets nearer than 7.9 km', () => {
  // The ship builds up to its top speed as in the game (content/flight.ts): each frame the thrust
  // adds speed, then the drag takes its share, and the thrust is the one that settles at TOP.
  // This guards a floor. The old rule holds it too, with a charge from 14 km, because the Skiff
  // came no nearer than 13.18 km to a parked ship.
  const drag = SPACE_DRAG ** (DT * 60);
  const thrustPerFrame = (TOP * (1 - drag)) / drag;
  const nearest = (keepsOff: KeepsOff, chargeKm: number) => {
    const found: number[] = [];
    let charged = 0;
    for (const postKm of [6, 10.5]) for (const at of angles(8)) for (const from of angles(16)) {
      const ship = {x: SKIFF.postX + Math.cos(at) * postKm * PIXELS_PER_KM, y: SKIFF.postY + Math.sin(at) * postKm * PIXELS_PER_KM, vx: 0, vy: 0};
      const skiff = {x: ship.x + Math.cos(from) * 16 * PIXELS_PER_KM, y: ship.y + Math.sin(from) * 16 * PIXELS_PER_KM, heading: from + Math.PI, patrolAngle: 0};
      let go = false;
      const r = meet(skiff, ship, 40, keepsOff, PLAIN_KM, (s) => {
        go ||= kmApart(skiff, s) <= chargeKm;
        if (!go) return;
        const course = Math.atan2(skiff.y - s.y, skiff.x - s.x);
        s.vx = (s.vx + Math.cos(course) * thrustPerFrame) * drag;
        s.vy = (s.vy + Math.sin(course) * thrustPerFrame) * drag;
      });
      if (go) charged++;
      found.push(r.nearestKm);
    }
    expect(charged, 'every ship got to charge').toBe(256);
    return Math.min(...found);
  };
  for (const chargeKm of [12.5, 13]) expect(nearest(skiffKeepsOff, chargeKm)).toBeGreaterThanOrEqual(7.9);
  expect(nearest(always, 14)).toBeGreaterThanOrEqual(7.9);
});

test('quiet: it still keeps off a parked Shade, beyond its 12 km fire range, as before', () => {
  for (const from of angles(16)) for (const km of [12.5, 13.5, 16]) {
    const start = () => {
      const ship = {x: SKIFF.postX + 10.5 * PIXELS_PER_KM, y: SKIFF.postY, vx: 0, vy: 0};
      return [{x: ship.x + Math.cos(from) * km * PIXELS_PER_KM, y: ship.y + Math.sin(from) * km * PIXELS_PER_KM, heading: from, patrolAngle: 0}, ship] as const;
    };
    const now = meet(...start(), 30, skiffKeepsOff, SHADE_KM);
    expect(now).toEqual(meet(...start(), 30, always, SHADE_KM));
    expect(now.shots).toBe(0);
    expect(now.nearestKm).toBeGreaterThan(SKIFF.fireRangeKm);
  }
});

test('keeps off: a ship past the leash, a warping one, the Shade and one on the move, in every combination, and no other', () => {
  for (const [fromPostKm, past] of [[0, false], [10.44, false], [25, false], [25.01, true], [60, true]] as const) {
    for (const [signatureKm, quiet] of [[PLAIN_KM, false], [SHADE_KM, true]] as const) {
      for (const warping of [false, true]) {
        for (const [speedPx, moving] of [[0, false], [5, false], [5.01, true], [TOP, true]] as const) {
          const ship = {fromPostKm, signatureKm, warping, speedPx};
          expect(skiffKeepsOff(ship), JSON.stringify(ship)).toBe(past || quiet || warping || moving);
        }
      }
    }
  }
});

// Reads the source instead of playing it: in the game the hang came in 8 of 120 arrivals, so a
// played test would miss it most of the time, and the tests above have their own copy of the loop.
test('wiring: App.tsx asks skiffKeepsOff about the live ship, and gives skiffCourse no ship when the answer is no', () => {
  const app = readFileSync('App.tsx', 'utf8').replace(/\s+/g, ' ');
  expect(app.split('skiffCourse(raider').length - 1, 'one place flies the Skiff out of a fight').toBe(1);
  expect(app).toContain("const keepsOff = !isDocked && skiffKeepsOff({ fromPostKm: calcDistanceKm(p.x, p.y, SKIFF.postX, SKIFF.postY), signatureKm: getShipSignatureKm(activeHullRef.current), warping: p.warpState !== 'IDLE', speedPx: Math.hypot(p.vx, p.vy), }); const course = skiffCourse(raider, keepsOff ? p : null, raiderMaxSpeed);");
});
