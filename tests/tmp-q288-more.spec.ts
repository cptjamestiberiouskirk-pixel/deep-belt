import {gzipSync} from 'node:zlib';
import {expect, test, type Page} from '@playwright/test';
import {RIFT_STAGES} from '../constants';
import {PIXELS_PER_KM} from '../content/flight';
import {flightStats, type Frame} from './flight';
import {flyTo, launch, targetPanel} from './helpers';

// Q288, temporary: never merged. Two plays that the Supervisor asked for on 2026-12-28: a stop at container c3a with
// Sentinel 1 of stage 3 behind the ship, and the conduit dialog opened round a Sentinel that fights and one that flies
// home. They print what they record, one line a play, and judge nothing: a play fails only when it could not be recorded.
// The game's files are not touched. What the probe hook does not give (returning, fireTimer, the post) is read, and
// only read, from the live guardians, which React keeps in the App component's ref.

const BUILD = process.env.Q288_BUILD ?? '?';
const [ONE, TWO, THREE] = RIFT_STAGES;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const skills = (s: Record<string, number>) => ({skills: {mining: 0, laserTuning: 0, lowProfile: 0, gunnery: 0, chargeControl: 0, shieldOp: 0, boosterEfficiency: 0, armorLayering: 0, navigation: 0, cargoTrim: 0, haulerPiloting: 0, industrialPiloting: 0, commandPiloting: 0, refining: 0, droneOperation: 0, exoticPacking: 0, signalAnalysis: 0, signalRecovery: 0, armorMending: 0, ...s}});
const STURDY = {...skills({shieldOp: 5, armorLayering: 5}), fitting: {hangar: {}, fitted: ['miner_mk1', 'composite_armor', null, 'light_cannon'], loadouts: {}}};
const r2 = (x: number) => Math.round(x * 100) / 100;
type Spot = {x: number; y: number};
const km = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y) / PIXELS_PER_KM;
const player = (page: Page) => page.evaluate(() => (window as any).__DEEP_BELT_PROBE__.player());
const guardian = (page: Page, name: string) => page.evaluate((n) => (window as any).__DEEP_BELT_PROBE__.riftGuardians().find((g: any) => g.name === n), name);
/** Three jobs of ten plays each: plays 0 to 29. */
const playNo = (info: {repeatEachIndex: number}) => (Number(process.env.Q288_PART ?? 1) - 1) * 10 + info.repeatEachIndex;

/** Presses `key` until `check` holds. */
async function pressUntil(page: Page, key: string, check: () => Promise<void>, timeout = 30_000) {
  await expect(async () => {
    await page.keyboard.press(key);
    await check();
  }).toPass({timeout});
}

/** Into the Rift, on to `stage` with the ?dev key, and a pulse that shows what is there. */
async function enterStage(page: Page, stage: number) {
  await launch(page, {...STURDY, cargoRiftSync: 1}, '?dev');
  await flyTo(page, 'Rift Anomaly');
  await pressUntil(page, 'z', () => expect(page.getByText('STABILIZE CINDER RIFT')).toBeVisible({timeout: 3000}));
  await page.keyboard.press('Enter');
  await expect(page.getByText('Rift System ·')).toBeVisible({timeout: 30_000});
  for (let s = 2; s <= stage; s++) await pressUntil(page, '\\', () => expect(page.getByText(`Advanced to Stage ${s} -`).first()).toBeVisible({timeout: 3000}));
  await pressUntil(page, 'p', () => expect(page.getByText('Rift Pulse: Stage objectives revealed').first()).toBeVisible({timeout: 2000}), 40_000);
  // Keeps the live guardians at hand for the recorder.
  await page.evaluate(() => {
    const root = document.getElementById('root') as any;
    const key = Object.keys(root).find((k) => k.startsWith('__reactContainer$'));
    if (!key) throw new Error('no React container');
    const todo = [root[key], root[key].stateNode?.current];
    while (todo.length) {
      const f = todo.pop();
      if (!f) continue;
      for (let h = f.memoizedState; h && typeof h === 'object' && 'next' in h; h = h.next) {
        const list = h.memoizedState?.current;
        if (Array.isArray(list) && list[0]?.kind === 'sentinel' && 'homeX' in list[0]) (window as any).__q288 = h.memoizedState;
      }
      todo.push(f.sibling, f.child);
    }
    if (!(window as any).__q288) throw new Error('guardians not found');
  });
}

