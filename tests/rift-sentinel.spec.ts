import {readFileSync} from 'node:fs';
import {expect, test, type Page} from '@playwright/test';
import {RIFT_STAGES} from '../constants';
import {PIXELS_PER_KM, SPACE_DRAG} from '../content/flight';
import {RIFT_SENTINEL, standoffTurn, steerHeading} from '../content/hostiles';
import {JAM_RANGE_KM, SENTINEL_LEASH_KM, SENTINEL_LOOK_AHEAD_SEC, SENTINEL_REJOIN_GAP_KM, sentinelGiveUpKm, sentinelHeading, sentinelReturns, stepSentinel, UPLOAD_RANGE_KM, type SentinelScene, type SentinelState} from '../content/rift-sentinel';
import {flightStats, recordFlight, type Frame} from './flight';
import {expectClean, flyTo, launch, targetPanel} from './helpers';

// Q288: "flight: the Rift Sentinel turns smoothly" in tests/hostile-flight.spec.ts allows two turn
// reversals in 8 s and now and then counted three: in 19 of 500 plays on main. The Sentinel saw a
// charging ship too late, and swung back in before it turned away (content/rift-sentinel.ts
// sentinelHeading). A second fault does the same out at 30 km from its post, where it gave up the
// fight and took it up again by turns (sentinelReturns); the 500 plays never got that far. Here the
// same flights are stepped with fixed 1/60 s frames, so each case gives the same result every time.
// The game's Sentinel is flown by its own frame, stepSentinel, which App.tsx calls. The old steering is
// written out on its own beside it, and each test of a fix shows that it fails on that. The last test
// plays the leash in the game.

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

type Sentinel = SentinelState & {returning: boolean};
/** Shield, armor and hull whole, at the post of Sentinel 1 in stage 1, which guards no container past its leash. */
const WHOLE = {stageId: 'stage_1', homeX: POST.x, homeY: POST.y, shield: 40, maxShield: 40, armor: 40, maxArmor: 40, hull: 40, maxHull: 40, fireTimer: 0};
type Ship = {x: number; y: number; vx: number; vy: number; heading: number};
type Steering = {heading: (g: Sentinel, p: Ship) => number; returns: (was: boolean, sentinelKm: number, shipKm: number) => boolean};
const kmApart = (a: {x: number; y: number}, b: {x: number; y: number}) => Math.hypot(a.x - b.x, a.y - b.y) / PIXELS_PER_KM;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const angles = (n: number) => Array.from({length: n}, (_, i) => (i * 2 * Math.PI) / n);

const now: Steering = {heading: sentinelHeading, returns: (was, sentinelKm, shipKm) => sentinelReturns(was, sentinelKm, shipKm, SENTINEL_LEASH_KM)};
/** The steering before Q288 (App.tsx lines 21350 to 21381 at dea074e). */
const before: Steering = {
  heading: (g, p) => Math.atan2(g.y - p.y, g.x - p.x) + Math.PI / 2 + standoffTurn(kmApart(g, p), RIFT_SENTINEL.standoffKm, RIFT_SENTINEL.standoffBandKm),
  returns: (_was, sentinelKm) => sentinelKm > 30,
};

