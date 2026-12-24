import {expect, test} from '@playwright/test';
import {PIXELS_PER_KM} from '../content/flight';
import {SKIFF, skiffCourse, steerHeading} from '../content/hostiles';
import {flightStats, type Frame} from './flight';

// Q80: past its 25 km leash the Skiff turns for its post in one turn. The game case is the Skiff's
// in tests/hostile-flight.spec.ts, which counts at most 2 reversals over 8 s of the ship flying
// away: 5 of 23 recorded runs of it had 3, the turn at the leash and two more, because the Skiff
// turned away from the ship first and to its post after. Here the same course (content/hostiles.ts
// skiffCourse) is stepped with fixed 1/60 s frames, so each case gives the same result every time.

const DT = 1 / 60;
/** A plain Ferrier's top speed at Navigation 0, px/s (content/flight.ts), which is the Skiff's own. */
const TOP = 88;
type Skiff = {x: number; y: number; heading: number; patrolAngle: number};
type Ship = {x: number; y: number; vx: number; vy: number};
const kmApart = (a: {x: number; y: number}, b: {x: number; y: number}) => Math.hypot(a.x - b.x, a.y - b.y) / PIXELS_PER_KM;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** The course as it was before Q80 (App.tsx at 6e56b57), written out on its own. */
function courseBefore(s: Skiff, p: Ship) {
  const avoidance = Math.max(0, Math.min(1, (SKIFF.fireRangeKm + 2 - kmApart(s, p)) / 2));
  const patrolPx = SKIFF.patrolRadiusKm * PIXELS_PER_KM;
  const away = Math.hypot(s.x - SKIFF.postX, s.y - SKIFF.postY) > patrolPx + 40;
  const goal = {x: away ? SKIFF.postX : SKIFF.postX + Math.cos(s.patrolAngle) * patrolPx, y: away ? SKIFF.postY : SKIFF.postY + Math.sin(s.patrolAngle) * patrolPx};
  const toPost = Math.atan2(goal.y - s.y, goal.x - s.x);
  const fromShip = Math.atan2(s.y - p.y, s.x - p.x);
  const share = (1 - avoidance) * (away ? 0.7 : 0.4);
  const x = Math.cos(toPost) * share + Math.cos(fromShip) * avoidance;
  const y = Math.sin(toPost) * share + Math.sin(fromShip) * avoidance;
  return {heading: Math.atan2(y, x), speedShare: Math.hypot(x, y), toPost, fromShip};
}

type Course = (skiff: Skiff, ship: Ship) => {heading: number; speedShare: number};
const courseNow: Course = (skiff, ship) => skiffCourse(skiff, ship, TOP);

/** Flies the Skiff out of a fight as App.tsx does, with the ship moved by `fly` each frame. */
function step(skiff: Skiff, ship: Ship, sec: number, fly: (ship: Ship, skiff: Skiff) => void = () => {}, steer: Course = courseNow) {
  const frames: Frame[] = [];
  let nearestKm = Infinity;
  for (let i = 0; i <= Math.round(sec / DT); i++) {
    if (i > 0) {
      fly(ship, skiff);
      ship.x += ship.vx * DT;
      ship.y += ship.vy * DT;
      skiff.patrolAngle += 0.25 * DT;
      const course = steer(skiff, ship);
      const cruise = TOP * course.speedShare;
      if (cruise > 0.01) steerHeading(skiff, course.heading, DT, SKIFF.turnRadS);
      skiff.x += Math.cos(skiff.heading) * cruise * DT;
      skiff.y += Math.sin(skiff.heading) * cruise * DT;
    }
    nearestKm = Math.min(nearestKm, kmApart(skiff, ship));
    frames.push({t: i * DT * 1000, px: ship.x, py: ship.y, ships: [{id: '0', x: skiff.x, y: skiff.y, heading: skiff.heading}]});
  }
  const st = flightStats(frames, '0', PIXELS_PER_KM);
  return {reversals: Math.round(st.reversalsPerMin * st.seconds / 60), nearestKm, endKm: kmApart(skiff, ship)};
}

/**
 * The 23 recorded runs of the game case on main at 6e56b57 (GitHub run 51471419421; a 24th was not
 * recorded): the first frame with the ship past 25 km from the post, and the reversals that run
 * counted. Each ship flew straight on at this velocity to the end of the recording.
 */