/** Picks a place from the list that the blocked warp shows, and flies to it. */
async function approach(page: Page, row: RegExp) {
  await page.keyboard.press('m');
  await expect(page.getByText('Warp Blocked').first()).toBeVisible();
  await page.getByText(row).first().click();
  await page.keyboard.press('q');
}
const arrive = (page: Page, at: Spot) => expect.poll(async () => km(await player(page), at), {timeout: 150_000, intervals: [100]}).toBeLessThan(1.9);

/** Flies at Sentinel `name` until the ship lies in its orbit, as tests/hostile-flight.spec.ts does. */
async function intoOrbit(page: Page, name: string) {
  const apart = async () => km(await guardian(page, name), await player(page));
  await page.getByText(name, {exact: true}).first().click();
  await expect.poll(() => targetPanel(page)).toMatch(/Sentinel/);
  await page.keyboard.press('q');
  await expect.poll(apart, {timeout: 150_000, intervals: [100]}).toBeLessThan(16);
  await page.keyboard.down('s');
  await page.waitForTimeout(2000);
  await page.keyboard.up('s');
  await expect.poll(apart, {timeout: 60_000}).toBeLessThan(4.5);
}

/** Shoots at the selected Sentinel until its health is at `left` or less, then holds fire. */
async function shoot(page: Page, name: string, left: number) {
  await pressUntil(page, 'l', () => expect.poll(() => targetPanel(page), {timeout: 3000}).toMatch(/Locked/), 90_000);
  await page.keyboard.press('2');
  await expect.poll(async () => { const g = await guardian(page, name); return g.shield + g.armor + g.hull; }, {timeout: 60_000, intervals: [30]}).toBeLessThanOrEqual(left);
  await page.keyboard.press('2');
  await expect.poll(async () => (await player(page)).cannonActive).toBe(false);
}

// t, ship x, y, health; then for each guardian: x, y, heading, shield, armor, hull, returning (1, 0, or null on main, which has no such flag), fireTimer.
type Row = {t: number; p: [number, number, number]; g: Record<string, [number, number, number, number, number, number, number | null, number]>; ui?: string | null; dialog: boolean};
type Plan = {sec: number; names: string[]; ui?: boolean; open?: {at: Spot; when: string | null; main: boolean; forSec: number; afterSec: number; giveUpSec: number}};

/**
 * Records every frame. With `open`, it presses Z in the first frame in which the ship is within 2 km of the conduit and
 * Sentinel `when` has given up (at once for null), and Escape `forSec` later, and goes on for `afterSec`.
 */
