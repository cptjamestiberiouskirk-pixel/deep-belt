import {gzipSync} from 'node:zlib';
import {expect, test, type Page} from '@playwright/test';
import {RIFT_STAGES} from '../constants';
import {PIXELS_PER_KM} from '../content/flight';
import {flightStats, recordFlight, STRAIGHT_RAD_S, WINDOW_S, type Frame} from './flight';
import {flyTo, launch, targetPanel} from './helpers';

// Q288, temporary: never merged. Plays the Rift Sentinel case of tests/hostile-flight.spec.ts (line
// 235) with the same save, keys, waits and recorder, and prints what it recorded, one line a case. It
// judges nothing: a run fails only when it could not be recorded. "leash" and "fight" are two more
// cases with the same Sentinel: led out past 30 km from its post, and shot at.

const BUILD = process.env.Q288_BUILD ?? '?';
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const skills = (s: Record<string, number>) => ({skills: {mining: 0, laserTuning: 0, lowProfile: 0, gunnery: 0, chargeControl: 0, shieldOp: 0, boosterEfficiency: 0, armorLayering: 0, navigation: 0, cargoTrim: 0, haulerPiloting: 0, industrialPiloting: 0, commandPiloting: 0, refining: 0, droneOperation: 0, exoticPacking: 0, signalAnalysis: 0, signalRecovery: 0, armorMending: 0, ...s}});
const fitting = (fitted: Array<string | null>) => ({fitting: {hangar: {}, fitted, loadouts: {}}});
const STURDY = {...skills({shieldOp: 5, armorLayering: 5}), ...fitting(['miner_mk1', 'composite_armor', null, 'light_cannon'])};
const POST = RIFT_STAGES[0].sentinels[0];
const NAME = 'Rift Sentinel 1';
const r2 = (x: number) => Math.round(x * 100) / 100;
const km = (a: {x: number; y: number}, b: {x: number; y: number}) => Math.hypot(a.x - b.x, a.y - b.y) / PIXELS_PER_KM;
const player = (page: Page) => page.evaluate(() => (window as any).__DEEP_BELT_PROBE__.player());
const sentinel = (page: Page) => page.evaluate((n) => (window as any).__DEEP_BELT_PROBE__.riftGuardians().find((g: any) => g.name === n), NAME);
const hp = (p: {shield: number; armor: number; hull: number}) => r2(p.shield + p.armor + p.hull);
const overviewKm = async (page: Page, name: string) => {
  const m = (await page.innerText('body')).match(new RegExp(`${name}\\s+([\\d.]+) km`));
  return m ? Number(m[1]) : Infinity;
};
async function turnTo(page: Page, angle: () => Promise<number>) {
  for (let i = 0; i < 60; i++) {
    const want = await angle();
    const d = wrap(want - (await player(page)).heading);
    if (Math.abs(d) < 0.12) return;
    const key = d > 0 ? 'd' : 'a';
    await page.keyboard.down(key);
    await page.waitForTimeout(Math.max(30, Math.min(200, Math.abs(d) * 150)));
    await page.keyboard.up(key);
  }
}
const bearing = (page: Page, away: boolean) => async () => {
  const [h, p] = [await sentinel(page), await player(page)];
  return Math.atan2(h.y - p.y, h.x - p.x) + (away ? Math.PI : 0);
};

async function reach(page: Page) {
  await launch(page, {...STURDY, cargoRiftSync: 1});
  await flyTo(page, 'Rift Anomaly');
  await expect(async () => {
    await page.keyboard.press('z');
    await expect(page.getByText('STABILIZE CINDER RIFT')).toBeVisible({timeout: 3000});
  }).toPass({timeout: 30_000});
  await page.keyboard.press('Enter');
  await expect(page.getByText('Rift System ·')).toBeVisible({timeout: 30_000});
  await page.keyboard.press('p');
  await expect(page.getByText('Rift Pulse: Stage objectives revealed').first()).toBeVisible();
  await page.getByText(NAME, {exact: true}).click();
  await page.keyboard.press('q');
  await expect.poll(() => overviewKm(page, NAME), {timeout: 120_000, intervals: [250]}).toBeLessThan(16);
  await page.keyboard.down('s');
  await page.waitForTimeout(2000);
  await page.keyboard.up('s');
  await expect.poll(() => overviewKm(page, NAME), {timeout: 60_000}).toBeLessThan(4.5);
}

/** flightStats' windows (tests/flight.ts lines 53 to 66): each one's turn rate, and which were counted as reversals. */
function windowsOf(frames: Frame[]) {
  const s = frames.map((f) => ({t: f.t / 1000, h: f.ships[0]?.heading, post: f.ships[0] ? km(f.ships[0], POST) : NaN})).filter((f) => f.h !== undefined) as {t: number; h: number; post: number}[];
  const turns: {t: number; d: number}[] = [];
  for (let i = 1; i < s.length; i++) if (s[i].t - s[i - 1].t > 0) turns.push({t: s[i].t, d: wrap(s[i].h - s[i - 1].h)});
  const list: {rate: number; reversal: boolean; postKm: number}[] = [];
  let last = 0;
  for (let w0 = s.length ? s[0].t : 0, end = s.length ? s[s.length - 1].t : 0; w0 + WINDOW_S <= end; w0 += WINDOW_S) {
    const rate = turns.filter((x) => x.t > w0 && x.t <= w0 + WINDOW_S).reduce((a, x) => a + x.d, 0) / WINDOW_S;
    const dir = rate > STRAIGHT_RAD_S ? 1 : rate < -STRAIGHT_RAD_S ? -1 : 0;
    list.push({rate: r2(rate), reversal: dir !== 0 && last !== 0 && dir !== last, postKm: r2(s.find((x) => x.t >= w0)!.post)});
    if (dir !== 0) last = dir;
  }
  return list;
}

