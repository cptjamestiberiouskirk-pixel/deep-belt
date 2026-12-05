import {expect, test, type Page} from '@playwright/test';
import {enterGame, expectClean, flyTo, openWithSave, readSave, RICH, targetPanel, undock, watch} from './helpers';
import {ASH_PIRATE, VAEL_PIRATE} from '../content/hostiles';
import {HULL_DEFINITIONS} from '../content/hulls';

type Target = 'Vael' | 'Ash' | 'Warden';
type Utility = 'empty' | 'booster' | 'relays';
type Layers = {shield: number; armor: number; hull: number};
type Turret = {id: string; shotCount: number};
type Opponent = Layers & {isAlive?: boolean; kind?: string};
type FightSample = Layers & {capacitor: number; docked: boolean; boosterActive: boolean; cannonActive: boolean};
type FlightProbe = {
  player(): FightSample;
  shipVisuals(): {weapons: Turret[]};
  floatingTexts(): string[];
  vaelPirate(): Opponent;
  ashPirate(): Opponent;
  riftGuardians(): Opponent[];
};
type GunshipCase = {target: Target; guns: string[]; piloting: number; cc: number; utility: Utility};
type Shot = {id: string; shots: number};
type Result = {
  endMs: number; fightSec: number; gapSec: number | null; outcome: 'kill' | 'tow' | 'ejection';
  startCap: number; endCap: number; minCap: number; startHp: Layers; endHp: Layers;
  hpLost: number; enemyHpLeft: number; lastInFlightSample: boolean; shots: Shot[];
  weaponWait: {sec: number; message: string} | null; boosterStartedSec: number | null; boosterStoppedSec: number | null;
};
type Recorder = {needsBooster: boolean; result?: Result; error?: string};
type ProbeWindow = Window & {__DEEP_BELT_PROBE__: FlightProbe; __gunshipFight: Recorder};

async function pressFor(page: Page, key: string, text: RegExp, timeout = 30_000) {
  await expect(async () => {
    await page.keyboard.press(key);
    await expect(page.getByText(text).first()).toBeVisible({timeout: 3000});
  }).toPass({timeout});
}

async function lockSelected(page: Page) {
  await expect(async () => {
    await page.keyboard.press('l');
    await expect.poll(() => targetPanel(page), {timeout: 3000}).toMatch(/Locked/);
  }).toPass({timeout: 90_000});
}

async function reachEncounter(page: Page, target: Target) {
  if (target === 'Ash') {
    await flyTo(page, 'Ash Drift');
    return;
  }
  if (target === 'Vael') {
    await flyTo(page, 'Harrow Outer Jump Gate');
    await pressFor(page, 'j', /Vael System ·/);
    await flyTo(page, 'Vael Belt');
    return;
  }
  await flyTo(page, 'Rift Anomaly');
  await pressFor(page, 'z', /STABILIZE CINDER RIFT/);
  await page.keyboard.press('Enter');
  await expect(page.getByText('Rift System ·')).toBeVisible();
  for (const stage of [2, 3]) await pressFor(page, '\\', new RegExp(`Advanced to Stage ${stage} -`));
  await pressFor(page, 'p', /Rift Pulse: Stage objectives revealed/);
  await page.getByText('Rift Sentinel 3', {exact: true}).click();
  await page.keyboard.press('q');
  await lockSelected(page);
  await page.keyboard.press('2');
  await expect(page.getByText(/Rift Sentinel neutralized/).first()).toBeVisible({timeout: 120_000});
}

async function selectOpponent(page: Page, target: Target) {
  if (target === 'Warden') {
    await page.getByTitle('Rift Warden', {exact: true}).click();
    await expect.poll(() => targetPanel(page)).toMatch(/Warden/);
    await page.keyboard.press('q');
  } else {
    if (target === 'Ash') {
      await page.waitForFunction(() => (window as unknown as ProbeWindow).__DEEP_BELT_PROBE__.ashPirate().isAlive, undefined, {timeout: 125_000});
    }
    await page.getByText('Ships', {exact: true}).click();
    await page.getByText('Heavy Pirate Frigate', {exact: true}).first().click();
    await expect.poll(() => targetPanel(page)).toMatch(/Heavy Pirate Frigate/);
  }
  await lockSelected(page);
}

