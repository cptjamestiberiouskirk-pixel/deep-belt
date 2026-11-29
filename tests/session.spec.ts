import {expect, test} from '@playwright/test';
import {MINING_RANGE_KM} from '../constants';
import {enterGame, expectClean, openFresh, openWithSave, readSave, RICH, undock, watch, expectTitle} from './helpers';

test('title screen loads clean with no save', async ({page}) => {
  const problems = watch(page);
  await openFresh(page);
  await expect(page.getByText('Mine ore. Haul it home.')).toBeVisible();
  await expect(page.getByTestId('new-game-btn')).toHaveCount(0);
  expectClean(problems);
});

test('the title screen does not wait for images over 1 MB', async ({page}) => {
  const problems = watch(page);
  const images: Array<{url: string; bytes: number}> = [];
  page.on('response', async (r) => {
    if (!/\.(png|jpe?g|webp)$/.test(new URL(r.url()).pathname)) return;
    const bytes = Number(r.headers()['content-length'] ?? (await r.body().catch(() => Buffer.alloc(0))).length);
    images.push({url: r.url().split('/').pop()!, bytes});
  });
  await openFresh(page);
  // The full portrait sheets (8192x1792, about 3.7 MB each) were preloaded but never drawn.
  expect(images.map((i) => i.url)).not.toContain('dock_officer.png');
  expect(images.map((i) => i.url)).not.toContain('mission_agent_osk.png');
  expect(images.filter((i) => i.bytes > 1_000_000)).toEqual([]);
  expect(images.length, 'no images were seen loading').toBeGreaterThan(20);
  expectClean(problems);
});

test('a save made while docked resumes docked', async ({page}) => {
  const problems = watch(page);
  await openWithSave(page, {...RICH, marks: 4321});
  await expect(page.getByText(/Resume saved session/)).toBeVisible();
  await enterGame(page);
  await expect(page.getByText('4,321')).toBeVisible();
  expectClean(problems);
});

test('a save made in space resumes in space', async ({page}) => {
  const problems = watch(page);
  await openWithSave(page, RICH);
  await enterGame(page);
  await undock(page);
  await expect.poll(async () => (await readSave(page))!.isDocked).toBe(false);
  await page.reload();
  await expectTitle(page);
  await page.keyboard.press('Enter');
  await expect(page.getByText('Overview', {exact: true})).toBeVisible();
  await expect(page.getByText('Docked · safe')).toBeHidden();
  expectClean(problems);
});

test('quitting training at step one and continuing still allows an undock', async ({page}) => {
  const problems = watch(page);
  await openFresh(page);
  await enterGame(page);
  await page.reload();
  await expectTitle(page);
  await page.keyboard.press('Enter');
  await expect(page.getByText('Docked · safe')).toBeVisible();
  await undock(page);
  await expect(page.getByText('TRAINING STEP 3 OF 15')).toBeVisible();
  expectClean(problems);
});

test('title screen hides docked training card and officer callout until Continue', async ({page}) => {
  const problems = watch(page);
  await openWithSave(page, {isDocked: true, tutorialDone: false, tutorialStep: 0, marks: 0});
  expect(await page.getByText(/TRAINING STEP/).count()).toBe(0);
  expect(await page.getByText('Officer Vance').count()).toBe(0);
  await enterGame(page);
  await expect(page.getByText(/TRAINING STEP 1 OF/)).toBeVisible();
  await expect(page.getByText('Officer Vance')).toBeVisible();
  expectClean(problems);
});

test('new game asks before erasing a save', async ({page}) => {
  const problems = watch(page);
  await openWithSave(page, {...RICH, marks: 777});
  await page.getByTestId('new-game-btn').click();
  await expect(page.getByTestId('new-game-confirm-modal')).toBeVisible();
  await page.getByTestId('cancel-new-game-btn').click();
  await expect(page.getByTestId('new-game-confirm-modal')).toBeHidden();
  expect((await readSave(page))!.marks).toBe(777);

  await page.getByTestId('new-game-btn').click();
  await page.getByTestId('confirm-new-game-btn').click();
  await expect(page.getByText('Docked · safe')).toBeVisible();
  await expect.poll(async () => (await readSave(page))?.marks).toBe(0);
  await expect(page.getByText('TRAINING STEP 1 OF 15')).toBeVisible();
  expectClean(problems);
});

