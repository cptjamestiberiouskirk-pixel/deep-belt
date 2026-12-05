import {expect, test, type Page} from '@playwright/test';
import {getDroneBandwidth} from '../constants';
import {canBuyMore, fittedWeapons, isWeapon, layoutOf, switchHull, toLegacy, unfitSlot, type FittingState} from '../content/fitting';
import {baseHoldAt, CLASS_SKILL, HULL_DEFINITIONS, hullAllowsDrone, missingHullSkill, shotCapOn} from '../content/hulls';
import {MODULES, type ModuleId} from '../content/modules';
import {gunshipCapAt, SKILLS} from '../content/skills';
import {weaponFitKey} from '../content/weapons';
import {enterGame, expectClean, flyTo, openWithSave, readSave, RICH, settle, targetPanel, undock, watch} from './helpers';

// Design/content-tree.md 4.6.1, step 2: the Gunship class, Gunship Piloting and the
// Halberd, a hull with two weapon slots and no mining slot. The user took the
// recommended answer to each of the design's questions 1 to 7 on 2026-11-29.

const halberd = () => HULL_DEFINITIONS.find((h) => h.id === 'halberd')!;

test('catalog: the Halberd is a Gunship with two weapon slots and no mining slot, behind Gunship Piloting I', () => {
  // The 4.6.1 step 3 fights retained the proposed price and Cap (design/content-tree.md).
  expect(halberd()).toMatchObject({name: 'Halberd', hullClass: 'Gunship', cost: 6000, cargo: 250, baseCargo: 250, cap: 140, baseCap: 140, shield: 150, armor: 110, hull: 90, slots: 4, requires: {skill: 'gunshipPiloting', level: 1}});
  // No damage perk: its gain is the second weapon. Bought at the Hangar, not built.
  expect(halberd().weaponDamageMult).toBeUndefined();
  expect(halberd().craftOnly).toBeFalsy();
  expect(layoutOf('halberd')).toEqual(['utility', 'utility', 'weapon', 'weapon']);
  expect(CLASS_SKILL.Gunship).toBe('gunshipPiloting');
  expect(missingHullSkill({}, halberd())).toBe('Gunship Piloting I');
  expect(missingHullSkill({gunshipPiloting: 1}, halberd())).toBeNull();
  // Its class skill cuts Cap, not hold: 250 m3 at every level.
  expect(baseHoldAt(halberd(), {gunshipPiloting: 5})).toBe(250);
});

test('skill: Gunship Piloting is Gunnery, rank 2, after Gunnery V; each level cuts 5% of a shot, kept to one decimal', () => {
  expect(SKILLS.gunshipPiloting).toEqual({id: 'gunshipPiloting', name: 'Gunship Piloting', category: 'Gunnery', rank: 2, prerequisites: [{skill: 'gunnery', level: 5}]});
  // Whole Cap would leave levels that change nothing (8 is 8, 7, 7, 6, 6), so the cut keeps a decimal.
  expect([0, 1, 2, 3, 4, 5].map((l) => gunshipCapAt(8, l))).toEqual([8, 7.6, 7.2, 6.8, 6.4, 6]);
  expect([0, 1, 2, 3, 4, 5].map((l) => gunshipCapAt(14, l))).toEqual([14, 13.3, 12.6, 11.9, 11.2, 10.5]);
  // The cut is the Gunship's alone: on any other hull a shot costs the catalog's Cap.
  expect(shotCapOn('halberd', 8, {gunshipPiloting: 5})).toBe(6);
  for (const h of HULL_DEFINITIONS) if (h.id !== 'halberd') expect(shotCapOn(h.id, 8, {gunshipPiloting: 5}), h.id).toBe(8);
});

test('market: every weapon may be owned twice (question 7)', () => {
  for (const id of ['light_cannon', 'lance_driver', 'light_cannon_ii', 'lance_driver_ii'] as const) expect(MODULES[id].maxOwned, id).toBe(2);
  const one: FittingState = {hangar: {}, fitted: ['miner_mk1', null, null, 'light_cannon'], loadouts: {}};
  expect(canBuyMore(one, 'light_cannon')).toBe(true);
  expect(canBuyMore({...one, hangar: {light_cannon: 1}}, 'light_cannon')).toBe(false);
});

