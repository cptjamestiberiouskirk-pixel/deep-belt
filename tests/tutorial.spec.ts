import {expect, test} from '@playwright/test';
import {coachStep, enterGame, expectClean, mineUntil, openFresh, readSave, settle, tuneLaser, undock, warpTo, watch} from './helpers';

test('a new pilot can finish the whole 15-step training and storyline loop without premature advances or clipping', async ({page}) => {
  test.setTimeout(480_000);
  const problems = watch(page);
  await openFresh(page);
  await enterGame(page);
  expect(await coachStep(page)).toBe(1);

  // Step 1: hear Officer Vance's frontier welcome in the corridor.
  await expect(page.getByText(/Try not to scratch the paint\./)).toBeVisible();
  await page.keyboard.press('Enter');
  await expect.poll(() => coachStep(page)).toBe(2);

  // Step 2: undock into Harrow space.
  await undock(page);
  await expect.poll(() => coachStep(page)).toBe(3);

  // Step 3: test manual thrusters and HUD telemetry.
  await page.keyboard.down('w');
  await expect.poll(() => coachStep(page), {timeout: 15_000}).toBe(4);
  await page.keyboard.up('w');

  // Step 4: press Warp [M] first, then jump to Belt One.
  await expect(page.getByText('Press Warp')).toBeVisible();
  await warpTo(page, 'Belt One');
  await expect.poll(() => coachStep(page), {timeout: 60_000}).toBe(5);

  // Step 5: lock an asteroid — stays on Step 5 until Approach [Q] or Orbit [O] is engaged!
  await page.keyboard.press('Tab');
  await expect(page.getByText(/Asteroid ·/).first()).toBeVisible();
  await page.keyboard.press('l');
  await expect(page.getByText('LOCKED').first()).toBeVisible({timeout: 10_000});
  expect(await coachStep(page)).toBe(5);
  await page.keyboard.press('o');
  await expect.poll(() => coachStep(page), {timeout: 15_000}).toBe(6);

  // Step 6: tune the laser to the rock, then mine at least 50 ferrite.
  await tuneLaser(page);
  await mineUntil(page, async () => (await coachStep(page)) === 7);
  expect((await readSave(page))!.inventory?.ferrite).toBeGreaterThanOrEqual(50);

  // Step 7: press Warp [M] first, then jump back to Harrow Station Alpha.
  await expect(page.getByText('Click Harrow Station')).toBeVisible();
  await warpTo(page, 'Harrow Station Alpha');
  await expect.poll(() => coachStep(page), {timeout: 60_000}).toBe(8);

  // Step 8: dock.
  await page.keyboard.press('f');
  await expect(page.getByText('Docked · safe')).toBeVisible({timeout: 60_000});
  await expect.poll(() => coachStep(page)).toBe(9);

  // Step 9: sell the ore and collect the +100 MARKS training bonus.
  await page.keyboard.press('1');
  await expect(page.getByText(/Sell all/).first()).toBeVisible();
  await settle(page);
  await page.keyboard.press('s');
  await expect.poll(() => coachStep(page), {timeout: 20_000}).toBe(10);
  await expect.poll(async () => (await readSave(page))!.marks, {timeout: 20_000}).toBeGreaterThanOrEqual(700);
  expect((await readSave(page))!.tutorialBonusClaimed).toBe(true);

  // Step 10: open Skills [3] and queue Mining I in real time.
  await page.keyboard.press('3');
  const miningCard = page.getByTestId('skill-card-mining');
  await expect(miningCard).toBeVisible();
  await settle(page);
  await miningCard.getByRole('button', {name: /Train.*LVL I/}).click();
  await expect.poll(() => coachStep(page), {timeout: 20_000}).toBe(11);

  // Step 11: open Fitting [2] — stays on Step 11 until Next [Enter] is pressed!
  await page.keyboard.press('2');
  await expect(page.getByTestId('fitting-slot-0')).toBeVisible();
  expect(await coachStep(page)).toBe(11);
  await page.keyboard.press('Enter');
  await expect.poll(() => coachStep(page), {timeout: 10_000}).toBe(12);

  // Step 12: visit BOTH Repair [5] and Fleet Hangar [6], then press Next [Enter].
  await page.keyboard.press('5');
  await expect(page.getByText('HULL REPAIR')).toBeVisible();
  expect(await coachStep(page)).toBe(12);
  await page.keyboard.press('6');
  await expect(page.getByText('Tern').first()).toBeVisible();
  expect(await coachStep(page)).toBe(12);
  await page.keyboard.press('Enter');
  await expect.poll(() => coachStep(page), {timeout: 10_000}).toBe(13);

  // Step 13: visit Refinery [R], Fabricator [F], and Schematics [K], then press Next [Enter].
  await page.keyboard.press('r');
  await expect(page.getByText('ORE REFINING FACILITY')).toBeVisible();
  await page.keyboard.press('f');
  await expect(page.getByText(/^FABRICATOR$/).first()).toBeVisible();
  await page.keyboard.press('k');
  await expect(page.getByText(/^SCHEMATICS$/).first()).toBeVisible();
  expect(await coachStep(page)).toBe(13);
  await page.keyboard.press('Enter');
  await expect.poll(() => coachStep(page), {timeout: 10_000}).toBe(14);

  // Step 14: open Agent [4] and accept Osk's first contract toward the Vael Gate Permit.
  await page.keyboard.press('4');
  await settle(page);
  await page.getByRole('button', {name: /^Accept/}).first().click();
  await expect.poll(() => coachStep(page), {timeout: 20_000}).toBe(15);

  // Step 15: verify gutter TutorialCoachCard and Finish button are completely unclipped at 1280x800 and 800x600.
  for (const [w, h] of [[1280, 800], [800, 600]] as const) {
    await page.setViewportSize({width: w, height: h});
    const finishBtn = page.locator('[data-tut-target="finish-tut-btn"]');
    await expect(finishBtn).toBeVisible();
    const fit = await finishBtn.evaluate((btn) => {
      const card = btn.parentElement!.parentElement!;
      const br = btn.getBoundingClientRect();
      const cr = card.getBoundingClientRect();
      return {
        clippedVertically: card.scrollHeight > card.clientHeight + 2,
        btnInsideBottom: br.bottom <= cr.bottom + 1,
        btnInsideRight: br.right <= cr.right + 1,
      };
    });
    expect(fit, `Step 15 card fit at ${w}x${h}`).toEqual({
      clippedVertically: false,
      btnInsideBottom: true,
      btnInsideRight: true,
    });
  }
  await page.setViewportSize({width: 1280, height: 800});

  await page.keyboard.press('Enter');
  await expect.poll(async () => (await readSave(page))!.tutorialDone, {timeout: 20_000}).toBe(true);
  const save = (await readSave(page))!;
  expect(save.inventory.ferrite).toBe(0);
  expect(save.tutorialBonusClaimed).toBe(true);
  expect(save.trainingQueue.length).toBeGreaterThanOrEqual(1);
  expect(save.missionStatus).toBe('active');
  expectClean(problems);
});

test('training: the title button and the warp step say to press Warp [M] first and click the destination', async ({page}) => {
  const problems = watch(page);
  await openFresh(page);
  // A new game starts docked, so the button does not promise an undock.
  await expect(page.getByTestId('start-game-btn')).toContainText('Start at Harrow Station');
  await expect(page.getByTestId('start-game-btn')).not.toContainText('Undock');
  await enterGame(page);
  await undock(page);
  await expect.poll(() => coachStep(page)).toBe(3);
  await page.keyboard.press('m');
  await expect.poll(() => coachStep(page)).toBe(4);
  // Step 4 says to press Warp [M] first and click Belt One [2] (which warps immediately).
  await expect(page.getByText(/Click Belt One/)).toBeVisible();
  expectClean(problems);
});
