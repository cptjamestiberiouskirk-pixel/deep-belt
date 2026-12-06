import {expect, test, type Page} from '@playwright/test';
import {enterGame, expectClean, flyTo, launch, openWithSave, readSave, RICH, settle, targetPanel, undock, watch} from './helpers';
import {PIXELS_PER_KM} from '../content/flight';
import {RAIDER, SKIFF} from '../content/hostiles';

const BASE = {...RICH, milestoneIndustrialistClaimed: true, hasGatePermit: true, isDocked: true};
const fighter = {skills: {shieldOp: 5, armorLayering: 5, droneOperation: 5, gunnery: 5}, fitting: {hangar: {}, fitted: ['miner_mk1', 'composite_armor', null, 'lance_driver_ii'], loadouts: {}}};

const stationRadius = (page: Page) => page.evaluate(() => {
  const {x, y} = (window as any).__DEEP_BELT_PROBE__.player();
  return Math.hypot(x, y);
});

for (const start of ['inside', 'outside']) {
  test('player orbit holds the station radius from ' + start, async ({page}) => {
    const problems = await launch(page);
    await page.getByTitle('Harrow Station Alpha', {exact: true}).click();
    if (start === 'inside') {
      await page.keyboard.press('q');
      await expect.poll(() => stationRadius(page)).toBeLessThan(180);
    } else {
      await page.keyboard.down('w');
      try {
        await expect.poll(() => stationRadius(page)).toBeGreaterThan(550);
      } finally {
        await page.keyboard.up('w');
      }
    }
    await page.keyboard.press('o');
    await expect.poll(() => page.evaluate(() => (window as any).__DEEP_BELT_PROBE__.floatingTexts()), {timeout: 3000}).toContain('ORBITAL TRAJECTORY LOCKED');
    // Require a full turn within 15 units of the 240-unit radius. A single crossing
    // while spiralling out (or a ship parked at the right distance) must not pass.
    let swept = 0;
    let previous: number | null = null;
    await expect.poll(async () => {
      const {x, y} = await page.evaluate(() => (window as any).__DEEP_BELT_PROBE__.player() as {x: number; y: number});
      const angle = Math.atan2(y, x);
      if (Math.abs(Math.hypot(x, y) - 240) > 15) {
        previous = null;
        swept = 0;
      } else {
        if (previous !== null) swept += Math.atan2(Math.sin(angle - previous), Math.cos(angle - previous));
        previous = angle;
      }
      return swept;
    }, {timeout: 45000, intervals: [200]}).toBeGreaterThanOrEqual(2 * Math.PI);
    expectClean(problems);
  });
}

for (const system of ['Vael', 'Harrow']) {
  for (const source of ['weapon', 'drone']) {
    test(system + ' wave raider pays its catalog bounty by ' + source, async ({page}) => {
      const problems = watch(page);
      await openWithSave(page, {...BASE, ...fighter, currentSystem: system, missionIndex: 1, missionStatus: 'active', cargoFerrite: 240, cargoDefenseDrone: 1});
      await enterGame(page);
      await page.keyboard.press('1');
      await settle(page);
      await page.keyboard.press('Enter');
      await expect.poll(async () => (await readSave(page))?.inventory?.ferrite).toBe(0);
      const marks = (await readSave(page))!.marks;
      await page.keyboard.press('Escape');
      await undock(page);
      const liveWave = () => page.evaluate(() => (window as any).__DEEP_BELT_PROBE__.raiders().filter((r: {id: string}) => /^raider_\d+_/.test(r.id)).length);
      await expect.poll(liveWave).toBe(2);
      if (source === 'weapon') {
        await page.getByText('Ships', {exact: true}).click();
        await page.getByTitle('Raider 1', {exact: true}).click();
        await page.keyboard.press('l');
        await expect.poll(() => targetPanel(page)).toMatch(/Locked/);
        await page.keyboard.press('2');
      } else {
        await page.keyboard.press('b');
        await expect(page.getByText('DRONE CONTROL BAY')).toBeVisible();
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('Enter');
        await expect(page.getByText('Deployed 1 Defense Drone').first()).toBeVisible();
        await page.keyboard.press('Escape');
      }
      await expect.poll(liveWave, {timeout: 120000}).toBe(1);
      await expect.poll(async () => (await readSave(page))!.marks - marks).toBe(RAIDER.bounty);
      expect((await readSave(page))!.missionStatus, 'Pest Control requires the Belt Two pirate').toBe('active');
      expectClean(problems);
    });
  }
}

test('unprovoked Skiff keeps a quiet ship outside fire range without repeatedly turning back', async ({page}) => {
  const problems = await launch(page, {...BASE, currentSystem: 'Vael', activeHull: 'shade', activeHullId: 'shade', ownedHulls: ['ferrier', 'shade']});
  await flyTo(page, 'Gate (Harrow)');
  const sample = await page.evaluate(async ({km, range}) => {
    const probe = (window as any).__DEEP_BELT_PROBE__;
    const distances: number[] = [];
    const begin = performance.now();
    await new Promise<void>(done => {
      function step(now: number) {
        const p = probe.player(), s = probe.skiff();
        if (s.isAlive && now - begin > 5000) {
          distances.push(Math.hypot(s.x - p.x, s.y - p.y) / km);
        }
        if (now - begin >= 20000) done();
        else requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
    });
    const crossings = distances.slice(1).filter((d, i) => (d < range) !== (distances[i] < range)).length;
    return {min: Math.min(...distances), max: Math.max(...distances), crossings, frames: distances.length, shots: probe.skiff().shots};
  }, {km: PIXELS_PER_KM, range: SKIFF.fireRangeKm});
  console.log('quiet Skiff', sample);
  expect(sample.frames).toBeGreaterThan(60);
  expect(sample.shots).toBe(0);
  expect(sample.min).toBeGreaterThan(SKIFF.fireRangeKm);
  expect(sample.crossings).toBeLessThanOrEqual(2);
  expectClean(problems);
});
