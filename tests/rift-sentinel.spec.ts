import {readFileSync} from 'node:fs';
import {expect, test, type Page} from '@playwright/test';
import {RIFT_STAGES} from '../constants';
import {PIXELS_PER_KM, SPACE_DRAG} from '../content/flight';
import {RIFT_SENTINEL, standoffTurn, steerHeading} from '../content/hostiles';
import {SENTINEL_LEASH_KM, SENTINEL_REJOIN_KM, sentinelHeading, sentinelReturns} from '../content/rift-sentinel';
import {flightStats, recordFlight, type Frame} from './flight';
import {expectClean, flyTo, launch} from './helpers';

// Q288: "flight: the Rift Sentinel turns smoothly" in tests/hostile-flight.spec.ts allows two turn
// reversals in 8 s and now and then counted three. Two things in the Sentinel's flight could do it,
// and both are in content/rift-sentinel.ts now: it saw a charging ship too late, and turned back in
// before it turned away (sentinelHeading), and at 30 km from its post it gave up the fight and rejoined it by turns
// (sentinelReturns). Here the same flights are stepped with fixed 1/60 s frames, so each case gives
// the same result every time. The old steering is written out on its own beside the game's, and
// each test shows that it fails on that. The last test plays the leash in the game.

const DT = 1 / 60;
/** A plain Ferrier's top speed at Navigation 0, px/s (content/flight.ts). A Sentinel flies at 0.8 of it. */
const TOP = 88;
const CRUISE = TOP * RIFT_SENTINEL.speedShare;
/** The thrust that settles at TOP under space drag, as the flight loop works it out (content/flight.ts). */
const THRUST = TOP * 60 * (1 - SPACE_DRAG) / SPACE_DRAG;
/** The ship's turn rate (constants.ts playerTurnSpeed), and the share of its thrust it backs off with (App.tsx revThrust). */
const [SHIP_TURN, REVERSE] = [3.2, 0.52];
/** Turn reversals the played test allows in its 8 s (tests/hostile-flight.spec.ts MAX_REVERSALS). */
const LIMIT = 2;
const POST = {x: 2500, y: -1500};

type Sentinel = {x: number; y: number; vx: number; vy: number; heading: number; returning: boolean};
type Ship = {x: number; y: number; vx: number; vy: number; heading: number};
type Steering = {heading: (g: Sentinel, p: Ship) => number; returns: (was: boolean, sentinelKm: number, shipKm: number) => boolean};
const kmApart = (a: {x: number; y: number}, b: {x: number; y: number}) => Math.hypot(a.x - b.x, a.y - b.y) / PIXELS_PER_KM;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const angles = (n: number) => Array.from({length: n}, (_, i) => (i * 2 * Math.PI) / n);

const now: Steering = {heading: sentinelHeading, returns: sentinelReturns};
/** The steering before Q288 (App.tsx lines 21350 to 21381 at dea074e). */
const before: Steering = {
  heading: (g, p) => Math.atan2(g.y - p.y, g.x - p.x) + Math.PI / 2 + standoffTurn(kmApart(g, p), RIFT_SENTINEL.standoffKm, RIFT_SENTINEL.standoffBandKm),
  returns: (_was, sentinelKm) => sentinelKm > 30,
};

/** One frame of a Sentinel that the ship has provoked, as App.tsx flies it. */
function flySentinel(g: Sentinel, p: Ship, steer: Steering) {
  g.returning = steer.returns(g.returning, kmApart(g, POST), kmApart(p, POST));
  const fromPost = kmApart(g, POST) * PIXELS_PER_KM;
  let speed = CRUISE;
  if (g.returning && fromPost > 100) steerHeading(g, Math.atan2(POST.y - g.y, POST.x - g.x), DT);
  else if (!g.returning && kmApart(g, p) <= 20) steerHeading(g, steer.heading(g, p), DT);
  else if (fromPost > 100) {
    steerHeading(g, Math.atan2(POST.y - g.y, POST.x - g.x), DT);
    speed *= 0.4;
  } else {
    g.vx *= 0.95;
    g.vy *= 0.95;
    return;
  }
  g.vx = Math.cos(g.heading) * speed;
  g.vy = Math.sin(g.heading) * speed;
  g.x += g.vx * DT;
  g.y += g.vy * DT;
}

/** One frame of the ship with its thrust on (1), off (0) or in reverse (-1), under space drag. */
function flyShip(p: Ship, thrust: number, power = THRUST) {
  const push = thrust < 0 ? -REVERSE * power : thrust * power;
  p.vx = (p.vx + Math.cos(p.heading) * push * DT) * SPACE_DRAG;
  p.vy = (p.vy + Math.sin(p.heading) * push * DT) * SPACE_DRAG;
  p.x += p.vx * DT;
  p.y += p.vy * DT;
}

