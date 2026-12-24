import fs from 'node:fs';
import {expect, test} from '@playwright/test';
import {enterGame, openWithSave, RICH, undock, warpTo} from './helpers';
import {PIXELS_PER_KM} from '../content/flight';
import {SKIFF} from '../content/hostiles';

// Temporary, never merged. The start of tests/skiff.spec.ts line 141 and tests/hostile-flight.spec.ts
// line 199: undock at Vael Station and warp to the gate, then sit there. Records the ship and the Skiff
// every frame from before the warp to 20 s after it, one JSON line a run to HANG_OUT. It judges nothing
// about the Skiff: it fails only when a run could not be recorded.

const skills = {skills: {mining: 0, laserTuning: 0, lowProfile: 0, gunnery: 0, chargeControl: 0, shieldOp: 5, boosterEfficiency: 0, armorLayering: 5, navigation: 0, cargoTrim: 0, haulerPiloting: 0, industrialPiloting: 0, commandPiloting: 0, refining: 0, droneOperation: 0, exoticPacking: 0, signalAnalysis: 0, signalRecovery: 0, armorMending: 0}};
const SAVE = {...RICH, milestoneIndustrialistClaimed: true, ...skills, fitting: {hangar: {}, fitted: ['miner_mk1', 'composite_armor', null, 'light_cannon'], loadouts: {}}, missionIndex: 3, missionStatus: 'completed', hasGatePermit: true, currentSystem: 'Vael', isDocked: true};

test('hang: record the arrival at the Vael gate', async ({page}, info) => {
  test.setTimeout(150_000);
  const out = process.env.HANG_OUT;
  if (!out) throw new Error('set HANG_OUT');
  await openWithSave(page, SAVE);
  await enterGame(page);
  await undock(page);
  await page.evaluate(() => {
    const w = window as any;
    w.__hang = [];
    const step = (now: number) => {
      const p = w.__DEEP_BELT_PROBE__.player();
      const s = w.__DEEP_BELT_PROBE__.skiff();
      w.__hang.push([now, p.x, p.y, p.warpState, s.x, s.y, s.heading, s.speed, s.shots, s.isAlive]);
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
  await warpTo(page, 'Gate (Harrow)');
  const state = () => page.evaluate(() => (window as any).__DEEP_BELT_PROBE__.player().warpState as string);
  await expect.poll(state, {timeout: 20_000, intervals: [20]}).toBe('WARPING');
  await expect.poll(state, {timeout: 30_000}).toBe('IDLE');
  await page.waitForTimeout(20_000);
  const raw = await page.evaluate(() => (window as any).__hang as [number, number, number, string, number, number, number, number, number, boolean][]);
  const km = (ax: number, ay: number, bx: number, by: number) => Math.hypot(ax - bx, ay - by) / PIXELS_PER_KM;
  let drop = -1;
  for (let i = 1; i < raw.length; i++) if (raw[i][3] === 'IDLE' && raw[i - 1][3] === 'WARPING') drop = i;
  expect(drop, 'the end of the warp was recorded').toBeGreaterThan(0);
  const t0 = raw[drop][0];
  const frames = raw.map(([t, px, py, warp, sx, sy, heading, speed, shots]) => ({t: Number(((t - t0) / 1000).toFixed(4)), warp, shipX: px, shipY: py, skiffX: sx, skiffY: sy, heading, speed, shots, km: km(px, py, sx, sy), skiffPostKm: km(sx, sy, SKIFF.postX, SKIFF.postY)}));
  const at = (sec: number) => frames.find((f) => f.t >= sec)!;
  const warpStart = frames.find((f) => f.warp === 'WARPING')!;
  const firstShot = frames.find((f) => f.shots > 0);
  const end = frames[frames.length - 1];
  const r = (x: number) => Number(x.toFixed(3));
  const summary = {run: `${process.env.HANG_LABEL ?? ''}-${info.repeatEachIndex}`, fired: end.shots > 0, firstShotSec: firstShot ? r(firstShot.t) : null,
    postKmAtWarpStart: r(warpStart.skiffPostKm), postKmAtDrop: r(at(0).skiffPostKm), kmAtDrop: r(at(0).km), kmAt5: r(at(5).km), kmAtEnd: r(end.km), speedAtEnd: r(end.speed), endSec: r(end.t)};
  console.log('HANGRUN', JSON.stringify(summary));
  // Every frame from 1 s before the warp's end to 6 s after, then every tenth: enough to replay.
  fs.appendFileSync(out, JSON.stringify({summary, frames: frames.filter((f, i) => (f.t >= -6 && f.t <= 6) || i % 10 === 0)}) + '\n');
});
