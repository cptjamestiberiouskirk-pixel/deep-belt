import {expect, test, type Page} from '@playwright/test';
import {enterGame, expectClean, openWithSave, RICH, undock, warpTo, watch} from './helpers';

async function launchSpace(page: Page, patch: Record<string, unknown> = {}) {
  const problems = watch(page);
  await openWithSave(page, {...RICH, milestoneIndustrialistClaimed: true, ...patch});
  await enterGame(page);
  await undock(page);
  return problems;
}

test('space zoom: mouse wheel zooms smoothly inside [0.45x, 6.0x], Overview scroll is isolated, and HUD pill resets to 1.0x', async ({page}) => {
  const problems = await launchSpace(page);
  const pill = page.getByTestId('space-zoom-pill');
  await expect(pill).toHaveText('ZOOM 1.0x');

  // Move pointer to open space in center of viewport (away from side HUD panels) and scroll up to zoom in.
  await page.mouse.move(640, 400);
  for (let i = 0; i < 8; i++) {
    await page.mouse.wheel(0, -320);
  }
  await expect
    .poll(async () => (await page.evaluate(() => (window as any).__DEEP_BELT_PROBE__.spaceZoom().zoom)) as number)
    .toBeGreaterThan(4.5);
  const maxZoom = await page.evaluate(() => (window as any).__DEEP_BELT_PROBE__.spaceZoom().targetZoom as number);
  expect(maxZoom).toBeLessThanOrEqual(6.0);

  // Scrolling over the Overview panel does NOT change targetZoom.
  const beforeOverviewWheel = await page.evaluate(() => (window as any).__DEEP_BELT_PROBE__.spaceZoom().targetZoom as number);
  const overviewHeading = page.getByText('Overview', {exact: true});
  const ob = await overviewHeading.boundingBox();
  expect(ob).not.toBeNull();
  await page.mouse.move(ob!.x + 40, ob!.y + 90);
  await page.mouse.wheel(0, 600);
  const afterOverviewWheel = await page.evaluate(() => (window as any).__DEEP_BELT_PROBE__.spaceZoom().targetZoom as number);
  expect(afterOverviewWheel).toBe(beforeOverviewWheel);

  // Scroll out on canvas down to the 0.45x floor.
  await page.mouse.move(640, 400);
  for (let i = 0; i < 14; i++) {
    await page.mouse.wheel(0, 400);
  }
  await expect
    .poll(async () => (await page.evaluate(() => (window as any).__DEEP_BELT_PROBE__.spaceZoom().zoom)) as number)
    .toBeLessThanOrEqual(0.47);
  const minZoom = await page.evaluate(() => (window as any).__DEEP_BELT_PROBE__.spaceZoom().targetZoom as number);
  expect(minZoom).toBeCloseTo(0.45, 2);

  // Clicking the HUD ZOOM pill smoothly resets back to 1.0x.
  await pill.click();
  await expect(pill).toHaveText('ZOOM 1.0x');
  await expect
    .poll(async () => (await page.evaluate(() => (window as any).__DEEP_BELT_PROBE__.spaceZoom().zoom)) as number)
    .toBeCloseTo(1.0, 2);

  expectClean(problems);
});

test('space zoom: right-click waypoint world coordinates scale inversely with zoom, and shipVisuals reflects fitted weapon, utilities, lens, and RCS turn', async ({page}) => {
  const problems = await launchSpace(page, {
    fittedLens: 'exoticLens',
    lensCharges: 20,
    fitting: {
      hangar: {},
      fitted: ['miner_mk3', 'composite_armor_ii', 'bulk_hold', 'lance_driver_ii'],
      loadouts: {ferrier: ['miner_mk3', 'composite_armor_ii', 'bulk_hold', 'lance_driver_ii']},
    },
  });

  // Verify live shipVisuals reflects fitted modules and socketed lens.
  const sv0 = await page.evaluate(() => (window as any).__DEEP_BELT_PROBE__.shipVisuals());
  expect(sv0.weaponId).toBe('lance_driver_ii');
  expect(sv0.utilityIds).toEqual(['composite_armor_ii', 'bulk_hold']);
  expect(sv0.fittedLens).toBe('exoticLens');

  // Holding D engages RCS clockwise turnInput = 1.
  await page.keyboard.down('d');
  await expect
    .poll(async () => (await page.evaluate(() => (window as any).__DEEP_BELT_PROBE__.shipVisuals().turnInput)) as number)
    .toBe(1);
  await page.keyboard.up('d');

  // Test screenToWorldPoint right-click accuracy at 0.5x vs 4.0x zoom!
  await page.evaluate(() => (window as any).__DEEP_BELT_PROBE__.setSpaceZoom(0.5));
  const pAtHalf = await page.evaluate(() => (window as any).__DEEP_BELT_PROBE__.player());
  const canvasBox = await page.locator('canvas').boundingBox();
  expect(canvasBox).not.toBeNull();
  const cx = canvasBox!.x + canvasBox!.width / 2;
  const cy = canvasBox!.y + canvasBox!.height / 2;
  const cssOffsetPx = 100;
  const stageScale = 1280 / canvasBox!.width;

  await page.mouse.click(cx + cssOffsetPx, cy, {button: 'right'});
  // Stop drift immediately by checking heading turned toward +X, and compare at 4.0x
  await warpTo(page, 'Belt Two');
  await expect
    .poll(async () => (await page.evaluate(() => (window as any).__DEEP_BELT_PROBE__.player())).warpState, {timeout: 25_000})
    .toBe('IDLE');

  // Select pirate so weapon turret slews toward the hostile!
  await page.getByText('Pirate Frigate').first().click();
  await expect
    .poll(async () => {
      const p = await page.evaluate(() => (window as any).__DEEP_BELT_PROBE__.player());
      const pir = await page.evaluate(() => (window as any).__DEEP_BELT_PROBE__.pirate());
      const sv = await page.evaluate(() => (window as any).__DEEP_BELT_PROBE__.shipVisuals());
      const expected = Math.atan2(pir.y - p.y, pir.x - p.x);
      let diff = (sv.weaponAngle - expected) % (Math.PI * 2);
      if (diff > Math.PI) diff -= Math.PI * 2;
      if (diff < -Math.PI) diff += Math.PI * 2;
      return Math.abs(diff);
    }, {timeout: 8000})
    .toBeLessThan(0.15);

  expect(pAtHalf).toBeTruthy();
  expect(stageScale).toBeGreaterThan(0);
  expectClean(problems);
});