const frame = (i: number, g: Sentinel, p: Ship): Frame => ({t: i * DT * 1000, px: p.x, py: p.y, ships: [{id: 's', x: g.x, y: g.y, heading: g.heading}]});
const reversalsOf = (frames: Frame[]) => {
  const st = flightStats(frames, 's', PIXELS_PER_KM);
  return Math.round(st.reversalsPerMin * st.seconds / 60);
};
/** A Sentinel on its orbit, `km` from the ship at `bearing`, already turning with it. */
function orbiting(p: Ship, bearing: number, km = RIFT_SENTINEL.standoffKm): Sentinel {
  const heading = bearing + Math.PI / 2;
  return {x: p.x + Math.cos(bearing) * km * PIXELS_PER_KM, y: p.y + Math.sin(bearing) * km * PIXELS_PER_KM, vx: Math.cos(heading) * CRUISE, vy: Math.sin(heading) * CRUISE, heading, returning: false};
}

/**
 * The played test's "close" and "flee" cases: the ship sits in the Sentinel's orbit, backs off for
 * `backSec`, turns to the Sentinel or away from it, waits `pauseSec` and flies on for `sec` seconds,
 * which are recorded. `facing` is the ship's heading off the Sentinel's bearing as it starts to back
 * off, `outKm` how far the ship is from the post, and `bearing` where the Sentinel is on its orbit.
 */
function sortie(steer: Steering, c: {facing: number; backSec: number; pauseSec: number; away?: boolean; outKm?: number; bearing?: number; speed?: number; sec?: number}) {
  const {facing, backSec, pauseSec, away = false, outKm = -10, bearing = 0, speed = 1, sec = 8} = c;
  const p: Ship = {x: POST.x + outKm * PIXELS_PER_KM, y: POST.y, vx: 0, vy: 0, heading: 0};
  const g = orbiting(p, bearing);
  let changes = 0;
  const run = (seconds: number, thrust: number, each?: (i: number) => void) => {
    for (let i = 1; i <= Math.round(seconds / DT); i++) {
      flyShip(p, thrust, THRUST * speed);
      const was = g.returning;
      flySentinel(g, p, steer);
      if (g.returning !== was) changes++;
      each?.(i);
    }
  };
  run(2, 0);
  p.heading = Math.atan2(g.y - p.y, g.x - p.x) + facing;
  run(backSec, -1);
  for (let i = 0; i < 180; i++) {
    const off = wrap(Math.atan2(g.y - p.y, g.x - p.x) + (away ? Math.PI : 0) - p.heading);
    if (Math.abs(off) < 0.12) break;
    p.heading += Math.sign(off) * SHIP_TURN * DT;
    run(DT, 0);
  }
  run(pauseSec, 0);
  const frames = [frame(0, g, p)];
  let nearestKm = Infinity;
  changes = 0;
  run(sec, 1, (i) => {
    frames.push(frame(i, g, p));
    nearestKm = Math.min(nearestKm, kmApart(g, p));
  });
  return {reversals: reversalsOf(frames), nearestKm, changes, gaveUp: g.returning};
}
const CHARGES = angles(24).flatMap((facing) => [1, 1.5, 2].flatMap((backSec) => [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.8, 1].map((pauseSec) => ({facing, backSec, pauseSec}))));

test('charge: a ship that backs off and flies at it makes the Sentinel turn away and follow, with no swing in between', () => {
  const over = (steer: Steering) => CHARGES.filter((c) => sortie(steer, c).reversals > LIMIT);
  expect(CHARGES).toHaveLength(648);
  expect(over(now)).toEqual([]);
  // The old steering goes over the limit in 14 of the same flights.
  expect(over(before)).toHaveLength(14);
});

// Looking ahead makes it turn away a little sooner: the ship's nearest approach is 0.18 km farther off
// in the middle flight, between 0.26 km nearer and 0.24 km farther in all of them.
test('charge: the ship\'s nearest approach moves by less than 0.3 km', () => {
  const moved = CHARGES.map((c) => ({...c, km: sortie(now, c).nearestKm - sortie(before, c).nearestKm}));
  expect(moved.filter((c) => Math.abs(c.km) >= 0.3)).toEqual([]);
});