const RECORDED = [
  {run: 1, skiff: [-2437.49, 2030.62, 13.28], ship: [-2131.47, 2427.96, 65.4, 58.8], reversals: 2},
  {run: 2, skiff: [-2427.49, 2060.21, 19.30], ship: [-2049.19, 2388.57, 78.6, 39.5], reversals: 2},
  {run: 3, skiff: [-2485.74, 2024.39, 13.51], ship: [-2287.12, 2484.67, 51.5, 71.4], reversals: 1},
  {run: 5, skiff: [-2513.32, 2050.12, 13.39], ship: [-2235.43, 2468.15, 58.8, 65.5], reversals: 2},
  {run: 6, skiff: [-2383.23, 1987.82, 19.92], ship: [-2207.01, 2458.01, 39.4, 78.5], reversals: 1},
  {run: 7, skiff: [-2563.15, 2033.99, 13.71], ship: [-2414.58, 2513.83, 35.2, 80.6], reversals: 1},
  {run: 8, skiff: [-2541.53, 2025.72, 13.88], ship: [-2513.37, 2526.47, 21.9, 85.2], reversals: 1},
  {run: 9, skiff: [-2591.66, 2055.48, 13.51], ship: [-2366.33, 2503.95, 51.5, 71.4], reversals: 3},
  {run: 10, skiff: [-2597.22, 2083.77, 19.68], ship: [-2298.68, 2487.92, 58.8, 65.5], reversals: 3},
  {run: 11, skiff: [-2452.62, 2011.65, 7.64], ship: [-2402.04, 2511.48, 17.3, 86.3], reversals: 1},
  {run: 12, skiff: [-2613.74, 2034.11, 13.82], ship: [-2513.16, 2526.37, 26.4, 83.9], reversals: 1},
  {run: 13, skiff: [-2555.17, 2027.96, 13.72], ship: [-2452.23, 2518.73, 35.2, 80.6], reversals: 1},
  {run: 14, skiff: [-2572.30, 2029.11, 13.82], ship: [-2473.19, 2521.60, 26.4, 83.9], reversals: 1},
  {run: 15, skiff: [-2554.75, 2026.09, 13.93], ship: [-2509.49, 2526.39, 17.3, 86.3], reversals: 1},
  {run: 16, skiff: [-2589.80, 2049.25, 13.56], ship: [-2387.70, 2508.69, 47.6, 74.0], reversals: 2},
  {run: 17, skiff: [-2594.39, 2039.15, 13.67], ship: [-2447.45, 2518.97, 39.5, 78.7], reversals: 1},
  {run: 18, skiff: [-2562.22, 2091.91, 6.96], ship: [-2227.79, 2466.11, 68.5, 55.3], reversals: 2},
  {run: 19, skiff: [-2500.52, 2019.80, 13.72], ship: [-2416.70, 2513.79, 35.2, 80.6], reversals: 1},
  {run: 20, skiff: [-2409.61, 1997.57, 13.66], ship: [-2258.45, 2476.05, 39.4, 78.6], reversals: 1},
  {run: 21, skiff: [-2587.61, 2084.28, 19.63], ship: [-2281.94, 2482.69, 62.2, 62.3], reversals: 3},
  {run: 22, skiff: [-2547.68, 2027.53, 20.00], ship: [-2432.98, 2515.92, 35.2, 80.6], reversals: 1},
  {run: 23, skiff: [-2463.68, 2148.23, 12.82], ship: [-2013.54, 2369.20, 85.2, 22.0], reversals: 3},
  {run: 24, skiff: [-2545.62, 2100.44, 13.23], ship: [-2185.51, 2450.79, 68.5, 55.3], reversals: 3},
];

test('past the leash: from each recorded run\'s own start, the Skiff turns about without swinging back', () => {
  const after = (steer: Course) => RECORDED.map((r) => {
    const [x, y, heading] = r.skiff;
    const [sx, sy, vx, vy] = r.ship;
    return {run: r.run, swings: step({x, y, heading, patrolAngle: 0}, {x: sx, y: sy, vx, vy}, 5, undefined, steer).reversals > 0};
  });
  // The turn at the leash is itself one of the reversals a run counted, so a run with 2 or 3 swung
  // back after it. The old course does so from the same starts, and only from those.
  expect(after(courseBefore)).toEqual(RECORDED.map((r) => ({run: r.run, swings: r.reversals > 1})));
  expect(after(courseNow)).toEqual(RECORDED.map((r) => ({run: r.run, swings: false})));
});

const angles = (n: number) => Array.from({length: n}, (_, i) => (i * 2 * Math.PI) / n);

// Up to 1.2 rad off the line from the post, at 0.8 of the Skiff's speed or faster. A slower ship
// still leaves part of the swing, because it opens less distance: on this grid a ship at 0.6 has 48
// of 192 cases that reverse, 79 before Q80, and the most the Skiff swings back is 0.41 rad, 1.51 before.
test('past the leash: a ship flying off at 0.8 of the Skiff\'s speed or faster is left in one turn', () => {
  const swung: string[] = [];
  let cases = 0;
  // The ship is just past the leash and flies straight away from the Skiff, which was following it.
  for (const bearing of angles(12)) for (const side of [-1.2, -0.9, -0.6, -0.3, 0.3, 0.6, 0.9, 1.2]) for (const km of [9.5, 10.1]) for (const speed of [0.8, 1, 1.15, 1.5]) {
    cases++;
    const ship = {x: SKIFF.postX + Math.cos(bearing) * 25.01 * PIXELS_PER_KM, y: SKIFF.postY + Math.sin(bearing) * 25.01 * PIXELS_PER_KM, vx: Math.cos(bearing + side) * TOP * speed, vy: Math.sin(bearing + side) * TOP * speed};
    const skiff = {x: ship.x - Math.cos(bearing + side) * km * PIXELS_PER_KM, y: ship.y - Math.sin(bearing + side) * km * PIXELS_PER_KM, heading: bearing + side, patrolAngle: 0};
    const {reversals} = step(skiff, ship, 5);
    if (reversals !== 0) swung.push(`bearing ${bearing.toFixed(2)} side ${side} ${km} km speed x${speed}: ${reversals}`);
  }
  expect(cases).toBe(768);
  expect(swung).toEqual([]);
});