/** One frame of a Sentinel that the ship has provoked: the game's own frame, or a copy of the old one for any other steering. */
function flySentinel(g: Sentinel, p: Ship, steer: Steering) {
  if (steer === now) {
    stepSentinel(g, {ship: p, baseSpeed: TOP, provoked: kmApart(g, p) <= 20, shipInSpace: true, frozen: false}, DT);
    return;
  }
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
  return {x: p.x + Math.cos(bearing) * km * PIXELS_PER_KM, y: p.y + Math.sin(bearing) * km * PIXELS_PER_KM, vx: Math.cos(heading) * CRUISE, vy: Math.sin(heading) * CRUISE, heading, returning: false, ...WHOLE};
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

/**
 * How far, in degrees, the Sentinel turns back in between two turns away from the ship, in the first
 * 3 s: 0 when it turns away once. Runs of the same turn direction are taken whole, and the turn that
 * follows counts from 5 degrees, so that it is the turn away from the charge.
 */
function swingBack(headings: number[]) {
  const legs: number[] = [];
  for (let i = 1; i <= 180; i++) {
    const by = wrap(headings[i] - headings[i - 1]) * 180 / Math.PI;
    if (Math.abs(by) < 0.001) continue;
    if (legs.length > 0 && Math.sign(legs[legs.length - 1]) === Math.sign(by)) legs[legs.length - 1] += by;
    else legs.push(by);
  }
  return Math.max(0, ...legs.filter((by, i) => i > 0 && by > 0 && i + 1 < legs.length && legs[i + 1] < -5));
}

/**
 * 67 charges played on main at dea074e (GitHub run 52356751804, the "close" case of
 * tests/hostile-flight.spec.ts, 500 plays): all 19 that counted three reversals, and every tenth
 * play. Each has the Sentinel's place, heading and turn rate and the ship's place, speed and heading
 * in the second frame, the reversals that play counted, and how far the Sentinel swung back in it.
 */
const RECORDED: {run: string; sentinel: number[]; ship: number[]; reversals: number; swingDeg: number}[] =
  JSON.parse(readFileSync(new URL('./fixtures/rift-sentinel-charges.json', import.meta.url), 'utf8'));

// The Sentinel swung back in every one of these plays, by up to 3.3 degrees. The played test counts it
// only when it is fast enough for long enough inside one of its quarter-second windows, so it went
// over in 19 of the 500.
test('charge: from each recorded play\'s own start the old steering swings back as the game did, and the new one never does', () => {
  const swings = (steer: Steering) => RECORDED.map((play) => {
    const [x, y, heading, rate] = play.sentinel;
    const p: Ship = {x: play.ship[0], y: play.ship[1], vx: play.ship[2], vy: play.ship[3], heading: play.ship[4]};
    const g: Sentinel = {x, y, vx: Math.cos(heading) * CRUISE, vy: Math.sin(heading) * CRUISE, heading: heading - 2 * rate * DT, returning: false, ...WHOLE};
    // Starts it already turning at the recorded rate: a cap this high takes the rate up in one step, and one this low keeps it.
    steerHeading(g, g.heading + rate / 3, DT, 1000);
    steerHeading(g, g.heading, DT, 1e-9);
    const headings = [g.heading];
    for (let i = 1; i <= 180; i++) {
      flyShip(p, 1);
      flySentinel(g, p, steer);
      headings.push(g.heading);
    }
    return swingBack(headings);
  });
  expect(RECORDED).toHaveLength(67);
  expect(RECORDED.filter((play) => play.reversals > LIMIT)).toHaveLength(19);
  const was = swings(before);
  expect(RECORDED.map((play, i) => ({run: play.run, off: Math.abs(was[i] - play.swingDeg)})).filter((c) => c.off > 0.7)).toEqual([]);
  expect(was.filter((deg) => deg > 0)).toHaveLength(67);
  expect(swings(now).filter((deg) => deg > 0)).toEqual([]);
});

// The played test flies an empty Ferrier at its top speed. A loaded hold or Rift decay slows it, and then the old
// steering went over the limit in up to half of the same 648 charges: behind a ship about as fast as the Sentinel
// itself (0.8) it turned too far and back. Per speed: what the old steering does, and what the new one does.
for (const [speed, was, is] of [[0.5, 49, 4], [0.6, 56, 0], [0.7, 63, 0], [0.75, 309, 0], [0.78, 329, 0], [0.8, 346, 0], [0.82, 90, 0], [0.85, 71, 0], [0.9, 28, 0], [1.25, 4, 0], [1.5, 0, 0], [1.725, 0, 0]]) {
  test(`charge: at ${speed} of a Ferrier's top speed the Sentinel goes over the limit in ${is} of 648 flights, not ${was}`, () => {
    const over = (steer: Steering) => CHARGES.filter((c) => sortie(steer, {...c, speed}).reversals > LIMIT).length;
    expect([over(before), over(now)]).toEqual([was, is]);
  });
}

// Looking ahead makes it turn away a little sooner: the ship's nearest approach is 0.19 km farther off
// in the middle flight, between 0.01 km nearer and 0.41 km farther in all of them.
test('charge: the ship\'s nearest approach moves by less than 0.5 km, and not nearer by 0.05 km', () => {
  const moved = CHARGES.map((c) => ({...c, km: sortie(now, c).nearestKm - sortie(before, c).nearestKm}));
  expect(moved.filter((c) => c.km >= 0.5 || c.km <= -0.05)).toEqual([]);
});

// The ship leaves the orbit at full thrust with no braking first, at every angle to the Sentinel. The old
// steering turned about 6 degrees too far after it and back.
test('flee: after a ship that flies straight off from the orbit it goes over the limit from 2 of 360 bearings, not 52', () => {
  const over = (steer: Steering) => angles(360).filter((bearing) => {
    const p: Ship = {...POST, vx: 0, vy: 0, heading: 0};
    const g = orbiting(p, bearing);
    for (let i = 0; i < 300; i++) flySentinel(g, p, steer);
    const frames = [frame(0, g, p)];
    for (let i = 1; i <= 480; i++) {
      flyShip(p, 1);
      flySentinel(g, p, steer);
      frames.push(frame(i, g, p));
    }
    return reversalsOf(frames) > LIMIT;
  }).length;
  expect([over(before), over(now)]).toEqual([52, 2]);
});

test('orbit: a parked ship is circled at the same distance as before, from every bearing, heading and distance it starts at', () => {
  const wrong: string[] = [];
  let cases = 0;
  for (const bearing of angles(8)) for (const facing of angles(8)) for (const km of [0.5, 2, 3.5, 4, 4.5, 6, 9, 12, 19]) {
    cases++;
    const fly = (steer: Steering) => {
      const p: Ship = {...POST, vx: 0, vy: 0, heading: 0};
      const g: Sentinel = {...orbiting(p, bearing, km), heading: facing};
      const apart: number[] = [];
      for (let i = 0; i < 2400; i++) {
        flySentinel(g, p, steer);
        apart.push(kmApart(g, p));
      }
      return apart;
    };
    const [was, is] = [fly(before), fly(now)];
    const where = `from ${km} km at ${bearing.toFixed(2)}, facing ${facing.toFixed(2)}`;
    // On its way in it may take another path. From 30 s on it is on the same orbit.
    if (is.some((x, i) => i >= 1800 && Math.abs(x - was[i]) > 0.001)) wrong.push(`${where}: another orbit`);
    if (Math.abs(is[2399] - RIFT_SENTINEL.standoffKm) > 0.05) wrong.push(`${where}: ends ${is[2399].toFixed(3)} km off`);
  }
  expect(cases).toBe(576);
  expect(wrong).toEqual([]);
});

// A Sentinel fires while the ship is within 7 km, and a ship that flees from it gets out of that range after
// about 4.3 s of the played test's 8. The same look-ahead for a ship that moves off as for one that comes nearer
// kept the ship in range over a second longer: in the game it lost 17.8 health in place of 12.1 (500 plays each).
test('flee: after a charge, a ship that turns and flies off is out of the Sentinel\'s range within 0.2 s of when it was before', () => {
  const inRangeSec = (steer: Steering) => {
    let [sum, cases] = [0, 0];
    for (const facing of angles(24)) for (const backSec of [1, 1.5, 2]) for (const pauseSec of [0, 0.2, 0.4, 0.6]) {
      const p: Ship = {x: POST.x - 10 * PIXELS_PER_KM, y: POST.y, vx: 0, vy: 0, heading: 0};
      const g = orbiting(p, 0);
      const run = (seconds: number, thrust: number) => {
        let within = 0;
        for (let i = 1; i <= Math.round(seconds / DT); i++) {
          flyShip(p, thrust);
          flySentinel(g, p, steer);
          if (kmApart(g, p) <= RIFT_SENTINEL.fireRangeKm) within += DT;
        }
        return within;
      };
      const turn = (away: boolean) => {
        for (let i = 0; i < 180; i++) {
          const off = wrap(Math.atan2(g.y - p.y, g.x - p.x) + (away ? Math.PI : 0) - p.heading);
          if (Math.abs(off) < 0.12) break;
          p.heading += Math.sign(off) * SHIP_TURN * DT;
          run(DT, 0);
        }
        run(pauseSec, 0);
      };
      run(2, 0);
      p.heading = Math.atan2(g.y - p.y, g.x - p.x) + facing;
      run(backSec, -1);
      turn(false);
      run(8, 1);
      run(1.5, -1);
      turn(true);
      sum += run(8, 1);
      cases++;
    }
    expect(cases).toBe(288);
    return sum / cases;
  };
  const sameBothWays: Steering = {...now, heading: (g, p) => {
    const soon = {...g, x: g.x - p.vx * SENTINEL_LOOK_AHEAD_SEC, y: g.y - p.vy * SENTINEL_LOOK_AHEAD_SEC};
    return Math.atan2(g.y - p.y, g.x - p.x) + Math.PI / 2 + standoffTurn(kmApart(soon, p), RIFT_SENTINEL.standoffKm, RIFT_SENTINEL.standoffBandKm);
  }};
  const was = inRangeSec(before);
  expect(Math.abs(inRangeSec(now) - was)).toBeLessThan(0.2);
  // The check does see it: over a second longer with the same look-ahead both ways.
  expect(inRangeSec(sameBothWays) - was).toBeGreaterThan(1);
});

// A player often taps the thrust, and the Sentinel sways a little with each tap. With the ship's speed in its
// steering it answers sooner: here is how far its heading goes from its own mean over one tap and pause.
test('taps: near a ship that taps its thrust the Sentinel sways by at most half a degree more than before', () => {
  const sway = (steer: Steering, tapSec: number, bearing: number) => {
    const p: Ship = {...POST, vx: 0, vy: 0, heading: 0};
    const g = orbiting(p, bearing);
    const headings = [g.heading];
    const period = Math.round(tapSec * 2 / DT);
    for (let i = 0; i < 720; i++) {
      flyShip(p, i % period < period / 2 ? 1 : 0);
      flySentinel(g, p, steer);
      headings.push(headings[i] + wrap(g.heading - headings[i]));
    }
    expect(g.returning, 'still in the fight').toBe(false);
    let most = 0;
    for (let i = 240; i + period < headings.length; i++) {
      const mean = headings.slice(i, i + period).reduce((a, b) => a + b, 0) / period;
      most = Math.max(most, Math.abs(headings[i + period / 2] - mean) * 180 / Math.PI);
    }
    return most;
  };
  const more = [0.1, 0.2, 0.3, 0.5].map((tapSec) => {
    const by = angles(16).map((bearing) => sway(now, tapSec, bearing) - sway(before, tapSec, bearing));
    return {tapSec, deg: by.reduce((a, b) => a + b, 0) / by.length};
  });
  expect(more.filter((x) => x.deg > 0.5)).toEqual([]);
});

// The first version of the look-ahead took in the Sentinel's own speed for as long as the ship's, 0.2 s. No
// reversal count saw what that did, because it is over in a frame: the turn rate went up and down by turns,
// in up to 1,092 of these 1,200 frames.
test('steady: near a ship on the move its turn rate doesn\'t shake from frame to frame', () => {
  const ownSpeedToo: Steering = {...now, heading: (g, p) => {
    const [dx, dy, px] = [g.x - p.x, g.y - p.y, kmApart(g, p) * PIXELS_PER_KM];
    return Math.atan2(dy, dx) + Math.PI / 2 + standoffTurn(kmApart(g, p) - (((p.vx - g.vx) * dx + (p.vy - g.vy) * dy) / px) * 0.2 / PIXELS_PER_KM, RIFT_SENTINEL.standoffKm, RIFT_SENTINEL.standoffBandKm);
  }};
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
  // The check does see it: with 0.2 s of its own speed in it, 63 of the same 96 flights shake.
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
    if (shipOut ? shipKm <= SENTINEL_LEASH_KM - SENTINEL_REJOIN_GAP_KM : shipKm > SENTINEL_LEASH_KM) {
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

// Every post and every data container of its stage. A Sentinel that followed the ship to one of the four guarded
// containers jammed the upload there for the whole of 60 s on main at dea074e, and none was done; at the others
// uploads got done, c2b's among them (36 flights a pair in App.tsx's own code). With one leash of 30 km for the
// ship as well, the jammed share fell to 15 to 18% at the three past the leash.
const GUARDS: Record<string, {post: number; container: string}[]> = {
  stage_1: [{post: 1, container: 'c1b'}],
  stage_2: [{post: 0, container: 'c2a'}],
  stage_3: [{post: 0, container: 'c3a'}, {post: 1, container: 'c3b'}],
};
/** Where post `i` of a stage is to give up, from that table: past the containers it guards and the range to upload from them. */
const givesUpAtKm = (stage: (typeof RIFT_STAGES)[number], i: number) => Math.max(SENTINEL_LEASH_KM, ...GUARDS[stage.id].filter((g) => g.post === i)
  .map((g) => kmApart(stage.caches.find((c) => c.id === g.container)!, stage.sentinels[i]) + UPLOAD_RANGE_KM));

// The ship leads the Sentinel straight out from 20 km off its post, with it anywhere on its orbit, and stops: at once, or by
// letting go of the thrust, when it drifts on for about 0.7 km. Every stop is watched for 20 s from then on.
test('leash: round a ship that stops and stays put it gives up at most once and never takes the fight up again, at every post', () => {
  const stops = (steer: Steering, stageId: string, post: {x: number; y: number}, km: number) => angles(8).flatMap((out) => angles(4).flatMap((bearing) => [true, false].map((atOnce) => {
    // The old steering is written for one post, so the flight is moved to POST for both. The stage still says how far this post guards.
    const p: Ship = {x: POST.x + Math.cos(out) * 1000, y: POST.y + Math.sin(out) * 1000, vx: 0, vy: 0, heading: out};
    const g: Sentinel = {...orbiting(p, bearing), stageId, homeX: post.x, homeY: post.y, shield: 39};
    const [dx, dy] = [post.x - POST.x, post.y - POST.y];
    const fly = (thrust: number) => {
      if (thrust > 0 || !atOnce) flyShip(p, thrust);
      if (steer === now) {
        [g.x, g.y, p.x, p.y] = [g.x + dx, g.y + dy, p.x + dx, p.y + dy];
        flySentinel(g, p, steer);
        [g.x, g.y, p.x, p.y] = [g.x - dx, g.y - dy, p.x - dx, p.y - dy];
      } else flySentinel(g, p, steer);
    };
    while (kmApart(p, POST) < km) fly(1);
    if (atOnce) [p.vx, p.vy] = [0, 0];
    let [gaveUp, tookUp, was] = [0, 0, false];
    for (let i = 0; i < 1200; i++) {
      fly(0);
      if (g.returning && !was) gaveUp++;
      if (!g.returning && was) tookUp++;
      was = g.returning;
    }
    return {gaveUp, tookUp, restsKm: kmApart(p, POST), returning: g.returning};
  })));
  let cases = 0;
  const distances = new Set<number>();
  for (const stage of RIFT_STAGES) for (const [i, post] of stage.sentinels.entries()) {
    const limit = givesUpAtKm(stage, i);
    // 30, 31 and 32 km, and round the distance at which this post gives up.
    for (const km of [30, 31, 32, limit - 1, limit - 0.1, limit + 0.1, limit + 1, limit + 2]) {
      const what = `${stage.id}, post ${i + 1}, stopped ${km.toFixed(1)} km out`;
      const is = stops(now, stage.id, post, km);
      cases += is.length;
      // Past the distance it gives up once and goes home. Inside it, it goes on circling the ship.
      expect(is.map((r) => [r.gaveUp, r.tookUp, r.returning]), what).toEqual(is.map((r) => (r.restsKm > limit ? [1, 0, true] : [0, 0, false])));
      if (km >= 30) distances.add(km);
    }
  }
  expect(cases).toBe(8 * 8 * 64);
  // The old rule knew no guarded containers, so one post stands for all: it gave up and fought again in every stop from 30 km on.
  for (const km of distances) for (const r of stops(before, 'stage_1', POST, km)) expect(Math.min(r.gaveUp - 1, r.tookUp), `stopped ${km.toFixed(1)} km out, before`).toBeGreaterThan(0);
});

test('sentinelReturns: every combination of the two distances round the limits, for every place it can give up at', () => {
  const [no, yes] = [false, true];
  for (const giveUp of [SENTINEL_LEASH_KM, 34.6, 35.9]) {
    // Each distance is well inside, at the rejoin limit, between, at the limit, and just past it.
    const ship = [10, giveUp - SENTINEL_REJOIN_GAP_KM, giveUp - 1, giveUp, giveUp + 0.01];
    const own = [10, 28, 29, SENTINEL_LEASH_KM, SENTINEL_LEASH_KM + 0.01];
    const gives = (was: boolean) => own.map((sentinelKm) => ship.map((shipKm) => sentinelReturns(was, sentinelKm, shipKm, giveUp)));
    // Rows: the Sentinel's distance from its post. Columns: the ship's. In a fight, only both past their limits end it.
    expect(gives(false), `gives up at ${giveUp} km`).toEqual([
      [no, no, no, no, no],
      [no, no, no, no, no],
      [no, no, no, no, no],
      [no, no, no, no, no],
      [no, no, no, no, yes],
    ]);
    // On its way home, only the ship's distance counts.
    expect(gives(true), `gives up at ${giveUp} km`).toEqual(own.map(() => [no, no, yes, yes, yes]));
  }
});

test('guard: a post gives up only past the containers it guards and the range to upload from them', () => {
  const posts = RIFT_STAGES.flatMap((stage) => stage.sentinels.map((post, i) => ({stage, post, i})));
  expect(posts).toHaveLength(8);
  for (const {stage, post, i} of posts) {
    expect(sentinelGiveUpKm(stage.id, post), `${stage.id}, post ${i + 1}`).toBe(givesUpAtKm(stage, i));
  }
  expect(posts.filter(({stage, post}) => sentinelGiveUpKm(stage.id, post) > SENTINEL_LEASH_KM)).toHaveLength(3);
});

test('guard: from anywhere in upload range a Sentinel jams the whole upload at the containers its post guards', () => {
  // `returns` is the rule to try: the game's, or the one before it, with 30 km for the ship too.
  const free = (oneLeash: boolean) => {
    const list: string[] = [];
    let cases = 0;
    for (const stage of RIFT_STAGES) for (const {post: i, container} of GUARDS[stage.id]) {
      const [post, at] = [stage.sentinels[i], stage.caches.find((c) => c.id === container)!];
      for (const [offKm, way] of [[0, 0], ...angles(8).map((a) => [UPLOAD_RANGE_KM, a])]) for (const bearing of angles(8)) {
        cases++;
        const p: Ship = {x: at.x + Math.cos(way) * offKm * PIXELS_PER_KM, y: at.y + Math.sin(way) * offKm * PIXELS_PER_KM, vx: 0, vy: 0, heading: 0};
        // A stage with no containers gives up at the leash.
        const g: Sentinel = {...orbiting(p, bearing), stageId: oneLeash ? 'none' : stage.id, homeX: post.x, homeY: post.y};
        let clear = 0;
        for (let f = 0; f < 3600; f++) {
          stepSentinel(g, {ship: p, baseSpeed: TOP, provoked: false, shipInSpace: true, frozen: false}, DT);
          if (kmApart(g, p) > JAM_RANGE_KM) clear += DT;
        }
        if (clear > 0) list.push(`${container}, ${offKm} km off at ${way.toFixed(2)}, from ${bearing.toFixed(2)}: ${clear.toFixed(1)} s clear`);
      }
    }
    expect(cases).toBe(288);
    return list;
  };
  expect(free(false)).toEqual([]);
  // With one leash, c1b's flights stay jammed and nearly all of the other three containers' come clear.
  expect(free(true).length).toBeGreaterThan(200);
});

const scene = (ship: Ship, more: Partial<SentinelScene> = {}): SentinelScene => ({ship, baseSpeed: TOP, provoked: false, shipInSpace: true, frozen: false, ...more});
const shipAt = (km: number, vx = 0, vy = 0): Ship => ({x: POST.x + km * PIXELS_PER_KM, y: POST.y, vx, vy, heading: 0});
const speedOf = (g: Sentinel) => Math.hypot(g.vx, g.vy);

test('frame: it fights exactly when the ship is in space, no dialog is open, it has not given up, and the ship is near, provokes it or has damaged it', () => {
  let cases = 0;
  for (const near of [true, false]) for (const damaged of ['', 'shield', 'armor', 'hull'] as const) for (const provoked of [true, false]) for (const shipInSpace of [true, false]) for (const frozen of [true, false]) for (const gaveUp of [true, false]) {
    cases++;
    // 5 km from its post. One that gave up has the ship 29 km from the post, one in a fight 12 or 12.1 km from itself.
    const g: Sentinel = {...orbiting(shipAt(5), 0, 0), returning: gaveUp};
    if (damaged) g[damaged] = 39;
    const p = shipAt(gaveUp ? 29 : 5 + (near ? 12 : 12.1));
    const [x, y, heading] = [g.x, g.y, g.heading];
    g.fireTimer = 1;
    stepSentinel(g, scene(p, {provoked, shipInSpace, frozen}), DT);
    const what = JSON.stringify({near, damaged, provoked, shipInSpace, frozen, gaveUp});
    const fights = shipInSpace && !frozen && !gaveUp && (near || damaged !== '' || provoked);
    // Out of a fight its next bolt starts anew; past fire range in one it keeps what it has.
    expect(g.fireTimer, `${what}: bolt timer`).toBe(fights ? 1 : 0);
    if (frozen) expect([g.x, g.y, g.heading], `${what}: place`).toEqual([x, y, heading]);
    else expect(Math.hypot(g.x - x, g.y - y), `${what}: moves`).toBeGreaterThan(0);
    // Only on the way home after giving up does it repair itself: 40 a second of each.
    if (damaged) expect(g[damaged], `${what}: repair`).toBeCloseTo(gaveUp && !frozen ? 39 + 40 * DT : 39, 9);
    expect(Math.max(g.shield, g.armor, g.hull), what).toBe(40);
  }
  expect(cases).toBe(128);
});

test('frame: on its way home it flies at its full speed, repairs shield, armor and hull in a second, and holds its fire until a new fight', () => {
  const p = shipAt(40);
  const g: Sentinel = {...orbiting(shipAt(26), 0), shield: 0, armor: 5, hull: 1, fireTimer: 2.4};
  g.x = POST.x + 30.1 * PIXELS_PER_KM;
  let bolts = 0;
  const seen: number[] = [];
  for (let i = 1; i <= 600; i++) {
    const [x, y] = [g.x, g.y];
    if (stepSentinel(g, scene(p), DT)) bolts++;
    seen.push(Math.hypot(g.x - x, g.y - y) / DT);
    if (i === 30) expect([g.shield, g.armor, g.hull].map((v) => Math.round(v * 1e6) / 1e6)).toEqual([20, 25, 21]);
    if (i === 61) expect([g.shield, g.armor, g.hull]).toEqual([40, 40, 40]);
  }
  expect(g.returning).toBe(true);
  expect(bolts).toBe(0);
  expect(Math.min(...seen)).toBeCloseTo(CRUISE, 6);
  expect(Math.max(...seen)).toBeCloseTo(CRUISE, 6);
  // The ship comes right up to it: its first bolt comes a whole cycle later, not from the timer it had.
  const back = {...shipAt(0), x: g.x + 100, y: g.y};
  let first = 0;
  for (let i = 1; i <= 300 && first === 0; i++) if (stepSentinel(g, scene(back), DT)) first = i * DT;
  expect(first).toBeCloseTo(RIFT_SENTINEL.fireCycleSec, 1);
});

test('frame: it fires a bolt every cycle within its range, ahead of a moving ship, and is ready half a second after coming back into range', () => {
  const p = shipAt(0);
  const g = orbiting(p, 0);
  const at: number[] = [];
  for (let i = 1; i <= 1200; i++) if (stepSentinel(g, scene(p), DT)) at.push(i * DT);
  expect(at).toHaveLength(7);
  // A cycle, and up to one frame more.
  at.forEach((t, i) => {
    const gap = t - (at[i - 1] ?? 0) - RIFT_SENTINEL.fireCycleSec;
    expect(gap, `bolt ${i + 1}`).toBeGreaterThan(-1e-6);
    expect(gap, `bolt ${i + 1}`).toBeLessThan(DT + 1e-6);
  });
  for (const bearing of angles(8)) for (const course of angles(8)) {
    const moving: Ship = {...POST, vx: Math.cos(course) * TOP, vy: Math.sin(course) * TOP, heading: course};
    const s: Sentinel = {...orbiting(moving, bearing), fireTimer: RIFT_SENTINEL.fireCycleSec};
    const px = Math.hypot(moving.x - s.x, moving.y - s.y);
    const bolt = stepSentinel(s, scene(moving), DT)!;
    expect(Math.hypot(bolt.vx, bolt.vy)).toBeCloseTo(700, 6);
    expect(Math.hypot(bolt.x - s.x, bolt.y - s.y)).toBeCloseTo(18, 6);
    // The bolt's line goes through where the ship is after 0.8 of the bolt's flight.
    const [tx, ty] = [moving.x + moving.vx * px / 700 * 0.8 - bolt.x, moving.y + moving.vy * px / 700 * 0.8 - bolt.y];
    expect(Math.abs(bolt.vx * ty - bolt.vy * tx) / 700, `from ${bearing.toFixed(2)}, course ${course.toFixed(2)}`).toBeLessThan(1e-6);
    expect(bolt.vx * tx + bolt.vy * ty).toBeGreaterThan(0);
  }
  // Out of range at 7.5 km with a full timer: it goes back to 2 s, and it fires 0.5 s after it is in range.
  const far: Sentinel = {...orbiting(p, 0, 7.5), fireTimer: 2.45};
  expect(stepSentinel(far, scene(p), DT)).toBeNull();
  expect(far.fireTimer).toBe(2);
  let ready = 0;
  const near: Ship = {...p, x: far.x + 150, y: far.y};
  for (let i = 1; i <= 120 && ready === 0; i++) if (stepSentinel(far, scene(near), DT)) ready = i * DT;
  expect(ready).toBeCloseTo(0.5, 1);
});

test('frame: its speed never jumps on the way home, and it comes to rest at its post', () => {
  const list: string[] = [];
  let cases = 0;
  for (const gaveUp of [true, false]) for (const fromKm of [1, 2.1, 2.5, 3, 5, 10, 30]) for (const facing of angles(8)) for (const speed of [0, 0.5, 1]) {
    cases++;
    const g: Sentinel = {...orbiting(shipAt(fromKm), 0, 0), heading: facing, returning: gaveUp};
    [g.vx, g.vy] = [Math.cos(facing) * CRUISE * speed, Math.sin(facing) * CRUISE * speed];
    const p = shipAt(60);
    let [was, jump, bent] = [speedOf(g), 0, 0];
    for (let i = 0; i < 4800; i++) {
      const [x, y] = [g.x, g.y];
      stepSentinel(g, scene(p), DT);
      const is = Math.hypot(g.x - x, g.y - y) / DT;
      jump = Math.max(jump, Math.abs(is - was));
      bent = Math.max(bent, Math.abs(is - speedOf(g)));
      was = is;
    }
    const what = `${gaveUp ? 'gave up' : 'idle'}, ${fromKm} km out, facing ${facing.toFixed(2)}, speed x${speed}`;
    // At most its cruise speed in a second, and the speed it reports is the one it flies.
    if (jump > CRUISE * DT * 1.01 || bent > 1e-6) list.push(`${what}: jumps by ${jump.toFixed(1)} px/s`);
    if (was > 0.01 || kmApart(g, POST) > 2.01) list.push(`${what}: ends ${kmApart(g, POST).toFixed(2)} km from its post at ${was.toFixed(2)} px/s`);
  }
  expect(cases).toBe(336);
  expect(list).toEqual([]);
});

test('sentinelHeading: a ship at the same spot still gives a heading', () => {
  expect(sentinelHeading({x: 100, y: 50, vx: 0, vy: 70}, {x: 100, y: 50, vx: 10, vy: 0})).toBe(0);
});

// The flights above run stepSentinel. This reads that App.tsx flies its Sentinels with it and with nothing else,
// that it fires the bolt it returns, that uploads go by the same two ranges, and that the defense drones go by the same flag.
test('wiring: App.tsx flies its Sentinels with stepSentinel alone, and its drones leave out one on its way home', () => {
  const app = readFileSync(new URL('../App.tsx', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const once = (text: string) => expect(app.split(text).length - 1, text).toBe(1);
  once("const bolt = stepSentinel(g, {ship: p, baseSpeed: hostileBaseSpeed(), provoked: isProvoked, shipInSpace: !isDocked && p.warpState === 'IDLE', frozen: isRiftModalActive}, dt);");
  // The Sentinel's whole branch of the guardian loop: nothing in it moves, turns or repairs one.
  const branch = app.split("if (g.kind === 'sentinel') {")[1].split("} else if (g.kind === 'warden') {")[0];
  expect(branch.match(/\bg\.\w+\s*[-+*]?=[^=]|steerHeading|returning/g)).toBeNull();
  expect(branch).toContain('...bolt,');
  expect(branch).toContain('damage: RIFT_SENTINEL.boltDamage,');
  expect(app.split('<= JAM_RANGE_KM * PIXELS_PER_KM').length - 1).toBe(2);
  expect(app.split('distPx > UPLOAD_RANGE_KM * PIXELS_PER_KM').length - 1).toBe(2);
  once('if (g.returning) continue;');
});

const guardians = (page: Page) => page.evaluate(() => (window as any).__DEEP_BELT_PROBE__.riftGuardians() as {name: string; x: number; y: number; shield: number; armor: number; hull: number}[]);
const player = (page: Page) => page.evaluate(() => (window as any).__DEEP_BELT_PROBE__.player() as {x: number; y: number; heading: number; docked: boolean; cannonActive: boolean});

test('in the Rift: a ship that leads Sentinel 1 past its leash and stops there sees it go home, heal and stay out of the fight', async ({page}) => {
  test.setTimeout(300_000);
  const post = RIFT_STAGES[0].sentinels[0];
  const sentinel = async () => (await guardians(page)).find((g) => g.name === 'Rift Sentinel 1')!;
  const health = async () => { const g = await sentinel(); return g.shield + g.armor + g.hull; };
  // Into the Rift and to Sentinel 1, as tests/hostile-flight.spec.ts does.
  const problems = await launch(page, {cargoRiftSync: 1, skills: {shieldOp: 5, armorLayering: 5}, fitting: {hangar: {}, fitted: ['miner_mk1', 'composite_armor', null, 'light_cannon'], loadouts: {}}});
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
  // A few hits, so that the way home has something to heal.
  await expect(async () => {
    await page.keyboard.press('l');
    await expect.poll(() => targetPanel(page), {timeout: 3000}).toMatch(/Locked/);
  }).toPass({timeout: 90_000});
  const whole = await health();
  await page.keyboard.press('2');
  await expect.poll(health, {message: 'its health under fire', timeout: 60_000, intervals: [50]}).toBeLessThan(whole);
  await page.keyboard.press('2');
  await expect.poll(async () => (await player(page)).cannonActive).toBe(false);
  expect(await health(), 'its health before the flight out').toBeLessThan(whole);
  // Straight away from its post, and stop past the leash. The Sentinel circles the ship 4 km off, so it may be out
  // past the leash before the ship is: only the ship's own place says when to stop. With the ship short of 30 km
  // it would be right to go on fighting.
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
  await expect.poll(async () => kmApart(await player(page), post), {timeout: 60_000, intervals: [50]}).toBeGreaterThan(SENTINEL_LEASH_KM + 1);
  await page.keyboard.up('w');
  const frames = await recordFlight(page, 'riftGuardians', 10, 'Rift Sentinel 1');
  await expect.poll(async () => kmApart(await sentinel(), post), {message: 'km from its post', timeout: 60_000}).toBeLessThan(12);
  expect(await health(), 'its health on the way home').toBe(whole);
  const p = await player(page);
  expect(kmApart(p, post), 'the ship stopped past the leash').toBeGreaterThan(SENTINEL_LEASH_KM);
  expect(p.docked, 'the ship was lost').toBe(false);
  // It goes out over the line once at most. Each time after that is a fight taken up again: the old steering kept crossing it.
  const outside = frames.map((f) => kmApart(f.ships[0], post) > SENTINEL_LEASH_KM);
  expect(outside.filter((out, i) => i > 0 && out && !outside[i - 1]).length, 'times it came out past its leash').toBeLessThanOrEqual(1);
  expectClean(problems);
});