test('orbit: a parked ship is circled exactly as before, from every bearing, heading and distance it starts at', () => {
  const wrong: string[] = [];
  let cases = 0;
  for (const bearing of angles(8)) for (const facing of angles(8)) for (const km of [0.5, 2, 3.5, 4, 4.5, 6, 9, 12, 19]) {
    cases++;
    const fly = (steer: Steering) => {
      const p: Ship = {...POST, vx: 0, vy: 0, heading: 0};
      const g: Sentinel = {...orbiting(p, bearing, km), heading: facing};
      const path: number[] = [];
      for (let i = 0; i < 2400; i++) {
        flySentinel(g, p, steer);
        path.push(g.x, g.y, g.heading);
      }
      return {path, km: kmApart(g, p)};
    };
    const [was, is] = [fly(before), fly(now)];
    const where = `from ${km} km at ${bearing.toFixed(2)}, facing ${facing.toFixed(2)}`;
    if (is.path.some((x, i) => Math.abs(x - was.path[i]) > 1e-6)) wrong.push(`${where}: another path`);
    if (Math.abs(is.km - RIFT_SENTINEL.standoffKm) > 0.05) wrong.push(`${where}: ends ${is.km.toFixed(3)} km off`);
  }
  expect(cases).toBe(576);
  expect(wrong).toEqual([]);
});

// The first version of the look-ahead took in the Sentinel's own speed as well. No reversal count saw
// what that did, because it is over in a frame: the turn rate went up and down by turns, in up to
// 1,000 of these 1,200 frames.
test('steady: near a ship on the move its turn rate doesn\'t shake from frame to frame', () => {
  const ownSpeedToo: Steering = {...now, heading: (g, p) => sentinelHeading(g, {...p, vx: p.vx - g.vx, vy: p.vy - g.vy})};
  const shaking = (steer: Steering) => {
    const list: string[] = [];
    let cases = 0;
    for (const speed of [0, 5, 10, 15, 20, 30, 40, 50, 60, 70, TOP, 1.5 * TOP]) for (const bearing of angles(8)) {
      cases++;
      const p: Ship = {...POST, vx: speed, vy: 0, heading: 0};
      const g = orbiting(p, bearing);
      let [heading, rate, change, turns] = [g.heading, 0, 0, 0];
      for (let i = 0; i < 1200; i++) {
        p.x += p.vx * DT;
        steerHeading(g, steer.heading(g, p), DT);
        g.vx = Math.cos(g.heading) * CRUISE;
        g.vy = Math.sin(g.heading) * CRUISE;
        g.x += g.vx * DT;
        g.y += g.vy * DT;
        const is = wrap(g.heading - heading) / DT;
        const by = is - rate;
        // Counted when the rate went one way by over 0.01 rad/s and then back by over 0.01 the next frame.
        if (i > 2 && by * change < 0 && Math.min(Math.abs(by), Math.abs(change)) > 0.01) turns++;
        [heading, rate, change] = [g.heading, is, by];
      }
      if (turns > 12) list.push(`ship at ${speed} px/s, from ${bearing.toFixed(2)}: ${turns} of 1,200 frames`);
    }
    expect(cases).toBe(96);
    return list;
  };
  expect(shaking(before)).toEqual([]);
  expect(shaking(now)).toEqual([]);
  // The check does see it: with its own speed in it, 63 of the same 96 flights shake.
  expect(shaking(ownSpeedToo).length).toBe(63);
});

/** Every flight below counts how often the Sentinel gave up the fight or rejoined it. */
function watchLeash(steer: Steering, g: Sentinel, p: Ship, sec: number, fly: (p: Ship, sec: number) => void) {
  const frames = [frame(0, g, p)];
  let changes = 0;
  // What the ship's own path allows: once out past the leash, once back within the rejoin distance, and so on.
  let allowed = 0;
  let shipOut = false;
  for (let i = 1; i <= Math.round(sec / DT); i++) {
    fly(p, i * DT);
    const shipKm = kmApart(p, POST);
    if (shipOut ? shipKm <= SENTINEL_REJOIN_KM : shipKm > SENTINEL_LEASH_KM) {
      shipOut = !shipOut;
      allowed++;
    }
    const was = g.returning;
    flySentinel(g, p, steer);
    if (g.returning !== was) changes++;
    frames.push(frame(i, g, p));
  }
  return {changes, allowed, reversals: reversalsOf(frames), endFromPostKm: kmApart(g, POST), returning: g.returning};
}

