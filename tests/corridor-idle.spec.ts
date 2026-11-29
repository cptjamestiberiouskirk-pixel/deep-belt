import {expect, test} from '@playwright/test';
import {selectCorridorIdleFrame} from '../SpriteRenderer';
import {enterGame, expectClean, openFresh, openWithSave, RICH, watch} from './helpers';

test('corridor idle scheduler covers blinks, glances and cel-shaded gestures per actor', () => {
  const sample = (actor: 'vance' | 'captain' | 'osk' | 'lin', total: number, spanSec: number) => {
    const seen = new Set<number>();
    for (let ms = 0; ms <= spanSec * 1000; ms += 50) {
      seen.add(selectCorridorIdleFrame(actor, ms / 1000, total, false));
    }
    return [...seen].sort((a, b) => a - b);
  };

  expect(sample('vance', 7, 23)).toEqual([0, 1, 2, 3, 4, 5, 6]);
  expect(sample('vance', 10, 35)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  expect(sample('captain', 4, 20)).toEqual([0, 1, 2, 3]);
  expect(sample('osk', 3, 13)).toEqual([0, 1, 2]);
  expect(sample('lin', 3, 15)).toEqual([0, 1, 2]);
});

test('docked corridor characters keep their boots planted while upper bodies breathe and gesture', async ({page}) => {
  const problems = watch(page);
  await openFresh(page);
  await enterGame(page);
  await expect(page.getByText('Docked · safe')).toBeVisible();

  // 1. Verify across a full 23s idle sweep for all 4 corridor actors on an isolated canvas
  // that lower legs & boots have 0-pixel movement while upper bodies breathe & gesture.
  const isolated = await page.evaluate(async () => {
    const urls: Array<['vance' | 'captain' | 'osk' | 'lin', string]> = [
      ['vance', 'assets/images/dock_officer_idle.png'],
      ['captain', 'assets/images/player_captain_idle.png'],
      ['osk', 'assets/images/mission_agent_osk_idle.png'],
      ['lin', 'assets/images/dock_officer_teal.png'],
    ];

    const c = document.createElement('canvas');
    c.width = 300;
    c.height = 260;
    const ctx = c.getContext('2d')!;
    const floorY = 230;
    const centerX = 150;

    const hashPatch = (x: number, y: number, w: number, h: number) => {
      const d = ctx.getImageData(x, y, w, h).data;
      let h1 = 2166136261;
      for (let i = 0; i < d.length; i++) {
        h1 ^= d[i];
        h1 = Math.imul(h1, 16777619);
      }
      return h1 >>> 0;
    };

    const results: Record<string, {footHashes: number; torsoHashes: number; bootAlphaAtFloor: number}> = {};

    // Re-implement exact draw check via dynamically imported module or live corridor canvas
    for (const [actor, src] of urls) {
      const img = new Image();
      img.src = src;
      await img.decode();
      const footSet = new Set<number>();
      const torsoSet = new Set<number>();
      let bootAlphaAtFloor = 0;

      // Sweep 350 instants across 35 seconds of breathing + blinks + gestures (covering all 10 Vance frames)
      for (let step = 0; step < 350; step++) {
        const t = step * 0.1;
        ctx.clearRect(0, 0, c.width, c.height);
        (window as any).__DEEP_BELT_PROBE__.drawCorridorPreview(ctx, img, centerX, floorY, actor, t);

        if (step === 0) {
          // Confirm opaque boot pixels sit directly on floorY (not floating above)
          const bootBand = ctx.getImageData(centerX - 45, floorY - 6, 90, 9).data;
          for (let i = 3; i < bootBand.length; i += 4) {
            if (bootBand[i] > 180) bootAlphaAtFloor++;
          }
        }
        // Lower shin & boot region (y = floorY - 36 .. floorY + 6)
        footSet.add(hashPatch(centerX - 50, floorY - 36, 100, 42));
        // Upper torso, arms & head region (y = floorY - 195 .. floorY - 90)
        torsoSet.add(hashPatch(centerX - 70, floorY - 195, 140, 105));
      }

      results[actor] = {
        footHashes: footSet.size,
        torsoHashes: torsoSet.size,
        bootAlphaAtFloor,
      };
    }
    return results;
  });

  for (const actor of ['vance', 'captain', 'osk', 'lin'] as const) {
    expect(isolated[actor].bootAlphaAtFloor, `${actor} boots anchored on floorY`).toBeGreaterThan(80);
    expect(isolated[actor].footHashes, `${actor} boots never bob or drift across 23s`).toBe(1);
    expect(isolated[actor].torsoHashes, `${actor} upper body breathes and gestures`).toBeGreaterThan(20);
  }

  // 2. Also verify Vance's boots on the live game canvas never move over real frames,
  // and walking resets the Captain's idle cycle cleanly when stopping.
  const liveVanceFootVariants = await page.evaluate(async () => {
    const probe = (window as any).__DEEP_BELT_PROBE__;
    const canvas = document.querySelector('canvas')!;
    const ctx = canvas.getContext('2d')!;
    const seen = new Set<number>();
    for (let i = 0; i < 30; i++) {
      await new Promise((r) => requestAnimationFrame(r));
      const c = probe.corridor();
      const d = ctx.getImageData(Math.round(c.vanceX - 28), c.floorY - 26, 56, 28).data;
      let h = 2166136261;
      for (let j = 0; j < d.length; j++) {
        h ^= d[j];
        h = Math.imul(h, 16777619);
      }
      seen.add(h >>> 0);
    }
    return seen.size;
  });
  expect(liveVanceFootVariants).toBe(1);

  await page.keyboard.down('d');
  await expect.poll(async () => (await page.evaluate(() => (window as any).__DEEP_BELT_PROBE__.corridor())).isWalking).toBe(true);
  await page.keyboard.up('d');
  await expect.poll(async () => (await page.evaluate(() => (window as any).__DEEP_BELT_PROBE__.corridor())).isWalking).toBe(false);
  const afterWalk = await page.evaluate(() => (window as any).__DEEP_BELT_PROBE__.corridor());
  expect(afterWalk.captainFrame).toBe(0);

  // 3. Verify Vance walks autonomously when fatigued, yawns, and sits down on the crew bench (x = 380).
  await page.evaluate(() => (window as any).__DEEP_BELT_PROBE__.fastForwardVance(20));
  await expect.poll(async () => (await page.evaluate(() => (window as any).__DEEP_BELT_PROBE__.corridor())).vancePhase).toBe('yawning');
  await page.evaluate(() => (window as any).__DEEP_BELT_PROBE__.fastForwardVance(5));
  await expect.poll(async () => (await page.evaluate(() => (window as any).__DEEP_BELT_PROBE__.corridor())).vancePhase).toBe('walking');
  await expect
    .poll(async () => (await page.evaluate(() => (window as any).__DEEP_BELT_PROBE__.corridor())).vanceSeated, {timeout: 15_000})
    .toBe(true);
  const seatedState = await page.evaluate(() => (window as any).__DEEP_BELT_PROBE__.corridor());
  expect(seatedState.vanceX).toBe(380);

  // 4. Verify Agent Osk and Vael Officer Lin render cleanly at 1280x800 and 800x600.
  await page.keyboard.press('4');
  await expect(page.getByText('OPERATIONS (OSK)')).toBeVisible();
  await expect.poll(async () => (await page.evaluate(() => (window as any).__DEEP_BELT_PROBE__.corridor())).npcActor).toBe('osk');
  await page.keyboard.press('Escape');

  await openWithSave(page, {...RICH, currentSystem: 'Vael', dockedStationId: 'vael_station', milestoneIndustrialistClaimed: true});
  await enterGame(page);
  await expect(page.getByText('Docked · safe')).toBeVisible();
  await expect.poll(async () => (await page.evaluate(() => (window as any).__DEEP_BELT_PROBE__.corridor())).npcActor).toBe('lin');
  await page.setViewportSize({width: 800, height: 600});
  await expect(page.getByText('Docked · safe')).toBeVisible();

  expectClean(problems);
});