// Sample on animation frames; turret counters advance inside the paid-shot callback, once per mount.
// On tow the game repairs the ship and resets the visual counters in the same tick.
async function fight(page: Page, c: GunshipCase, maxShield: number, previousEnd: number | null) {
  await selectOpponent(page, c.target);
  const startingMarks = (await readSave(page))!.marks;
  await page.evaluate(({target, maxShield, previousEnd}) => {
    const w = window as unknown as ProbeWindow;
    const probe = w.__DEEP_BELT_PROBE__;
    const readTarget = () => target === 'Vael' ? probe.vaelPirate() : target === 'Ash' ? probe.ashPirate() : probe.riftGuardians().find(g => g.kind === 'warden');
    const layers = ({shield, armor, hull}: Layers): Layers => ({shield, armor, hull});
    const hp = (p: Layers) => p.shield + p.armor + p.hull;
    const round = (n: number) => Math.round(n * 100) / 100;
    const recorder: Recorder = w.__gunshipFight = {needsBooster: false};
    let startMs: number | null = null;
    let start = probe.player();
    let previous = start;
    let startShots = probe.shipVisuals().weapons;
    let previousShots = startShots;
    let previousEnemyHp = 0;
    let minCap = start.capacitor;
    let weaponWait: Result['weaponWait'] = null;
    let boosterStartedSec: number | null = null;
    let boosterStoppedSec: number | null = null;
    const initialWarnings = new Set(probe.floatingTexts().filter(t => t.startsWith('LOW CAPACITOR')));
    function sample() {
      const p = probe.player();
      const now = performance.now();
      if (startMs === null) {
        if (!p.cannonActive) {
          start = p;
          startShots = probe.shipVisuals().weapons;
          requestAnimationFrame(sample);
          return;
        }
        startMs = now;
        minCap = start.capacitor;
      }
      const seconds = round((now - startMs) / 1000);
      const q = readTarget();
      const messages = probe.floatingTexts();
      for (const text of initialWarnings) if (!messages.includes(text)) initialWarnings.delete(text);
      const wait = messages.find(t => t.startsWith('LOW CAPACITOR') && !initialWarnings.has(t));
      if (wait && !weaponWait) weaponWait = {sec: seconds, message: wait};
      const ejected = target === 'Warden' && messages.includes('EMERGENCY EJECTION');
      const lost = p.docked || ejected;
      const current = lost ? previous : p;
      const turrets = lost ? previousShots : probe.shipVisuals().weapons;
      minCap = Math.min(minCap, current.capacitor);
      if (p.boosterActive && boosterStartedSec === null) boosterStartedSec = seconds;
      if (!lost && previous.boosterActive && !p.boosterActive && boosterStoppedSec === null) boosterStoppedSec = seconds;
      recorder.needsBooster = p.shield < maxShield && boosterStartedSec === null;
      if (lost || !q || q.isAlive === false) {
        recorder.result = {
          endMs: now, fightSec: seconds, gapSec: previousEnd === null ? null : round((startMs - previousEnd) / 1000),
          outcome: p.docked ? 'tow' : ejected ? 'ejection' : 'kill',
          startCap: round(start.capacitor), endCap: round(current.capacitor), minCap: round(minCap),
          startHp: layers(start), endHp: layers(current), hpLost: round(hp(start) - hp(current)),
          enemyHpLeft: lost ? previousEnemyHp : 0, lastInFlightSample: lost,
          shots: turrets.map((t, i) => ({id: t.id, shots: t.shotCount - startShots[i].shotCount})),
          weaponWait, boosterStartedSec, boosterStoppedSec,
        };
        return;
      }
      previous = p;
      previousShots = turrets;
      previousEnemyHp = hp(q);
      if (seconds > 180) recorder.error = 'encounter exceeded 180 seconds while armed';
      else requestAnimationFrame(sample);
    }
    requestAnimationFrame(sample);
  }, {target: c.target, maxShield, previousEnd});
  await page.keyboard.press('2');
  if (c.utility === 'booster') {
    await page.waitForFunction(() => {
      const s = (window as unknown as ProbeWindow).__gunshipFight;
      return s.needsBooster || s.result || s.error;
    }, undefined, {timeout: 185_000});
    const activeFight = await page.evaluate(() => !(window as unknown as ProbeWindow).__gunshipFight.result);
    if (activeFight) await page.keyboard.press('3');
  }
  await page.waitForFunction(() => {
    const s = (window as unknown as ProbeWindow).__gunshipFight;
    return s.result || s.error;
  }, undefined, {timeout: 185_000});
  const state = await page.evaluate(() => (window as unknown as ProbeWindow).__gunshipFight);
  expect(state.error).toBeUndefined();
  const result = state.result!;
  if (result.outcome === 'kill') {
    if (c.target === 'Warden') {
      await expect.poll(async () => (await readSave(page))?.riftRun?.done ?? []).toContain('rift_warden');
    } else {
      const bounty = c.target === 'Ash' ? ASH_PIRATE.bounty : VAEL_PIRATE.bounty;
      await expect.poll(async () => (await readSave(page))?.marks).toBe(startingMarks + bounty);
    }
  }
  expect(result.shots.map(w => w.id)).toEqual(c.guns);
  if (result.outcome === 'kill') expect(result.shots.some(w => w.shots > 0)).toBe(true);
  return result;
}

