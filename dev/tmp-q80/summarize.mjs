// node summarize.mjs <run.json>...  One line a run, then the verdict by the rule in the Q80 prompt.
import fs from 'node:fs';
const LIMIT = 2;
let recorded = 0, over = 0, ruledOut = 0;
for (const file of process.argv.slice(2)) {
  let d = null;
  try { d = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* reported below */ }
  const f = d?.phases?.flee;
  if (!f) { console.log(JSON.stringify({file, flee: 'NOT RECORDED'})); continue; }
  recorded++;
  const pass = f.frames.find((x) => x.shipToPostKm > d.leashKm);
  const third = f.reversals[2];
  const near = Math.min(...f.frames.map((x) => x.shipToSkiffKm));
  const r = (x, n = 3) => (x == null ? null : Number(x.toFixed(n)));
  const line = {file, reversals: f.reversals.length, orbit: d.phases.orbit.reversals.length, close: d.phases.close.reversals.length,
    startPostKm: r(f.frames[0].shipToPostKm), endPostKm: r(f.frames.at(-1).shipToPostKm), pass25At: r(pass?.t), nearestKm: r(near),
    list: f.reversals.map((x) => `${r(x.from, 2)}-${r(x.to, 2)}s ${r(x.rateRadS, 2)} rad/s`)};
  if (f.reversals.length > LIMIT) {
    over++;
    // Passed before the window that counted the third reversal began; "inside" is that window itself.
    line.leash = !pass ? 'NEVER PASSED' : pass.t <= third.from ? 'passed before the third' : pass.t <= third.to ? 'passed INSIDE the third window' : 'passed AFTER the third';
    if (line.leash !== 'passed before the third') ruledOut++;
  }
  console.log(JSON.stringify(line));
}
console.log(JSON.stringify({files: process.argv.length - 2, recorded, over2: over, over2NotPassedFirst: ruledOut,
  verdict: ruledOut ? 'RULED OUT (or read the INSIDE ones by hand)' : over ? 'CONFIRMED' : 'NOT REPRODUCED'}));
