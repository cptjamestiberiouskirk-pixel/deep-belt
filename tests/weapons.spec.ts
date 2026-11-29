import {expect, test, type Page} from '@playwright/test';
import fc from 'fast-check';
import {fittedWeapons, fittedWith, type Slots} from '../content/fitting';
import {HULL_DEFINITIONS, hullDamageMult} from '../content/hulls';
import {MODULES, type ModuleId} from '../content/modules';
import {fireWeapons, type WeaponCycle} from '../content/weapons';
import {enterGame, flyTo, openWithSave, RICH, targetPanel, undock} from './helpers';

// Design/content-tree.md 4.6.1, step 1: each fitted weapon keeps its own timer, range
// and Cap, ready for a hull with two weapon slots (the Gunship, step 2). No hull has
// two weapon slots yet, so two weapons are tried on a test-only layout through the
// pure code, and one weapon is checked against the fire loop it replaced.

const LC: WeaponCycle = {cycleSec: 3, rangeKm: 8, capPerShot: 8};
const LANCE: WeaponCycle = {cycleSec: 4, rangeKm: 12, capPerShot: 14};
const DT = 1 / 60;

/** Runs frames at one distance with Cap topped up each frame; returns the shots each weapon fired. */
function run(weapons: WeaponCycle[], distanceKm: number, seconds: number, capEachFrame = 1000) {
  const state = {weaponTimers: [] as number[], capacitor: 0};
  const shots = weapons.map(() => 0);
  for (let f = 0; f < Math.round(seconds / DT); f++) {
    state.capacitor = capEachFrame;
    fireWeapons(state, weapons, distanceKm, DT, (i) => {
      shots[i]++;
      return true;
    });
  }
  return {state, shots};
}

test('fittedWeapons lists every fitted weapon in slot order, on a test-only two-weapon layout', () => {
  // As a Gunship's fitting would be: utility, utility, weapon, weapon.
  const twin: Slots = ['shield_booster', null, 'light_cannon', 'lance_driver'];
  expect(fittedWeapons(twin).map((w) => [w.slot, w.def.id])).toEqual([[2, 'light_cannon'], [3, 'lance_driver']]);
  expect(fittedWeapons(['miner_mk1', 'expanded_hold', null, null])).toEqual([]);
});

test('fittedWeapons puts first the weapon fittedWith finds, for any fitting', () => {
  const ids = Object.keys(MODULES) as ModuleId[];
  fc.assert(
    fc.property(fc.array(fc.option(fc.constantFrom(...ids), {nil: null}), {maxLength: 6}), (fitted) => {
      expect(fittedWeapons(fitted)[0]?.def ?? null).toBe(fittedWith(fitted, 'damage'));
      expect(fittedWeapons(fitted).every((w) => fitted[w.slot] === w.def.id && w.def.stats.damage !== undefined)).toBe(true);
    }),
  );
});

test('two weapons each keep their own timer: at 10 km only the Lance Driver cycles', () => {
  const {state, shots} = run([LC, LANCE], 10, 2);
  expect(state.weaponTimers[0]).toBe(0);
  expect(state.weaponTimers[1]).toBeCloseTo(2, 5);
  expect(shots).toEqual([0, 0]);
  const r = fireWeapons(state, [LC, LANCE], 10, DT, () => true);
  expect(r.inRange).toEqual([false, true]);
});

test('two weapons in range each fire on their own cycle and pay their own Cap', () => {
  // 12.5 s: the Light Cannon fires at 3, 6, 9, 12 s and the Lance at 4, 8, 12 s.
  const {shots} = run([LC, LANCE], 5, 12.5);
  expect(shots).toEqual([4, 3]);
  const state = {weaponTimers: [3, 4], capacitor: 100};
  fireWeapons(state, [LC, LANCE], 5, 0, () => true);
  expect(state.capacitor).toBe(100 - 8 - 14);
  expect(state.weaponTimers).toEqual([0, 0]);
});

test('a kill stops the volley: the second weapon does not fire or pay for a dead target', () => {
  const state = {weaponTimers: [3, 4], capacitor: 100};
  const fired: number[] = [];
  fireWeapons(state, [LC, LANCE], 5, 0, (i) => {
    fired.push(i);
    return false;
  });
  expect(fired).toEqual([0]);
  expect(state.capacitor).toBe(92);
  // The Lance Driver kept its ready timer and was never paid for.
  expect(state.weaponTimers).toEqual([0, 4]);
});

test('a ready weapon short of Cap holds it, so the one that waited longest fires next', () => {
  // The Lance has waited 1 s past its cycle, the Light Cannon none: the Lance goes first.
  const state = {weaponTimers: [3, 5], capacitor: 10};
  const fired: number[] = [];
  const shoot = (i: number) => {
    fired.push(i);
    return true;
  };
  // 10 Cap pays the Light Cannon's 8 but not the Lance's 14: the Lance holds it, nothing fires.
  expect(fireWeapons(state, [LC, LANCE], 5, 0, shoot).capNeeded).toBe(14);
  expect(fired).toEqual([]);
  expect(state.capacitor).toBe(10);
  state.capacitor = 14;
  expect(fireWeapons(state, [LC, LANCE], 5, 0, shoot).capNeeded).toBe(8);
  expect(fired).toEqual([1]);
  expect(state.weaponTimers).toEqual([3, 0]);
});

test('a ready weapon out of range does not hold the Cap', () => {
  // The Light Cannon has waited longest, but at 10 km it is out of range: the Lance fires.
  const state = {weaponTimers: [5, 4], capacitor: 14};
  const fired: number[] = [];
  fireWeapons(state, [LC, LANCE], 10, 0, (i) => {
    fired.push(i);
    return true;
  });
  expect(fired).toEqual([1]);
});

