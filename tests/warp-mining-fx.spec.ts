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

interface MiningAudioProbe {
  active: boolean;
  minerTier: 1 | 2 | 3;
  fittedLens: 'silicateLens' | 'metallicLens' | 'exoticLens' | null;
  laserFreq: number;
  rockFreq: number;
  mismatch: boolean;
  droneActive: boolean;
  loopCue: string | null;
  startCue: string | null;
  lensCue: string | null;
  mismatchCue: string | null;
  droneCue: string | null;
  lastStopCue: string | null;
  stopCount: number;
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

async function readMiningAudioProbe(page: import('@playwright/test').Page): Promise<MiningAudioProbe> {
  return page.evaluate(() => {
    const probe = (window as unknown as {__DEEP_BELT_PROBE__?: {miningAudio?: () => MiningAudioProbe}}).__DEEP_BELT_PROBE__;
    if (!probe?.miningAudio) throw new Error('missing miningAudio probe');
    return probe.miningAudio();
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
      const ma = await readMiningAudioProbe(page);
      return (
        mv.activeBeam &&
        mv.lastMismatch &&
        ma.active &&
        ma.minerTier === 1 &&
        ma.startCue === 'laser-start' &&
        ma.loopCue === 'laser-loop' &&
        ma.mismatchCue === 'laser-mismatch-loop'
      );
    }, {timeout: 25_000, intervals: [100, 200]})
    .toBe(true);

  // Tune laser in one step to match rock frequency; mismatch clears while rhythmic pulses advance.
  await page.keyboard.press(mistunedFreq < rockFreq ? ']' : '[');
  await tuneLaser(page);
  await expect
    .poll(async () => {
      const mv = await readMiningProbe(page);
      const ma = await readMiningAudioProbe(page);
      return mv.activeBeam && !mv.lastMismatch && ma.mismatchCue === null && mv.lastPulseIndex >= 1;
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

  // Toggling [1] off triggers the pneumatic laser-stop vent cue cleanly.
  await page.keyboard.press('1');
  await expect
    .poll(async () => {
      const ma = await readMiningAudioProbe(page);
      return !ma.active && ma.lastStopCue === 'laser-stop' && ma.stopCount >= 1;
    }, {timeout: 5_000})
    .toBe(true);

  expectClean(problems);
});

test('mining audio: MK3 + Exotic Lens layers heavy & exotic loops, and Extraction Drone activates drone beam cue', async ({page}) => {
  test.setTimeout(90_000);
  const problems = await launch(page, {
    fittedLens: 'exoticLens',
    lensCharges: 20,
    cargoExtractDrone: 1,
    fitting: {
      hangar: {},
      fitted: ['miner_mk3', null, null, null],
      loadouts: {ferrier: ['miner_mk3', null, null, null]},
    },
  });
  await warpTo(page, 'Belt One');
  await expect
    .poll(async () => (await page.evaluate(() => (window as any).__DEEP_BELT_PROBE__.player())).warpState, {timeout: 20_000})
    .toBe('IDLE');

  // Lock nearest asteroid, tune frequency, and start MK3 laser + Exotic Lens.
  await page.keyboard.press('Tab');
  await expect(page.getByText(/Asteroid ·/).first()).toBeVisible();
  await page.keyboard.press('l');
  await expect(page.getByText('Locked').first()).toBeVisible({timeout: 15_000});
  await tuneLaser(page);
  await page.keyboard.press('1');

  await expect
    .poll(async () => {
      const ma = await readMiningAudioProbe(page);
      return (
        ma.active &&
        ma.minerTier === 3 &&
        ma.startCue === 'laser-start-mk3' &&
        ma.loopCue === 'laser-loop-mk3' &&
        ma.lensCue === 'laser-exotic-loop' &&
        ma.mismatchCue === null
      );
    }, {timeout: 25_000, intervals: [150, 250]})
    .toBe(true);

  // Deploy 1 Extraction Drone via Drone Control Bay [B]; verify droneCue activates.
  await expect(async () => {
    await page.keyboard.press('b');
    await expect(page.getByText('DRONE CONTROL BAY')).toBeVisible({timeout: 2_000});
  }).toPass({timeout: 10_000});
  await page.keyboard.press('Enter');
  await expect(page.getByText('Deployed 1 Extraction Drone').first()).toBeVisible();
  await page.keyboard.press('Escape');

  await expect
    .poll(async () => {
      const ma = await readMiningAudioProbe(page);
      return ma.droneActive && ma.droneCue === 'laser-lens-loop';
    }, {timeout: 10_000})
    .toBe(true);

  expectClean(problems);
});