test('weapons: one rule says what a weapon is, the weapon slot, and it matches the modules with a damage stat', () => {
  // Step 1 review: toLegacy's slot4Cannon read the weapon slot while fittedWeapons read the
  // damage stat. Both now read isWeapon; this holds the two definitions together.
  const ids = Object.keys(MODULES) as ModuleId[];
  expect(ids.filter(isWeapon)).toEqual(ids.filter((id) => MODULES[id].stats.damage !== undefined));
  expect(ids.filter(isWeapon)).toEqual(['light_cannon', 'light_cannon_ii', 'lance_driver', 'lance_driver_ii']);
  // Fire Control raises weapon damage but is not a weapon.
  expect(fittedWeapons(['miner_mk1', 'fire_control', null, null])).toEqual([]);
  expect(toLegacy({hangar: {}, fitted: ['miner_mk1', 'fire_control', null, null], loadouts: {}}).fittedSlots.slot4Cannon).toBe(false);
  expect(toLegacy({hangar: {}, fitted: [null, null, null, 'lance_driver'], loadouts: {}}).fittedSlots.slot4Cannon).toBe(true);
});

test('weapons: the fit key changes when a weapon or its slot changes, so the timers start over', () => {
  // Step 1 review: timers are matched by position in the weapon list, so a refit must not
  // hand one weapon's timer to another. The fire loop clears them when this key changes.
  const key = (fitted: Array<ModuleId | null>) => weaponFitKey(fittedWeapons(fitted));
  expect(key([null, null, 'light_cannon', 'lance_driver'])).toBe('2:light_cannon,3:lance_driver');
  expect(key([null, null, 'lance_driver', 'light_cannon'])).not.toBe(key([null, null, 'light_cannon', 'lance_driver']));
  expect(key([null, null, null, 'light_cannon'])).not.toBe(key([null, null, 'light_cannon', null]));
  expect(key([null, null, 'light_cannon', 'light_cannon'])).toBe(key([null, 'expanded_hold', 'light_cannon', 'light_cannon']));
});

test('hulls: the Skirmisher perk text is worked out from its damage multiplier', () => {
  // Step 1 review: the text said "+25%" by hand beside a 1.25 in code.
  const skirmisher = HULL_DEFINITIONS.find((h) => h.id === 'skirmisher')!;
  expect(skirmisher.weaponDamageMult).toBe(1.25);
  expect(skirmisher.perkText).toBe('+25% weapon damage. Heavy military shielding.');
});

test('boarding: a Halberd never boarded fits both owned weapons; a mining hull never boarded takes the hangar miner', () => {
  const ferrier: FittingState = {hangar: {light_cannon: 1}, fitted: ['miner_mk1', 'expanded_hold', null, 'light_cannon'], loadouts: {ferrier: ['miner_mk1', 'expanded_hold', null, 'light_cannon']}};
  // The old hull's modules by slot type, then a weapon from the hangar for the empty weapon slot.
  const onHalberd = switchHull(ferrier, 'ferrier', 'halberd');
  expect(onHalberd.fitted).toEqual(['expanded_hold', null, 'light_cannon', 'light_cannon']);
  expect(onHalberd.hangar).toEqual({miner_mk1: 1});
  // Light Cannon first, then the other weapons in catalog order.
  expect(switchHull({...ferrier, hangar: {lance_driver: 1}}, 'ferrier', 'halberd').fitted).toEqual(['expanded_hold', null, 'light_cannon', 'lance_driver']);
  // From the Halberd, which has no mining slot, to a Tern never boarded: the miner in the hangar is fitted.
  const onTern = switchHull(onHalberd, 'halberd', 'tern');
  expect(onTern.fitted).toEqual(['miner_mk1', 'expanded_hold', null]);
  expect(onTern.hangar).toEqual({light_cannon: 2});
  // A hull boarded before keeps its own loadout: back on the Halberd, both cannons again.
  expect(switchHull(onTern, 'tern', 'halberd').fitted).toEqual(['expanded_hold', null, 'light_cannon', 'light_cannon']);
});

test('fitting: unfitting weapon 2 empties weapon 2, even when weapon 1 holds the same cannon', () => {
  const s: FittingState = {hangar: {}, fitted: [null, null, 'light_cannon', 'light_cannon'], loadouts: {}};
  const n = unfitSlot(s, 'halberd', 3)!;
  expect(n.fitted).toEqual([null, null, 'light_cannon', null]);
  expect(n.hangar).toEqual({light_cannon: 1});
  expect(n.loadouts.halberd).toEqual(n.fitted);
  expect(unfitSlot(n, 'halberd', 3)).toBeNull();
});

test('drones: the Halberd has bandwidth 1, like the Skirmisher, and launches defense drones only (question 6)', () => {
  expect(getDroneBandwidth('halberd')).toBe(1);
  expect((['extractDrone', 'defenseDrone', 'salvageDrone'] as const).map((t) => hullAllowsDrone('halberd', t))).toEqual([false, true, false]);
  for (const h of HULL_DEFINITIONS) if (h.id !== 'halberd') for (const t of ['extractDrone', 'defenseDrone', 'salvageDrone'] as const) expect(hullAllowsDrone(h.id, t), `${h.id} ${t}`).toBe(true);
});