test('opening and closing Pilot Console with Esc does not replay already-spoken voice lines', async ({page}) => {
  const problems = watch(page);
  await openFresh(page);
  await enterGame(page);
  await expect(page.getByText('TRAINING STEP 1 OF 15')).toBeVisible();
  await expect.poll(() => page.evaluate(() => (window as any).__DEEP_BELT_PROBE__.dialoguePlayCount())).toBe(2);

  await page.keyboard.press('Escape');
  await expect(page.getByText('PILOT CONSOLE')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByText('PILOT CONSOLE')).toBeHidden();

  // Neither coach-14 nor vance-01 re-triggers when exiting Pilot Console.
  expect(await page.evaluate(() => (window as any).__DEEP_BELT_PROBE__.dialoguePlayCount())).toBe(2);
  expectClean(problems);
});

test('help and the game menu open and close, including clicking the Pilot Console ESC button', async ({page}) => {
  const problems = watch(page);
  await openWithSave(page, RICH);
  await enterGame(page);

  await page.keyboard.press('h');
  await expect(page.getByText('Controls & Help')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByText('Controls & Help')).toBeHidden();

  // Clicking the ESC chip in the PILOT CONSOLE header closes the menu.
  await page.getByTestId('menu-button').click();
  await expect(page.getByText('PILOT CONSOLE')).toBeVisible();
  await page.getByTestId('pilot-console-esc-btn').click();
  await expect(page.getByText('PILOT CONSOLE')).toBeHidden();

  await page.getByTestId('menu-button').click();
  await page.getByRole('button', {name: /^Quit/}).click();
  await expectTitle(page);
  await expect(page.getByText(/Resume saved session/)).toBeVisible();
  expectClean(problems);
});

// The help texts once said the laser heats 0->100 in 20 s whenever it is on and that the
// mining range is 2.0 km. Since laser tuning, only a mistuned laser heats (6.5/s or 8/s) and
// a tuned one cools; the range is MINING_RANGE_KM. Both panels must say what the game does.
test('help and handbook state the mining range and laser heat the game uses', async ({page}) => {
  const problems = watch(page);
  await openWithSave(page, RICH);
  await enterGame(page);

  await page.keyboard.press('h');
  const help = page.getByText(/^\s*Mine \[1\]: Laser heat/);
  await expect(help).toBeVisible();
  await expect(help).toContainText('climbs only while mistuned');
  await expect(help).toContainText('tuned, it cools as it cuts');
  await expect(help).not.toContainText('in 20s');
  await page.keyboard.press('Escape');
  await expect(page.getByText('Controls & Help')).toBeHidden();

  await page.getByTestId('menu-button').click();
  await page.getByRole('button', {name: /^Handbook/}).click();
  const handbook = page.getByText(/Once locked and within/);
  await expect(handbook).toBeVisible();
  await expect(handbook).toContainText(`within ${MINING_RANGE_KM.toFixed(1)} km range`);
  await expect(handbook).toContainText('tuned, it cools as it cuts');
  await expect(handbook).not.toContainText('in 20s');
  expectClean(problems);
});

test('restart from the game menu asks first, then starts a clean new game', async ({page}) => {
  const problems = watch(page);
  await openWithSave(page, {...RICH, marks: 888, skills: {mining: 2}});
  await enterGame(page);
  await page.getByTestId('menu-button').click();
  await page.getByRole('button', {name: /^Restart run/}).click();
  await expect(page.getByTestId('new-game-confirm-modal')).toBeVisible();
  await page.getByTestId('cancel-new-game-btn').click();
  expect((await readSave(page))!.marks).toBe(888);

  await page.getByTestId('new-game-btn').click();
  await page.getByTestId('confirm-new-game-btn').click();
  await expect(page.getByText('TRAINING STEP 1 OF 15')).toBeVisible();
  await expect(page.getByText('Docked · safe')).toBeVisible();
  const save = (await readSave(page))!;
  expect(save.marks).toBe(0);
  expect(save.tutorialDone).toBe(false);
  expectClean(problems);
});

for (const [width, height] of [[1024, 640], [1920, 1080], [800, 600], [844, 390]] as const) {
  test(`the stage fits a ${width}x${height} window with every HUD control on screen`, async ({page}) => {
    const problems = watch(page);
    await page.setViewportSize({width, height});
    await openWithSave(page, RICH);
    await enterGame(page);
    await undock(page);
    const cutOff = await page.$$eval('button', (buttons) => {
      const names: string[] = [];
      for (const b of buttons) {
        const r = b.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) continue;
        if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) {
          names.push((b.innerText || '').replace(/\s+/g, ' ').slice(0, 30));
        }
      }
      return names;
    });
    expect(cutOff, 'controls outside the window').toEqual([]);
    expectClean(problems);
  });
}