test('one weapon fires exactly as the single-timer loop it replaced', () => {
  // The fire loop before step 1 (App.tsx, the Light Cannon block), for one weapon.
  const before = (s: {timer: number; cap: number}, w: WeaponCycle, km: number, dt: number) => {
    if (km > w.rangeKm) return {shot: false, capNeeded: null};
    s.timer += dt;
    if (s.timer < w.cycleSec) return {shot: false, capNeeded: null};
    if (s.cap < w.capPerShot) return {shot: false, capNeeded: w.capPerShot};
    s.cap = Math.max(0, s.cap - w.capPerShot);
    s.timer = 0;
    return {shot: true, capNeeded: null};
  };
  // At least 200 frames of 1/60 s or more, so a run outlasts a 4 s cycle: fast-check's
  // default array size stays near 10 frames, which never finishes one. The counts below
  // check that the runs reached both a shot and a weapon held for Cap.
  const frame = fc.record({km: fc.double({min: 0, max: 12, noNaN: true}), dt: fc.double({min: 1 / 60, max: 0.1, noNaN: true}), cap: fc.option(fc.integer({min: 0, max: 30}), {nil: undefined, freq: 2})});
  let shots = 0;
  let holds = 0;
  fc.assert(
    fc.property(fc.constantFrom(LC, LANCE, {cycleSec: 2.4, rangeKm: 8, capPerShot: 8}), fc.array(frame, {minLength: 200, maxLength: 400}), (w, frames) => {
      const old = {timer: 0, cap: 20};
      const now = {weaponTimers: [] as number[], capacitor: 20};
      for (const f of frames) {
        if (f.cap !== undefined) old.cap = now.capacitor = f.cap;
        const want = before(old, w, f.km, f.dt);
        let shot = false;
        const got = fireWeapons(now, [w], f.km, f.dt, () => (shot = true));
        expect([shot, got.capNeeded, now.weaponTimers[0], now.capacitor]).toEqual([want.shot, want.capNeeded, old.timer, old.cap]);
        if (want.shot) shots++;
        if (want.capNeeded !== null) holds++;
      }
    }),
    // No shrinking: shrinking a 200-frame failure runs synchronously for many minutes,
    // past Playwright's timeout, which cannot interrupt it.
    {endOnFailure: true},
  );
  expect(shots).toBeGreaterThan(0);
  expect(holds).toBeGreaterThan(0);
});

test('the Skirmisher multiplies every weapon by its catalog 1.25; no other hull changes damage', () => {
  expect(HULL_DEFINITIONS.find((h) => h.id === 'skirmisher')?.weaponDamageMult).toBe(1.25);
  for (const h of HULL_DEFINITIONS) expect(hullDamageMult(h.id), h.id).toBe(h.id === 'skirmisher' ? 1.25 : 1);
});

// In play: the probe lists the fitted weapon with its timer, and a shot's damage
// carries the hull's multiplier from the catalog.

type Weapon = {id: string; timer: number; active: boolean};
const weapons = (page: Page) => page.evaluate(() => (window as any).__DEEP_BELT_PROBE__.player().weapons as Weapon[]);
const pirateHp = (page: Page) =>
  page.evaluate(() => {
    const q = (window as any).__DEEP_BELT_PROBE__.pirate();
    return q.shield + q.armor + q.hull;
  });
const SKILLS = {mining: 0, laserTuning: 0, lowProfile: 0, gunnery: 3, chargeControl: 0, shieldOp: 0, boosterEfficiency: 0, armorLayering: 0, navigation: 0, cargoTrim: 0, haulerPiloting: 0, industrialPiloting: 0, commandPiloting: 0, refining: 0, droneOperation: 0, exoticPacking: 0, signalAnalysis: 0, signalRecovery: 0, armorMending: 0};

for (const c of [
  // A Light Cannon's 30 at Gunnery III (+30%): 39; on the Skirmisher, times 1.25: 48.75, so 49.
  {hull: 'ferrier', hit: 39},
  {hull: 'skirmisher', hit: 49},
]) {
  test(`in play on the ${c.hull}: the probe lists the Light Cannon's timer, and one shot does ${c.hit}`, async ({page}) => {
    test.setTimeout(120_000);
    await openWithSave(page, {...RICH, milestoneIndustrialistClaimed: true, skills: SKILLS, fitting: {hangar: {}, fitted: ['miner_mk1', null, null, 'light_cannon'], loadouts: {}}, ownedHulls: ['ferrier', c.hull], activeHull: c.hull});
    await enterGame(page);
    expect(await weapons(page)).toEqual([{id: 'light_cannon', timer: 0, active: false}]);
    await undock(page);
    await flyTo(page, 'Belt Two');
    await page.getByText('Ships', {exact: true}).click();
    await page.getByText('Pirate Frigate', {exact: true}).first().click();
    await expect.poll(() => targetPanel(page)).toMatch(/Pirate Frigate/);
    await page.keyboard.press('l');
    await expect.poll(() => targetPanel(page), {timeout: 20_000}).toMatch(/Locked/);
    // The pirate is whole until the first shot (it regains no shield), and the next
    // comes a 3 s cycle later. Active means the toggle is on and the pirate in range.
    const whole = await pirateHp(page);
    await page.keyboard.press('2');
    await expect.poll(async () => (await weapons(page))[0], {timeout: 30_000}).toMatchObject({id: 'light_cannon', active: true});
    await expect.poll(async () => (await weapons(page))[0].timer, {timeout: 10_000}).toBeGreaterThan(0);
    await expect.poll(() => pirateHp(page), {timeout: 30_000, intervals: [100]}).toBeLessThan(whole);
    expect(whole - (await pirateHp(page))).toBe(c.hit);
  });
}
