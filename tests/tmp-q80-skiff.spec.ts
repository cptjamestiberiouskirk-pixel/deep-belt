import fs from 'node:fs';
import {expect, test, type Page} from '@playwright/test';
import {enterGame, flyTo, openWithSave, RICH, undock} from './helpers';
import {PIXELS_PER_KM} from '../content/flight';
import {SKIFF} from '../content/hostiles';
import {flightIds, flightStats, recordFlight, STRAIGHT_RAD_S, WINDOW_S, type Frame} from './flight';

// Q80, temporary: never merged. Plays the Skiff case of tests/hostile-flight.spec.ts (line 199) with
// the same save, keys, waits and recorder, and writes every recorded frame to Q80_OUT. It judges
// nothing about reversals: it fails only when a run could not be recorded.

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const skills = (s: Record<string, number>) => ({skills: {mining: 0, laserTuning: 0, lowProfile: 0, gunnery: 0, chargeControl: 0, shieldOp: 0, boosterEfficiency: 0, armorLayering: 0, navigation: 0, cargoTrim: 0, haulerPiloting: 0, industrialPiloting: 0, commandPiloting: 0, refining: 0, droneOperation: 0, exoticPacking: 0, signalAnalysis: 0, signalRecovery: 0, armorMending: 0, ...s}});
const fitting = (fitted: Array<string | null>) => ({fitting: {hangar: {}, fitted, loadouts: {}}});
const BASE = {...RICH, milestoneIndustrialistClaimed: true};
const STURDY = {...skills({shieldOp: 5, armorLayering: 5}), ...fitting(['miner_mk1', 'composite_armor', null, 'light_cannon'])};
const IN_VAEL = {missionIndex: 3, missionStatus: 'completed', hasGatePermit: true, currentSystem: 'Vael', isDocked: true};
const probe = (page: Page, g: string) => page.evaluate((x) => (window as any).__DEEP_BELT_PROBE__[x](), g);
const km = (a: {x: number; y: number}, b: {x: number; y: number}) => Math.hypot(a.x - b.x, a.y - b.y) / PIXELS_PER_KM;

// hostile-flight.spec.ts face(), for the Skiff.
async function face(page: Page, away: boolean) {
  for (let i = 0; i < 60; i++) {
    const [h, p] = [await probe(page, 'skiff'), await probe(page, 'player')];
    const d = wrap(Math.atan2(h.y - p.y, h.x - p.x) + (away ? Math.PI : 0) - p.heading);
    if (Math.abs(d) < 0.12) return;
    const key = d > 0 ? 'd' : 'a';
    await page.keyboard.down(key);
    await page.waitForTimeout(Math.max(30, Math.min(200, Math.abs(d) * 150)));
    await page.keyboard.up(key);
  }
}

/** flightStats' reversal count (tests/flight.ts lines 59 to 66), keeping when each was counted and how fast the turn was. */
function reversalList(frames: Frame[]) {
  const s = frames.map((f) => ({t: f.t / 1000, h: f.ships[0]?.heading})).filter((f) => f.h !== undefined) as {t: number; h: number}[];
  const turns: {t: number; d: number}[] = [];
  for (let i = 1; i < s.length; i++) if (s[i].t - s[i - 1].t > 0) turns.push({t: s[i].t, d: wrap(s[i].h - s[i - 1].h)});
  const windows: {from: number; to: number; rateRadS: number}[] = [];
  const reversals: {from: number; to: number; rateRadS: number}[] = [];
  let last = 0;
  for (let w0 = s.length ? s[0].t : 0, end = s.length ? s[s.length - 1].t : 0; w0 + WINDOW_S <= end; w0 += WINDOW_S) {
    const rateRadS = turns.filter((x) => x.t > w0 && x.t <= w0 + WINDOW_S).reduce((a, x) => a + x.d, 0) / WINDOW_S;
    const w = {from: w0, to: w0 + WINDOW_S, rateRadS};
    windows.push(w);
    const dir = rateRadS > STRAIGHT_RAD_S ? 1 : rateRadS < -STRAIGHT_RAD_S ? -1 : 0;
    if (dir === 0) continue;
    if (last !== 0 && dir !== last) reversals.push(w);
    last = dir;
  }
  return {windows, reversals};
}

test('q80: record the Skiff case', async ({page}) => {
  test.setTimeout(180_000);
  const out = process.env.Q80_OUT;
  if (!out) throw new Error('set Q80_OUT to the file to write');
  await openWithSave(page, {...BASE, ...STURDY, ...IN_VAEL});
  await enterGame(page);
  await undock(page);
  await flyTo(page, 'Gate (Harrow)');
  try {
    await expect.poll(async () => (await probe(page, 'skiff')).shots, {timeout: 60_000}).toBeGreaterThan(0);
  } catch (e) {
    // Where the two are when it never fired (run 04 of the first 24, and tests/skiff.spec.ts line 141 on main).
    for (let i = 0; i < 5; i++) {
      const [s, p] = [await probe(page, 'skiff'), await probe(page, 'player')];
      console.log('Q80NOSHOT', JSON.stringify({km: km(s, p), shipToPostKm: km(p, {x: SKIFF.postX, y: SKIFF.postY}), skiffToPostKm: km(s, {x: SKIFF.postX, y: SKIFF.postY}), skiff: s, ship: {x: p.x, y: p.y, warpState: p.warpState, docked: p.docked, speed: p.speed}}));
      await page.waitForTimeout(1000);
    }
    throw e;
  }
  await expect.poll(async () => km(await probe(page, 'skiff'), await probe(page, 'player')), {timeout: 60_000}).toBeLessThan(10.1);
  await page.waitForTimeout(3000);
  const post = {x: SKIFF.postX, y: SKIFF.postY};
  const phases: Record<string, unknown> = {};
  for (const [phase, sec] of [['orbit', 15], ['close', 8], ['flee', 8]] as const) {
    if (phase !== 'orbit') {
      await page.keyboard.down('s');
      await page.waitForTimeout(1500);
      await page.keyboard.up('s');
      await face(page, phase === 'flee');
      await page.keyboard.down('w');
    }
    const frames = await recordFlight(page, 'skiff', sec);
    if (phase !== 'orbit') await page.keyboard.up('w');
    const ids = flightIds(frames);
    expect(ids, `one Skiff recorded in the ${phase} case`).toHaveLength(1);
    const stats = flightStats(frames, ids[0], PIXELS_PER_KM);
    const {windows, reversals} = reversalList(frames);
    const counted = Math.round(stats.reversalsPerMin * stats.seconds / 60);
    phases[phase] = {
      stats, counted, windows, reversals,
      frames: frames.map((f) => ({
        t: f.t / 1000, skiffX: f.ships[0]?.x, skiffY: f.ships[0]?.y, skiffHeading: f.ships[0]?.heading, shipX: f.px, shipY: f.py,
        shipToSkiffKm: f.ships[0] ? km({x: f.px, y: f.py}, f.ships[0]) : null, shipToPostKm: km({x: f.px, y: f.py}, post),
      })),
    };
    fs.writeFileSync(out, JSON.stringify({leashKm: SKIFF.leashKm, phases, playerAfter: await probe(page, 'player'), skiffAfter: await probe(page, 'skiff')}));
    expect(reversals.length, `the ${phase} case's own count equals flightStats'`).toBe(counted);
  }
});