function report(kind: string, phase: string, run: string, frames: Frame[], extra: Record<string, unknown> = {}) {
  const id = frames.find((f) => f.ships.length)?.ships[0].id ?? '';
  const st = flightStats(frames, id, PIXELS_PER_KM);
  const reversals = Math.round(st.reversalsPerMin * st.seconds / 60);
  const w = windowsOf(frames);
  expect(w.filter((x) => x.reversal).length, `${phase}: this count equals flightStats'`).toBe(reversals);
  const post = frames.map((f) => km(f.ships[0], POST));
  const between = frames.map((f) => km(f.ships[0], {x: f.px, y: f.py}));
  const crossings = post.filter((d, i) => i > 0 && (d > 30) !== (post[i - 1] > 30)).length;
  console.log('Q288 ' + JSON.stringify({build: BUILD, kind, phase, run, reversals, sec: st.seconds, frames: st.frames, p95: st.p95DegS, max: st.maxDegS, nearestKm: r2(Math.min(...between)), medianKm: st.medianKm, postMaxKm: r2(Math.max(...post)), shipPostMaxKm: r2(Math.max(...frames.map((f) => km({x: f.px, y: f.py}, POST)))), crossings, ...extra, w: w.map((x) => `${x.reversal ? '*' : ''}${x.rate}`).join(' ')}));
  // The whole recording of every run that goes over the limit, and of every tenth run.
  if (reversals > 2 || Number(run.split('.')[1]) % 10 === 0) {
    const rows = frames.map((f) => [f.t, f.ships[0]?.x, f.ships[0]?.y, f.ships[0]?.heading, f.px, f.py].map((x) => (x === undefined ? null : Math.round(x * 10000) / 10000)));
    const text = gzipSync(JSON.stringify(rows), {level: 9}).toString('base64');
    for (let i = 0; i * 4000 < text.length; i++) console.log(`Q288DATA ${BUILD} ${kind} ${phase} ${run} ${i} ${text.slice(i * 4000, (i + 1) * 4000)}`);
  }
}
const runId = (info: {repeatEachIndex: number}) => `${process.env.Q288_PART ?? 0}.${info.repeatEachIndex}`;

test('q288 case', async ({page}, info) => {
  test.setTimeout(300_000);
  const run = runId(info);
  await reach(page);
  await page.waitForTimeout(3000);
  for (const [phase, sec] of [['orbit', 15], ['close', 8], ['flee', 8]] as const) {
    if (phase !== 'orbit') {
      await page.keyboard.down('s');
      await page.waitForTimeout(1500);
      await page.keyboard.up('s');
      await turnTo(page, bearing(page, phase === 'flee'));
      await page.keyboard.down('w');
    }
    const was = await player(page);
    const frames = await recordFlight(page, 'riftGuardians', sec, NAME);
    if (phase !== 'orbit') await page.keyboard.up('w');
    const is = await player(page);
    report('case', phase, run, frames, {hpBefore: hp(was), hpAfter: hp(is)});
  }
});

test('q288 leash', async ({page}, info) => {
  test.setTimeout(300_000);
  const run = runId(info);
  await reach(page);
  // Away from its post with the Sentinel behind, for a time that differs from run to run, then stop there.
  await turnTo(page, async () => { const p = await player(page); return Math.atan2(p.y - POST.y, p.x - POST.x); });
  await page.keyboard.down('w');
  const flying = await recordFlight(page, 'riftGuardians', 11 + (info.repeatEachIndex % 5), NAME);
  await page.keyboard.up('w');
  report('leash', 'away', run, flying);
  const parked = await recordFlight(page, 'riftGuardians', 20, NAME);
  report('leash', 'parked', run, parked, {endPostKm: r2(km(parked[parked.length - 1].ships[0], POST))});
});

test('q288 fight', async ({page}, info) => {
  test.setTimeout(300_000);
  const run = runId(info);
  await reach(page);
  await expect(async () => {
    await page.keyboard.press('l');
    await expect.poll(() => targetPanel(page), {timeout: 3000}).toMatch(/Locked/);
  }).toPass({timeout: 90_000});
  const start = await player(page);
  const t0 = await page.evaluate(() => performance.now());
  await page.keyboard.press('2');
  // From the first shot to the kill, on the page's own clock.
  const end = await page.evaluate(({name, limitMs}) => new Promise<any>((resolve) => {
    const probe = (window as any).__DEEP_BELT_PROBE__;
    const began = performance.now();
    const d: number[] = [];
    let last = probe.player();
    const look = () => {
      const [g, p] = [probe.riftGuardians().find((x: any) => x.name === name), probe.player()];
      if (g) d.push(Math.hypot(g.x - p.x, g.y - p.y));
      if (!g || p.docked || performance.now() - began > limitMs) resolve({at: performance.now(), killed: !g, docked: p.docked, player: p.docked ? last : p, min: Math.min(...d), max: Math.max(...d), mean: d.reduce((a, b) => a + b, 0) / d.length});
      else { last = p; requestAnimationFrame(look); }
    };
    look();
  }), {name: NAME, limitMs: 120_000});
  console.log('Q288 ' + JSON.stringify({build: BUILD, kind: 'fight', phase: 'fight', run, killed: end.killed, docked: end.docked, sec: r2((end.at - t0) / 1000), hpBefore: hp(start), hpAfter: hp(end.player), lost: r2(hp(start) - hp(end.player)), minKm: r2(end.min / PIXELS_PER_KM), meanKm: r2(end.mean / PIXELS_PER_KM), maxKm: r2(end.max / PIXELS_PER_KM)}));
});