// In play. Gunnery III: a Light Cannon's 30 hits for 39 (+30%); the Halberd adds no multiplier.

const GUNNERY_3 = {mining: 0, laserTuning: 0, lowProfile: 0, gunnery: 3, chargeControl: 0, shieldOp: 0, boosterEfficiency: 0, armorLayering: 0, navigation: 0, cargoTrim: 0, haulerPiloting: 0, industrialPiloting: 0, commandPiloting: 0, refining: 0, droneOperation: 0, exoticPacking: 0, signalAnalysis: 0, signalRecovery: 0, armorMending: 0};
const skillsAt = (gunshipPiloting: number) => ({skills: {...GUNNERY_3, gunshipPiloting}});
const BASE = {...RICH, milestoneIndustrialistClaimed: true};
const onHalberd = (fitted: Array<ModuleId | null>, hangar: Record<string, number> = {}) => ({
  ownedHulls: ['ferrier', 'halberd'],
  activeHull: 'halberd',
  fitting: {hangar, fitted, loadouts: {halberd: fitted}},
});

type Weapon = {id: string; timer: number; active: boolean};
const weapons = (page: Page) => page.evaluate(() => (window as any).__DEEP_BELT_PROBE__.player().weapons as Weapon[]);
// shipVisuals().weapons has one entry per weapon slot of the active hull: two only on the Halberd.
const turretIds = (page: Page) => page.evaluate(() => (window as any).__DEEP_BELT_PROBE__.shipVisuals().weapons.map((w: {id: string | null}) => w.id) as Array<string | null>);
/** Opens a station tab and waits for the officer's new line, so the next key reaches the tab. */
async function openTab(page: Page, key: string, title: string | RegExp) {
  await settle(page);
  await page.keyboard.press(key);
  await expect(page.getByText(title).first()).toBeVisible();
  await settle(page);
}

test('hangar: untrained, the Halberd card costs 6,000, needs Gunship Piloting I, and marks each hull\'s slots', async ({page}) => {
  const problems = watch(page);
  await openWithSave(page, {...BASE, ...skillsAt(0)});
  await enterGame(page);
  await openTab(page, '6', /^HANGAR$/);
  const card = page.getByTestId('hangar-hull-halberd');
  await expect(card).toContainText('6,000');
  await expect(page.getByTestId('hangar-needs-halberd')).toHaveText('Needs Gunship Piloting I');
  expect(await card.getByRole('button', {name: /Buy/}).count()).toBe(0);
  const marks = (id: string) => page.getByTestId(`hangar-slots-${id}`).locator('[data-slot-type]').evaluateAll((els) => els.map((e) => e.getAttribute('data-slot-type')));
  // Two weapon marks and no mining mark on the Halberd; every card from its own layout.
  expect(await marks('halberd')).toEqual(['utility', 'utility', 'weapon', 'weapon']);
  for (const h of HULL_DEFINITIONS) expect(await marks(h.id), h.id).toEqual(layoutOf(h.id));
  for (const viewport of [{width: 800, height: 600}, {width: 1280, height: 800}]) {
    await page.setViewportSize(viewport);
    const buy = page.getByTestId('hangar-hull-skirmisher').getByRole('button', {name: /Buy/});
    await expect(buy).toBeInViewport({ratio: 0.99});
    await page.keyboard.press('ArrowUp');
    await expect(card).toBeInViewport({ratio: 0.99});
    await page.keyboard.press('ArrowDown');
    await expect(page.getByTestId('hangar-hull-ferrier')).toBeInViewport({ratio: 0.99});
  }
  await page.keyboard.press('Escape');

  // The market's description, shown on hover, says where a second weapon goes.
  await openTab(page, '1', 'Sell cargo');
  await expect(page.getByTestId('market-card-light_cannon')).toHaveAttribute('data-market-description', /Own up to two: a Gunship fits both/);
  expectClean(problems);
});