const record = (page: Page, plan: Plan) => page.evaluate(({sec, names, ui, open}) => new Promise<{rows: Row[]; openAt: number | null; closeAt: number | null}>((resolve, reject) => {
  const [w, probe] = [window as any, (window as any).__DEEP_BELT_PROBE__];
  const rows: Row[] = [];
  let [t0, openAt, closeAt, n] = [-1, null as number | null, null as number | null, 0];
  const key = (k: string) => document.body.dispatchEvent(new KeyboardEvent('keydown', {key: k, code: k === 'z' ? 'KeyZ' : k, bubbles: true, cancelable: true}));
  const find = (text: string) => document.evaluate(`//span[contains(., '${text}')]`, document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null).singleNodeValue;
  const step = (now: number) => {
    if (t0 < 0) t0 = now;
    const t = (now - t0) / 1000;
    const p = probe.player();
    if (p.docked) { reject(new Error(`the ship was lost at ${t.toFixed(1)} s`)); return; }
    const row: Row = {t, p: [p.x, p.y, p.shield + p.armor + p.hull], g: {}, dialog: Boolean(find('RIFT CONDUIT HORIZON'))};
    for (const g of w.__q288.current) if (g.isAlive && names.includes(g.name)) row.g[g.name] = [g.x, g.y, g.heading, g.shield, g.armor, g.hull, g.returning === undefined ? null : Number(g.returning), g.fireTimer];
    if (ui && n % 15 === 0) row.ui = `${find('/8.0s')?.textContent ?? ''}|${find('JAMMED (Guardian') ? 'JAMMED' : find('UPLOADING DATA') ? 'UPLOADING' : ''}`;
    n++;
    rows.push(row);
    if (open && openAt === null) {
      const g = open.when === null ? null : w.__q288.current.find((q: any) => q.name === open.when);
      const gaveUp = !g || (open.main ? Math.hypot(g.x - g.homeX, g.y - g.homeY) > 1500 : g.returning === true);
      if (gaveUp && Math.hypot(p.x - open.at.x, p.y - open.at.y) <= 100) { key('z'); openAt = t; }
      else if (t > open.giveUpSec) { reject(new Error(`no give-up seen in ${open.giveUpSec} s`)); return; }
    } else if (open && closeAt === null && t - openAt! >= open.forSec) { key('Escape'); closeAt = t; }
    if (open ? closeAt !== null && t - closeAt >= open.afterSec : t >= sec) resolve({rows, openAt, closeAt});
    else requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}), plan);

const say = (o: Record<string, unknown>) => console.log('Q288M ' + JSON.stringify({build: BUILD, ...o}));
function dump(kind: string, run: string, rows: Row[], every: number) {
  const names = Object.keys(rows[0].g);
  const text = gzipSync(JSON.stringify({names, rows: rows.filter((_, i) => i % every === 0).map((r) => [r2(r.t), ...r.p.map(r2), ...names.flatMap((n) => (r.g[n] ?? []).map((v) => (v === null ? null : Math.round(v * 10000) / 10000)))])}), {level: 9}).toString('base64');
  for (let i = 0; i * 4000 < text.length; i++) console.log(`Q288MDATA ${BUILD} ${kind} ${run} ${i} ${text.slice(i * 4000, (i + 1) * 4000)}`);
}
/** Where the ship stands to the give-up: on main a Sentinel goes home whenever it is itself past 30 km from its post. */
const homeward = (g: Row['g'][string], post: Spot) => (g[6] === null ? km({x: g[0], y: g[1]}, post) > 30 : g[6] === 1);

test('q288m c3a', async ({page}, info) => {
  test.setTimeout(420_000);
  const run = String(playNo(info));
  const [name, post, at] = ['Rift Sentinel 1', THREE.sentinels[0], THREE.caches.find((c) => c.id === 'c3a')!];
  await enterStage(page, 3);
  await intoOrbit(page, name);
  // Every other play shoots at it first; and each starts from another place on its orbit, of about 18 s.
  const shot = playNo(info) % 2 === 1;
  if (shot) await shoot(page, name, 100);
  await page.waitForTimeout(600 * playNo(info));
  await approach(page, /^Data Container C3A/);
  await arrive(page, at);
  const jammedAtStart = page.getByText('Upload Jammed').first();
  await pressUntil(page, 'z', () => expect(jammedAtStart.or(page.getByText('Telemetry Hack Started').first())).toBeVisible({timeout: 2000}));
  const {rows} = await record(page, {sec: 60, names: [name], ui: true});
  const frames: Frame[] = rows.map((r) => ({t: r.t * 1000, px: r.p[0], py: r.p[1], ships: [{id: name, x: r.g[name][0], y: r.g[name][1], heading: r.g[name][2]}]}));
  const reversals = (sec: number) => { const st = flightStats(frames.filter((f) => f.t <= sec * 1000), name, PIXELS_PER_KM); return Math.round(st.reversalsPerMin * st.seconds / 60); };
  const jam = rows.filter((r) => km({x: r.p[0], y: r.p[1]}, {x: r.g[name][0], y: r.g[name][1]}) <= 10).length / rows.length;
  let [ups, backs] = [0, 0];
  rows.forEach((r, i) => { const [is, was] = [homeward(r.g[name], post), i > 0 && homeward(rows[i - 1].g[name], post)]; if (is && !was) ups++; if (!is && was) backs++; });
  const ui = rows.filter((r) => r.ui !== undefined).map((r) => r.ui!);
  const last = rows[rows.length - 1];
  say({kind: 'c3a', run, shot, sec: r2(last.t), frames: rows.length, shipFromC3aKm: [Math.min, Math.max].map((f) => r2(f(...rows.map((r) => km({x: r.p[0], y: r.p[1]}, at))))), shipFromPostKm: r2(km({x: last.p[0], y: last.p[1]}, post)),
    ownFromPostMaxKm: r2(Math.max(...rows.map((r) => km({x: r.g[name][0], y: r.g[name][1]}, post)))), apartKm: [Math.min, Math.max].map((f) => r2(f(...rows.map((r) => km({x: r.p[0], y: r.p[1]}, {x: r.g[name][0], y: r.g[name][1]}))))),
    reversals20: reversals(20), reversals60: reversals(60), giveUps: ups, comesBack: backs, lost: r2(rows[0].p[2] - last.p[2]), healthAtStart: r2(rows[0].p[2]), jamShare: Math.round(jam * 10000) / 100,
    screen: {samples: ui.length, jammed: ui.filter((u) => u.endsWith('|JAMMED')).length, uploading: ui.filter((u) => u.endsWith('|UPLOADING')).length, progressMax: Math.max(0, ...ui.map((u) => Number(u.match(/([\d.]+)\/8/)?.[1] ?? 0)))}, done: await page.getByText('Data Container Hacked').count(),
    sentinelHealth: [rows[0], last].map((r) => r2(r.g[name][3] + r.g[name][4] + r.g[name][5]))});
  if (info.repeatEachIndex % 10 === 0) dump('c3a', run, rows, 3);
});

/** What a Sentinel did while the dialog was open, and after. The key event comes after a frame's step, so the freeze starts with the next one. */
function freeze(r: {rows: Row[]; openAt: number | null; closeAt: number | null}, name: string, post: Spot) {
  const g = (row: Row) => row.g[name];
  const still = r.rows.filter((x) => x.t >= r.openAt! && x.t <= r.closeAt!);
  const after = r.rows.filter((x) => x.t >= r.closeAt!);
  const most = (f: (a: Row) => number) => Math.max(...still.map((x) => Math.abs(f(x) - f(still[0]))));
  const steps = after.slice(1).map((x, i) => ({dt: x.t - after[i].t, move: Math.hypot(g(x)[0] - g(after[i])[0], g(x)[1] - g(after[i])[1]), turn: Math.abs(wrap(g(x)[2] - g(after[i])[2]))}));
  const end = after[after.length - 1];
  return {
    frozenFrames: still.length, dialogFrames: still.filter((x) => x.dialog).length,
    movedPx: most((x) => Math.hypot(g(x)[0] - g(still[0])[0], g(x)[1] - g(still[0])[1])), turnedRad: most((x) => g(x)[2]), healed: ([3, 4, 5] as const).map((i) => r2(most((x) => g(x)[i]))), health: g(still[0]).slice(3, 6).map((v) => r2(v!)),
    returning: [...new Set(still.map((x) => g(x)[6]))], timerAtOpen: r2(g(still[0])[7]), timerMaxAfterOneFrame: Math.max(...still.slice(1).map((x) => g(x)[7])),
    fromPostKm: r2(km({x: g(still[0])[0], y: g(still[0])[1]}, post)), fromShipKm: r2(km({x: g(still[0])[0], y: g(still[0])[1]}, {x: still[0].p[0], y: still[0].p[1]})),
    // At 60 frames a second a frame is one step of the game: 1.17 px at 70.4 px/s, and 0.025 rad at 1.5 rad/s.
    after: {stepMaxPx: r2(Math.max(...steps.filter((s) => s.dt < 0.0175).map((s) => s.move))), turnMaxRad: Math.round(Math.max(...steps.filter((s) => s.dt < 0.0175).map((s) => s.turn)) * 10000) / 10000, firstStepPx: r2(steps.find((s) => s.move > 0)?.move ?? 0),
      returning: [...new Set(after.map((x) => g(x)[6]))], endFromPostKm: r2(km({x: g(end)[0], y: g(end)[1]}, post)), endFromShipKm: r2(km({x: g(end)[0], y: g(end)[1]}, {x: end.p[0], y: end.p[1]})), endStepPx: r2(steps[steps.length - 1].move), endHealth: g(end).slice(3, 6).map((v) => r2(v!)),
      firstTimerOver: r2((after.find((x, i) => i > 0 && g(after[i - 1])[7] > 2 && g(x)[7] < 0.1)?.t ?? NaN) - r.closeAt!)},
  };
}
/** When the ship lost health, in seconds from the opening and from the closing of the dialog. */
const hits = (r: {rows: Row[]; openAt: number | null; closeAt: number | null}) => {
  const at = r.rows.filter((x, i) => i > 0 && x.p[2] < r.rows[i - 1].p[2] - 1).map((x) => x.t);
  return {open: at.filter((t) => t > r.openAt! && t <= r.closeAt!).map((t) => r2(t - r.openAt!)), after: at.filter((t) => t > r.closeAt!).map((t) => r2(t - r.closeAt!))};
};

test('q288m dialog-fight', async ({page}, info) => {
  test.setTimeout(420_000);
  const run = String(playNo(info));
  const name = 'Rift Sentinel 2';
  await enterStage(page, 1);
  // By way of c1b, past Sentinel 1.
  await approach(page, /^Data Container C1B/);
  await arrive(page, ONE.caches.find((c) => c.id === 'c1b')!);
  await intoOrbit(page, name);
  await shoot(page, name, 60);
  await approach(page, /^Rift Conduit \(/);
  await arrive(page, ONE.conduitPos!);
  await expect.poll(async () => km(await guardian(page, name), await player(page)), {timeout: 60_000}).toBeLessThan(4.5);
  await page.waitForTimeout(600 * playNo(info));
  const r = await record(page, {sec: 0, names: [name], open: {at: ONE.conduitPos!, when: null, main: BUILD === 'main', forSec: 5, afterSec: 15, giveUpSec: 5}});
  say({kind: 'dialog-fight', run, openAt: r2(r.openAt!), closeAt: r2(r.closeAt!), hits: hits(r), fights: freeze(r, name, ONE.sentinels[1])});
  if (info.repeatEachIndex % 10 === 0) dump('dialog-fight', run, r.rows, 1);
});

test('q288m dialog-home', async ({page}, info) => {
  test.setTimeout(420_000);
  const run = String(playNo(info));
  const [goes, fights] = ['Rift Sentinel 2', 'Rift Sentinel 3'];
  await enterStage(page, 2);
  // By way of c2b, past Sentinel 1.
  await approach(page, /^Data Container C2B/);
  await arrive(page, TWO.caches.find((c) => c.id === 'c2b')!);
  await intoOrbit(page, goes);
  await shoot(page, goes, 60);
  await page.waitForTimeout(600 * playNo(info));
  // The way to the conduit leads past Sentinel 3, which joins in, and Sentinel 2 gives up as the ship gets there.
  await approach(page, /^Rift Conduit \(/);
  const r = await record(page, {sec: 0, names: [goes, fights], open: {at: TWO.conduitPos!, when: goes, main: BUILD === 'main', forSec: 5, afterSec: 30, giveUpSec: 90}});
  say({kind: 'dialog-home', run, openAt: r2(r.openAt!), closeAt: r2(r.closeAt!), hits: hits(r), goesHome: freeze(r, goes, TWO.sentinels[1]), fights: freeze(r, fights, TWO.sentinels[2])});
  if (info.repeatEachIndex % 10 === 0) dump('dialog-home', run, r.rows, 1);
});
