import {expect, test} from '@playwright/test';
import {expectClean, launch, readSave, tuneLaser, warpTo} from './helpers';

interface WarpProbe {
  heading: number;
  distance: number;
  intensity: number;
  alignProgress: number;
  spoolTotal: number;
  entryAt: number;
  exitAt: number;
  exitIntensity: number;
}

interface MiningProbe {
  turretAngle: number;
  lastPulseIndex: number;
  lastPulseSurge: number;
  lastCycleProgress: number;
  lastMismatch: boolean;
  activeBeam: boolean;
  chunkCount: number;
  vaporCount: number;
}

async function readWarpProbe(page: import('@playwright/test').Page): Promise<WarpProbe> {
  return page.evaluate(() => {
    const probe = (window as unknown as {__DEEP_BELT_PROBE__?: {warpVisuals?: () => WarpProbe}}).__DEEP_BELT_PROBE__;
    if (!probe?.warpVisuals) throw new Error('missing warpVisuals probe');
    return probe.warpVisuals();
  });
}

async function readMiningProbe(page: import('@playwright/test').Page): Promise<MiningProbe> {
  return page.evaluate(() => {
    const probe = (window as unknown as {__DEEP_BELT_PROBE__?: {miningVisuals?: () => MiningProbe}}).__DEEP_BELT_PROBE__;
    if (!probe?.miningVisuals) throw new Error('missing miningVisuals probe');
    return probe.miningVisuals();
  });
}

test('warp: alignment spool builds visual field before jump and tunnel peaks in warp', async ({page}) => {
  const problems = await launch(page);

  await warpTo(page, 'Belt One');

  // During ALIGNING, alignProgress climbs > 0 and pre-warp star elongation starts (> 0).
  await expect
    .poll(async () => {
      const w = await readWarpProbe(page);
      return w.alignProgress > 0.08 && w.intensity > 0;
    }, {timeout: 10_000})
    .toBe(true);

  // During WARPING, intensity surges well past 0.50 even on the short Belt One jump.
  await expect
    .poll(async () => (await readWarpProbe(page)).intensity, {timeout: 15_000})
    .toBeGreaterThan(0.5);

  // After arrival, warp settles back to idle cleanly.
  await expect
    .poll(async () => {
      const p = await page.evaluate(() => (window as any).__DEEP_BELT_PROBE__.player());
      return p.warpState;
    }, {timeout: 20_000})
    .toBe('IDLE');

  expectClean(problems);
});

test('mining: turret tracks rock, mistuned beam flags plasma arc, and yield tractors ore chunks', async ({page}) => {
  test.setTimeout(120_000);
  const problems = await launch(page);
  await warpTo(page, 'Belt One');
  await expect
    .poll(async () => (await page.evaluate(() => (window as any).__DEEP_BELT_PROBE__.player())).warpState, {timeout: 20_000})
    .toBe('IDLE');

  // Select and lock nearest asteroid.
  await page.keyboard.press('Tab');
  await expect(page.getByText(/Asteroid ·/).first()).toBeVisible();
  await page.keyboard.press('l');
  await expect(page.getByText('Locked').first()).toBeVisible({timeout: 15_000});

  // Deliberately set a d = 1 mistuned laser frequency while the laser is off (avoiding d = 2's 5.1s shatter).
  const freqText = await page.innerText('body');
  const m = freqText.match(/FREQ\s+(\d)\s*\/\s*(\d)/);
  expect(m).not.toBeNull();
  let curFreq = Number(m![1]);
  const rockFreq = Number(m![2]);
  const mistunedFreq = rockFreq === 1 ? 2 : rockFreq - 1;
  while (curFreq !== mistunedFreq) {
    await page.keyboard.press(curFreq < mistunedFreq ? ']' : '[');
    curFreq += curFreq < mistunedFreq ? 1 : -1;
  }

  // Engage mining laser [1] (auto-approaches if past 7 km, then fires); poll tightly so strain stays < 3%.
  await page.keyboard.press('1');
  await expect
    .poll(async () => {
      const mv = await readMiningProbe(page);
      return mv.activeBeam && mv.lastMismatch;
    }, {timeout: 25_000, intervals: [100, 200]})
    .toBe(true);

  // Tune laser in one step to match rock frequency; mismatch clears while rhythmic pulses advance.
  await page.keyboard.press(mistunedFreq < rockFreq ? ']' : '[');
  await tuneLaser(page);
  await expect
    .poll(async () => {
      const mv = await readMiningProbe(page);
      return mv.activeBeam && !mv.lastMismatch && mv.lastPulseIndex >= 1;
    }, {timeout: 15_000})
    .toBe(true);

  // Wait for first ore yield and verify tractoring ore chunks spawn toward the ship.
  const startOre = (await readSave(page))?.inventory?.ferrite ?? 0;
  let peakChunks = 0;
  await expect
    .poll(async () => {
      const mv = await readMiningProbe(page);
      if (mv.chunkCount > peakChunks) peakChunks = mv.chunkCount;
      const curOre = (await readSave(page))?.inventory?.ferrite ?? 0;
      return curOre > startOre && peakChunks >= 3;
    }, {timeout: 30_000})
    .toBe(true);

  expectClean(problems);
});