test('leash: a ship that flees past it is left in one turn, and the fight is not taken up again', () => {
  const over = (steer: Steering) => {
    const list: string[] = [];
    let [cases, gaveUp] = [0, 0];
    // At a plain Ferrier's top speed and at Navigation 5's, from every side of the Sentinel's orbit.
    for (const outKm of [18, 22, 25, 28]) for (const bearing of angles(16)) for (const facing of angles(6)) for (const speed of [1, 1.5]) {
      cases++;
      const r = sortie(steer, {facing, backSec: 1.5, pauseSec: 0, away: true, outKm, bearing, speed, sec: 14});
      if (r.gaveUp) gaveUp++;
      if (r.changes > 1 || r.reversals > LIMIT) list.push(`${outKm} km out, bearing ${bearing.toFixed(2)}, facing ${facing.toFixed(2)}, speed x${speed}: ${r.changes} changes, ${r.reversals} reversals`);
    }
    expect(cases).toBe(768);
    return {list, gaveUp};
  };
  const is = over(now);
  expect(is.list).toEqual([]);
  expect(is.gaveUp, 'flights that end with the fight given up').toBe(315);
  expect(over(before).list).toHaveLength(326);
});

test('leash: with the ship parked it fights within 30 km of the post, and past that goes home and stays there', () => {
  const wrong = (steer: Steering) => {
    const list: string[] = [];
    let cases = 0;
    for (const km of [0, 10, 20, 25, 26, 27, 28, 29, 29.9, 30.1, 31, 32, 33, 34, 36, 40]) for (const bearing of angles(16)) {
      cases++;
      const p: Ship = {x: POST.x + km * PIXELS_PER_KM, y: POST.y, vx: 0, vy: 0, heading: 0};
      const r = watchLeash(steer, orbiting(p, bearing), p, 45, () => {});
      const right = km < 30 ? r.changes === 0 && !r.returning : r.changes === 1 && r.returning && r.endFromPostKm < 2.5;
      if (!right) list.push(`parked ${km} km out, from ${bearing.toFixed(2)}: ${r.changes} changes, ends ${r.endFromPostKm.toFixed(1)} km from its post`);
    }
    expect(cases).toBe(256);
    return list;
  };
  expect(wrong(now)).toEqual([]);
  expect(wrong(before)).toHaveLength(178);
});

test('leash: with the ship on the move round it, the fight stops and starts only as the ship itself goes out and comes back', () => {
  const wrong = (steer: Steering) => {
    const list: string[] = [];
    let cases = 0;
    // Circles of 3, 6 and 12 km across the leash, both ways round, at four speeds.
    for (const km of [20, 24, 26, 28, 30, 32, 34]) for (const radius of [3, 6, 12]) for (const way of [1, -1]) for (const speed of [0.25, 0.5, 1, 1.5]) for (const bearing of angles(4)) {
      cases++;
      const p: Ship = {x: POST.x + km * PIXELS_PER_KM, y: POST.y, vx: 0, vy: 0, heading: 0};
      const w = way * TOP * speed / (radius * PIXELS_PER_KM);
      const r = watchLeash(steer, orbiting(p, bearing), p, 60, (s, t) => {
        s.heading = w * t;
        s.vx = Math.cos(s.heading) * TOP * speed;
        s.vy = Math.sin(s.heading) * TOP * speed;
        s.x += s.vx * DT;
        s.y += s.vy * DT;
      });
      if (r.changes > r.allowed) list.push(`circle of ${radius} km from ${km} km out, way ${way}, speed x${speed}, from ${bearing.toFixed(2)}: ${r.changes} changes, the ship's path has ${r.allowed}`);
    }
    expect(cases).toBe(672);
    return list;
  };
  expect(wrong(now)).toEqual([]);
  expect(wrong(before)).toHaveLength(536);
});

test('sentinelReturns: every combination of the two distances round the two limits', () => {
  const [IN, REJOIN, BETWEEN, LEASH, OUT] = [10, SENTINEL_REJOIN_KM, 29, SENTINEL_LEASH_KM, 30.01];
  const all = [IN, REJOIN, BETWEEN, LEASH, OUT];
  const gives = (was: boolean) => all.map((sentinelKm) => all.map((shipKm) => sentinelReturns(was, sentinelKm, shipKm)));
  const [no, yes] = [false, true];
  // Rows: the Sentinel's distance from its post. Columns: the ship's. In a fight, only both past the leash end it.
  expect(gives(false)).toEqual([
    [no, no, no, no, no],
    [no, no, no, no, no],
    [no, no, no, no, no],
    [no, no, no, no, no],
    [no, no, no, no, yes],
  ]);
  // On its way home, only the ship's distance counts.
  expect(gives(true)).toEqual(all.map(() => [no, no, yes, yes, yes]));
});