// A ship at the Skiff's own speed gets exactly as near as before from each of these starts, and a
// slower one within 10 m, a tenth of the 0.1 km the Overview shows. Between these directions a few
// slower ships get nearer by more, where the Skiff turns for home the other way round: at 7.5 degree
// steps 30 of 2,304 starts with the ship parked, the worst 8.56 km for 8.98.
test('past the leash: a ship that hunts it at its own speed gets no nearer than before Q80, and a slower one is left beyond its fire range', () => {
  const nearer: string[] = [];
  let cases = 0;
  for (const bearing of angles(8)) for (const from of angles(8)) for (const facing of angles(8)) for (const speed of [0, 0.5, 0.8, 1]) {
    cases++;
    const fly = (steer: Course) => {
      const ship: Ship = {x: SKIFF.postX + Math.cos(bearing) * 25.01 * PIXELS_PER_KM, y: SKIFF.postY + Math.sin(bearing) * 25.01 * PIXELS_PER_KM, vx: 0, vy: 0};
      const skiff = {x: ship.x + Math.cos(from) * SKIFF.standoffKm * PIXELS_PER_KM, y: ship.y + Math.sin(from) * SKIFF.standoffKm * PIXELS_PER_KM, heading: facing, patrolAngle: 0};
      return step(skiff, ship, 20, (p, s) => {
        const a = Math.atan2(s.y - p.y, s.x - p.x);
        p.vx = Math.cos(a) * TOP * speed;
        p.vy = Math.sin(a) * TOP * speed;
      }, steer);
    };
    const [was, now] = [fly(courseBefore), fly(courseNow)];
    const where = `bearing ${bearing.toFixed(2)} from ${from.toFixed(2)} facing ${facing.toFixed(2)} speed x${speed}`;
    if (now.nearestKm < was.nearestKm - (speed === 1 ? 1e-6 : 0.01)) nearer.push(`${where}: ${now.nearestKm.toFixed(3)} km, before ${was.nearestKm.toFixed(3)}`);
    if (speed < 1 && now.endKm <= SKIFF.fireRangeKm) nearer.push(`${where}: ${now.endKm.toFixed(3)} km off after 20 s`);
  }
  expect(cases).toBe(2048);
  expect(nearer).toEqual([]);
});

test('course: when the way to the post closes on the ship or holds its distance, it is the course from before Q80, and its speed always is', () => {
  let same = 0;
  let toPost = 0;
  const wrong: string[] = [];
  for (const postKm of [0, 1, 3, 8, 16]) for (const at of angles(8)) for (const km of [6, 9.5, 12, 12.5, 13, 13.9, 14.1, 20]) for (const from of angles(8)) for (const speed of [0, 0.5, 1, 1.5]) for (const heading of angles(8)) {
    const s = {x: SKIFF.postX + Math.cos(at) * postKm * PIXELS_PER_KM, y: SKIFF.postY + Math.sin(at) * postKm * PIXELS_PER_KM, heading: 0, patrolAngle: 0.7};
    const p = {x: s.x - Math.cos(from) * km * PIXELS_PER_KM, y: s.y - Math.sin(from) * km * PIXELS_PER_KM, vx: Math.cos(heading) * speed * TOP, vy: Math.sin(heading) * speed * TOP};
    const was = courseBefore(s, p);
    const now = courseNow(s, p);
    const where = `post ${postKm} km at ${at.toFixed(2)}, ship ${km} km from ${from.toFixed(2)}, speed x${speed} at ${heading.toFixed(2)}`;
    if (Math.abs(now.speedShare - was.speedShare) > 1e-9) wrong.push(`${where}: speed ${now.speedShare}, before ${was.speedShare}`);
    if (was.speedShare < 1e-6) continue; // It hangs still: no heading.
    // How fast the way to the post opens the distance, in top speeds: below 0 it closes.
    const opens = was.speedShare * Math.cos(was.toPost - was.fromShip) - speed * Math.cos(heading - was.fromShip);
    if (opens <= 0) {
      same++;
      if (Math.abs(wrap(now.heading - was.heading)) > 1e-6) wrong.push(`${where}: heading ${now.heading}, before ${was.heading}`);
    } else if (opens >= 1) {
      toPost++;
      if (Math.abs(wrap(now.heading - was.toPost)) > 1e-6) wrong.push(`${where}: heading ${now.heading}, to the post ${was.toPost}`);
    }
  }
  expect(wrong).toEqual([]);
  expect(same).toBeGreaterThan(1000);
  expect(toPost).toBeGreaterThan(1000);
  // Docked, the ship is no reason to keep off.
  expect(skiffCourse({x: SKIFF.postX + 1000, y: SKIFF.postY, patrolAngle: 0}, null, TOP)).toEqual({heading: Math.PI, speedShare: 0.7});
});