test('hangar: at Gunship Piloting I, Buy boards the Halberd with both Light Cannons, and a reload keeps it', async ({page}) => {
  test.setTimeout(90_000);
  const problems = watch(page);
  await openWithSave(page, {...BASE, ...skillsAt(1), fitting: {hangar: {light_cannon: 1}, fitted: ['miner_mk1', null, null, 'light_cannon'], loadouts: {}}});
  await enterGame(page);
  const before = (await readSave(page))!;
  await openTab(page, '6', /^HANGAR$/);
  await page.getByTestId('hangar-hull-halberd').getByRole('button', {name: /Buy/}).click();
  await expect(page.getByText('Boarded Halberd')).toBeVisible();
  await expect.poll(async () => (await readSave(page))!.activeHull).toBe('halberd');
  const after = (await readSave(page))!;
  expect(after.ownedHulls).toEqual(['ferrier', 'halberd']);
  expect(after.marks).toBe(before.marks - halberd().cost);
  // First boarding: the Ferrier's cannon goes to WEAPON 1, the hangar's to WEAPON 2, and the
  // miner, which has no slot here, waits in the hangar.
  expect(after.fitting.fitted).toEqual([null, null, 'light_cannon', 'light_cannon']);
  expect(after.fitting.hangar.miner_mk1).toBe(1);
  expect(after.fitting.hangar.light_cannon ?? 0).toBe(0);
  expect(await turretIds(page)).toEqual(['light_cannon', 'light_cannon']);

  // The save change: the loader took only a fixed list of hull ids, which the Halberd was
  // not on. A reload must come back on the Halberd, whose layout gives two turrets.
  await page.reload();
  // Every save stamps lastSaved: Date.now() (App.tsx), so one stamped after this moment
  // was written by the reloaded game, not left over from before the reload.
  const reloadedAt = await page.evaluate(() => Date.now());
  await enterGame(page);
  expect(await turretIds(page)).toEqual(['light_cannon', 'light_cannon']);
  expect((await weapons(page)).map((w) => w.id)).toEqual(['light_cannon', 'light_cannon']);
  await expect.poll(async () => {
    const s = (await readSave(page))!;
    return s.lastSaved > reloadedAt ? s.activeHull : 'no save since the reload';
  }, {timeout: 15_000}).toBe('halberd');
  expectClean(problems);
});

test('fitting: on the Halberd, Fit on the hangar\'s second Light Cannon fills WEAPON 2 and keeps WEAPON 1', async ({page}) => {
  const problems = watch(page);
  await openWithSave(page, {...BASE, ...skillsAt(5), ...onHalberd([null, null, 'light_cannon', null], {light_cannon: 1})});
  await enterGame(page);
  await openTab(page, '2', /^FITTING$/);
  // The bug this fixes: Fit and Unfit went by module id, so Fit on the twin unfitted WEAPON 1.
  await page.getByTestId('hangar-light_cannon').getByRole('button', {name: 'Fit'}).click();
  await expect.poll(async () => (await readSave(page))!.fitting.fitted).toEqual([null, null, 'light_cannon', 'light_cannon']);
  expect((await readSave(page))!.fitting.hangar.light_cannon ?? 0).toBe(0);

  // Ship stats: a row per weapon. Gunship Piloting V: 8 Cap a shot less 25% is 6.
  await expect(page.getByTestId('ship-stat-cannon')).toContainText('Weapon 1');
  await expect(page.getByTestId('ship-stat-cannon')).toContainText('39 dmg / 3s · 6 Cap');
  await expect(page.getByTestId('ship-stat-cannon-2')).toContainText('Weapon 2');
  await expect(page.getByTestId('ship-stat-cannon-2')).toContainText('39 dmg / 3s · 6 Cap');
  // Each weapon's leader line starts at its own mount on the 180 px ship, centred at 320:
  // x -0.06 and +0.08 of its width (utils/ship-visuals.ts, the Halberd's weaponMounts).
  await expect(page.getByTestId('fitting-leader-2')).toHaveAttribute('x1', '309');
  await expect(page.getByTestId('fitting-leader-3')).toHaveAttribute('x1', '334');

  // Unfit on WEAPON 2 empties WEAPON 2, not the first slot that holds a Light Cannon.
  await page.getByTestId('fitting-slot-3').getByRole('button', {name: /Unfit/}).click();
  await expect.poll(async () => (await readSave(page))!.fitting.fitted).toEqual([null, null, 'light_cannon', null]);
  await expect(page.getByTestId('ship-stat-cannon')).toContainText('Cannon');
  expect(await page.getByTestId('ship-stat-cannon-2').count()).toBe(0);
  expectClean(problems);
});