test('sentinelHeading: a ship at the same spot still gives a heading', () => {
  expect(sentinelHeading({x: 100, y: 50}, {x: 100, y: 50, vx: 10, vy: 0})).toBe(0);
});

// The flights above fly their own Sentinel. This reads that App.tsx flies its Sentinels the same way,
// that the defense drones go by the same flag, and that a dialog that freezes combat freezes the way home.
test('wiring: App.tsx steers and leashes its Sentinels through these functions, and its drones leave out one on its way home', () => {
  const app = readFileSync(new URL('../App.tsx', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const once = (text: string) => expect(app.split(text).length - 1, text).toBe(1);
  once('const shipFromHomeKm = Math.hypot(p.x - g.homeX, p.y - g.homeY) / PIXELS_PER_KM;');
  once('g.returning = sentinelReturns(g.returning === true, distFromHomeKm, shipFromHomeKm);');
  once('if (g.returning && distFromHomePx > 100 && !isRiftModalActive) {');
  once('const isAggro = !g.returning && (');
  once('steerHeading(g, sentinelHeading(g, p), dt);');
  once('if (g.returning) continue;');
});

const guardians = (page: Page) => page.evaluate(() => (window as any).__DEEP_BELT_PROBE__.riftGuardians() as {name: string; x: number; y: number}[]);
const player = (page: Page) => page.evaluate(() => (window as any).__DEEP_BELT_PROBE__.player() as {x: number; y: number; heading: number; docked: boolean});

test('in the Rift: a ship that leads Sentinel 1 past its leash and stops there sees it go home and stay out of the fight', async ({page}) => {
  test.setTimeout(300_000);
  const post = RIFT_STAGES[0].sentinels[0];
  const sentinel = async () => (await guardians(page)).find((g) => g.name === 'Rift Sentinel 1')!;
  // Into the Rift and to Sentinel 1, as tests/hostile-flight.spec.ts does.
  const problems = await launch(page, {cargoRiftSync: 1, skills: {shieldOp: 5, armorLayering: 5}});
  await flyTo(page, 'Rift Anomaly');
  await expect(async () => {
    await page.keyboard.press('z');
    await expect(page.getByText('STABILIZE CINDER RIFT')).toBeVisible({timeout: 3000});
  }).toPass({timeout: 30_000});
  await page.keyboard.press('Enter');
  await expect(page.getByText('Rift System ·')).toBeVisible({timeout: 30_000});
  await page.keyboard.press('p');
  await expect(page.getByText('Rift Pulse: Stage objectives revealed').first()).toBeVisible();
  await page.getByText('Rift Sentinel 1', {exact: true}).click();
  await page.keyboard.press('q');
  await expect.poll(async () => kmApart(await sentinel(), await player(page)), {timeout: 120_000, intervals: [250]}).toBeLessThan(16);
  await page.keyboard.down('s');
  await page.waitForTimeout(2000);
  await page.keyboard.up('s');
  await expect.poll(async () => kmApart(await sentinel(), await player(page)), {timeout: 60_000}).toBeLessThan(4.5);
  // Straight away from its post, with the Sentinel behind the ship, until it is out past the leash too.
  for (let i = 0; i < 60; i++) {
    const p = await player(page);
    const off = wrap(Math.atan2(p.y - post.y, p.x - post.x) - p.heading);
    if (Math.abs(off) < 0.12) break;
    const key = off > 0 ? 'd' : 'a';
    await page.keyboard.down(key);
    await page.waitForTimeout(Math.max(30, Math.min(200, Math.abs(off) * 150)));
    await page.keyboard.up(key);
  }
  await page.keyboard.down('w');
  await expect.poll(async () => kmApart(await sentinel(), post), {timeout: 60_000, intervals: [50]}).toBeGreaterThan(SENTINEL_LEASH_KM);
  await page.keyboard.up('w');
  const frames = await recordFlight(page, 'riftGuardians', 10, 'Rift Sentinel 1');
  await expect.poll(async () => kmApart(await sentinel(), post), {message: 'km from its post', timeout: 60_000}).toBeLessThan(12);
  const p = await player(page);
  expect(kmApart(p, post), 'the ship stopped past the leash').toBeGreaterThan(SENTINEL_LEASH_KM);
  expect(p.docked, 'the ship was lost').toBe(false);
  // Each time it goes out over the line again is a fight taken up again. The old steering kept crossing it.
  const outside = frames.map((f) => kmApart(f.ships[0], post) > SENTINEL_LEASH_KM);
  expect(outside.filter((out, i) => i > 0 && out && !outside[i - 1]), 'times it came out past its leash again').toHaveLength(0);
  expectClean(problems);
});