export function registerGunshipFights(record: (row: Record<string, unknown>) => void) {
  const cannon = 'light_cannon', lance = 'lance_driver';
  for (const target of ['Vael', 'Ash', 'Warden'] as const) {
    for (const guns of [[cannon, cannon], [lance, lance], [cannon, lance], ['lance_driver_ii']]) {
      const hull = guns.length === 2 ? 'halberd' : 'skirmisher';
      for (const piloting of hull === 'halberd' ? [1, 5] : [0]) {
        for (const cc of [0, 5]) {
          const utilities: Utility[] = ['empty', 'booster'];
          if (cc === 5 && piloting !== 5) utilities.push('relays');
          for (const utility of utilities) {
            const c = {target, guns, piloting, cc, utility};
            test(`gunship fight: ${target} ${guns.join('+')} GP${piloting} CC${cc} ${utility}`, async ({page}) => {
              test.setTimeout(600_000);
              const problems = watch(page);
              const slots = utility === 'relays' ? ['fire_control', 'fire_control_ii'] : [utility === 'booster' ? 'shield_booster' : null, null];
              const fitted = hull === 'halberd' ? [...slots, ...guns] : ['miner_mk1', ...slots, ...guns];
              const def = HULL_DEFINITIONS.find(h => h.id === hull)!;
              await openWithSave(page, {
                ...RICH, milestoneIndustrialistClaimed: true, missionIndex: 3, missionStatus: 'completed', hasGatePermit: true,
                activeHull: hull, activeHullId: hull, ownedHulls: ['ferrier', hull], capacitor: def.cap, cargoRiftSync: target === 'Warden' ? 1 : 0,
                skills: {gunnery: 5, shieldOp: 1, chargeControl: cc, gunshipPiloting: piloting},
                fitting: {hangar: {}, fitted, loadouts: {[hull]: fitted}},
              }, target === 'Warden' ? '?dev' : '');
              await enterGame(page);
              const initial = await page.evaluate(() => (window as unknown as ProbeWindow).__DEEP_BELT_PROBE__.player());
              expect(initial.capacitor).toBe(def.cap);
              await undock(page);
              await reachEncounter(page, target);
              const first = await fight(page, c, initial.shield, null);
              record({probe: 'gunship', ...c, hull, leg: 1, ...first});
              if (target === 'Ash' && cc === 5 && utility === 'booster' && first.outcome === 'kill') {
                if (await page.evaluate(() => (window as unknown as ProbeWindow).__DEEP_BELT_PROBE__.player().boosterActive)) await page.keyboard.press('3');
                const second = await fight(page, c, initial.shield, first.endMs);
                record({probe: 'gunship', ...c, hull, leg: 2, ...second});
              }
              expectClean(problems);
            });
          }
        }
      }
    }
  }
}