test('flight: the Halberd fires both Light Cannons in one volley at the Belt Two pirate, with a cycle bar each', async ({page}) => {
  test.setTimeout(150_000);
  const problems = watch(page);
  await openWithSave(page, {...BASE, ...skillsAt(5), ...onHalberd([null, null, 'light_cannon', 'light_cannon'])});
  await enterGame(page);
  expect(await weapons(page)).toEqual([
    {id: 'light_cannon', timer: 0, active: false},
    {id: 'light_cannon', timer: 0, active: false},
  ]);
  await undock(page);
  // No miner, so no mining cost; each cannon's shot at Gunship Piloting V costs 6.
  await expect(page.getByTestId('cap-costs')).toHaveText('+2.5/s · Fire 6+6');
  await flyTo(page, 'Belt Two');
  await page.getByText('Ships', {exact: true}).click();
  await page.getByText('Pirate Frigate', {exact: true}).first().click();
  await expect.poll(() => targetPanel(page)).toMatch(/Pirate Frigate/);
  await page.keyboard.press('l');
  await expect.poll(() => targetPanel(page), {timeout: 20_000}).toMatch(/Locked/);
  await page.keyboard.press('2');
  // The toggle's floating text speaks for both weapons, not only the first.
  await expect.poll(() => page.evaluate(() => (window as any).__DEEP_BELT_PROBE__.floatingTexts() as string[])).toContain('WEAPONS ARMED & CYCLING');
  await expect.poll(async () => (await weapons(page)).map((w) => w.active), {timeout: 30_000}).toEqual([true, true]);
  await expect(page.getByTestId('fire-cycle-bar')).toHaveCount(2);
  // Read every frame until a hit. Both timers start together, so both shots land in the
  // same frame: 2 x 39. The Cap that frame spent is 2 x 6 at Gunship Piloting V, less one
  // frame's 2.5/s regen (16 untrained), so the cut reaches the shots fired, not only the HUD.
  const volley = await page.evaluate(() => new Promise<{hp: number; cap: number}>((resolve, reject) => {
    const probe = (window as any).__DEEP_BELT_PROBE__;
    const read = () => {
      const q = probe.pirate();
      return {hp: q.shield + q.armor + q.hull, cap: probe.player().capacitor};
    };
    let last = read();
    const stop = setTimeout(() => reject(new Error('no hit in 30 s')), 30_000);
    const step = () => {
      const now = read();
      if (now.hp < last.hp) {
        clearTimeout(stop);
        resolve({hp: last.hp - now.hp, cap: last.cap - now.cap});
        return;
      }
      last = now;
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }));
  expect(volley.hp).toBe(78);
  const counts = await page.evaluate(() => (window as any).__DEEP_BELT_PROBE__.shipVisuals().weapons.map((w: {shotCount: number}) => w.shotCount) as number[]);
  expect(counts[0]).toBeGreaterThan(0);
  expect(counts[1]).toBe(counts[0]);
  expect(volley.cap).toBeGreaterThan(11.5);
  expect(volley.cap).toBeLessThanOrEqual(12);
  const [a, b] = await weapons(page);
  expect(Math.abs(a.timer - b.timer)).toBeLessThan(0.05);
  expectClean(problems);
});

test('save: a Halberd\'s Cargo Pod hardpoint is kept on reload', async ({page}) => {
  const problems = watch(page);
  // The loader read six fixed hull ids for hullLayouts, so a Halberd's hardpoints were dropped.
  await openWithSave(page, {...BASE, ...skillsAt(0), ...onHalberd([null, null, 'light_cannon', null]), hullLayouts: {halberd: {cargo_pod: true}}});
  await enterGame(page);
  // The Halberd's 250 m³ hold and the pod's 200 (App.tsx applyHullLayout).
  await expect.poll(async () => (await readSave(page))!.cargoMax, {timeout: 15_000}).toBe(450);
  expectClean(problems);
});

test('drones: the Halberd refuses an Extraction Drone with a toast and keeps it in the hold', async ({page}) => {
  test.setTimeout(90_000);
  const problems = watch(page);
  await openWithSave(page, {...BASE, ...skillsAt(1), ...onHalberd([null, null, 'light_cannon', null]), cargoExtractDrone: 1});
  await enterGame(page);
  await undock(page);
  await page.keyboard.press('b');
  await expect(page.getByText('DRONE CONTROL BAY')).toBeVisible();
  await expect(page.getByText('Bandwidth: 0 / 1')).toBeVisible();
  await expect(async () => {
    await page.keyboard.press('Enter');
    await expect(page.getByText('The Halberd cannot launch the Extraction Drone.')).toBeVisible({timeout: 2000});
  }).toPass({timeout: 20_000});
  await expect(page.getByText('Not on this hull')).toBeVisible();
  await expect(page.getByText('Bandwidth: 0 / 1')).toBeVisible();
  expect((await readSave(page))!.inventory.extractDrone).toBe(1);
  expectClean(problems);
});
