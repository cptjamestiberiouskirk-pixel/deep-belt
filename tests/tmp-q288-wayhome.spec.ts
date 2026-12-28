import {expect, test, type Page} from '@playwright/test';
import {RIFT_STAGES} from '../constants';
import {PIXELS_PER_KM} from '../content/flight';
import {SENTINEL_LEASH_KM} from '../content/rift-sentinel';
import {recordFlight} from './flight';
import {flyTo, launch, targetPanel} from './helpers';

// Q288, temporary: never merged. The played leash test, printing where both ships are.
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const kmApart = (a: {x: number; y: number}, b: {x: number; y: number}) => Math.hypot(a.x - b.x, a.y - b.y) / PIXELS_PER_KM;
const guardians = (page: Page) => page.evaluate(() => (window as any).__DEEP_BELT_PROBE__.riftGuardians() as {name: string; x: number; y: number; shield: number; armor: number; hull: number}[]);
const player = (page: Page) => page.evaluate(() => (window as any).__DEEP_BELT_PROBE__.player() as {x: number; y: number; heading: number; docked: boolean; cannonActive: boolean});

test('q288 wayhome', async ({page}) => {
  test.setTimeout(300_000);
  const say = (label: string) => page.evaluate((l) => { const q = (window as any).__DEEP_BELT_PROBE__; const p = q.player(); const g = q.riftGuardians().find((x: any) => x.name === 'Rift Sentinel 1'); return JSON.stringify({l, t: Math.round(performance.now()), p: {x: Math.round(p.x), y: Math.round(p.y), h: p.heading, sp: Math.round(p.speed), docked: p.docked, notice: p.notice, warp: p.warpState, hp: p.shield + p.armor + p.hull}, g: g && {x: Math.round(g.x), y: Math.round(g.y), sp: Math.round(g.speed), hp: g.shield + g.armor + g.hull}}); }, label).then((s) => console.log('Q288WAY ' + test.info().repeatEachIndex + ' ' + s));
  const post = RIFT_STAGES[0].sentinels[0];
  const sentinel = async () => (await guardians(page)).find((g) => g.name === 'Rift Sentinel 1')!;
  const health = async () => { const g = await sentinel(); return g.shield + g.armor + g.hull; };
  // Into the Rift and to Sentinel 1, as tests/hostile-flight.spec.ts does.
  await launch(page, {cargoRiftSync: 1, skills: {shieldOp: 5, armorLayering: 5}, fitting: {hangar: {}, fitted: ['miner_mk1', 'composite_armor', null, 'light_cannon'], loadouts: {}}});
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
  await say('turned');
  await page.keyboard.down('w');
  await expect.poll(async () => kmApart(await sentinel(), post), {timeout: 60_000, intervals: [50]}).toBeGreaterThan(SENTINEL_LEASH_KM);
  await say('past');
  await page.keyboard.up('w');
  const frames = await recordFlight(page, 'riftGuardians', 10, 'Rift Sentinel 1');
  frames.filter((_, i) => i % 30 === 0).forEach((f) => console.log('Q288WAYF ' + test.info().repeatEachIndex + ' ' + [f.t, kmApart(f.ships[0], post), kmApart({x: f.px, y: f.py}, post)].map((x) => Math.round(x * 100) / 100).join(' ')));
  await say('after 10 s');
  for (let i = 0; i < 12; i++) { await page.waitForTimeout(1500); await say('home ' + i); }
  console.log('Q288WAYTEXT ' + test.info().repeatEachIndex + ' ' + JSON.stringify((await page.innerText('body')).slice(0, 1500)));
});
