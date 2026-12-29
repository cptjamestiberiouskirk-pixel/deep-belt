# LESSONS

A dated log of what went wrong while working on Deep Belt, newest first. For development only: the build (`dist/`) never includes it. When to add, promote or close an entry: `PLAYBOOK.md`, "The lessons check".

Format, checked by `node dev/lessons.mjs --check`. A field's text may go on over indented lines.

```
## YYYY-MM-DD: short title
- What went wrong:
- Why:
- Rule going forward:
- Evidence: a commit, a file and the text to search for, a test, a run, or the user's words
- Status: open | promoted to PLAYBOOK "<section>" | closed: <why the rule no longer holds>
```

## 2026-12-28: A leash was changed for the fight alone, and it was also what guarded the containers
- What went wrong: the first fix for the Sentinel's leash let it go home once the ship was past 30 km too. Three data containers lie 32.6 to 33.9 km from a post. On main a Sentinel that followed the ship there jammed the upload the whole time, by turning round at 30 km and coming back, and with the fix the ship could upload there in peace. A review found it; no test did.
- Why: the back and forth at the leash was taken for a fault and nothing else. Nobody asked what else depended on a Sentinel being near, and the upload's 10 km jamming range stands in another part of App.tsx.
- Rule going forward: before a rule for where a hostile goes is changed, every place in App.tsx that reads that hostile's distance is listed (fire, jamming, drones, locks), and each is measured before and after at the places on the map where it matters.
- Evidence: the "guard" tests in tests/rift-sentinel.spec.ts; content/rift-sentinel.ts sentinelGiveUpKm.
- Status: open

## 2026-12-28: Tests that flew a copy of the game's loop missed 7 of 9 faults put into the loop
- What went wrong: the tests for the Sentinel's leash stepped a Sentinel of their own, with the game's steering and leash functions but a copy of the loop round them. A review put 9 faults into the loop in App.tsx, such as no repair on the way home, and 7 passed every test.
- Why: only the functions were the game's. A few text searches in App.tsx stood in for the rest, and those see that a line is there, not what the loop does.
- Rule going forward: what a hostile does in a frame is a function in content/ that App.tsx calls and the tests step. New tests for it are checked by planting faults in that function, and each fault has to fail a test.
- Evidence: content/rift-sentinel.ts stepSentinel; the "frame", "leash" and "wiring" tests in tests/rift-sentinel.spec.ts.
- Status: open

## 2026-12-28: A new played test waited on the Sentinel's place where its claim was about the ship's
- What went wrong: the played leash test let go of the thrust as the Sentinel passed 30 km from its post, and then expected it to go home. It never did in 2 of 8 plays (run 52381841051), 3 of 8 (run 52389827408) and 13 of 32 with a log: the ship had stopped at 29.5 to 29.9 km, where the fight goes on by design.
- Why: a Sentinel circles the ship 4 km off, so it can be past a line that the ship has not reached. The first 16 runs of the test passed because the Sentinel happened to be behind the ship.
- Rule going forward: a played test waits for the very thing its claim depends on, and a new one is played at least 30 times before it is pushed. A failure is read from a log of both ships' places before the game or the test is changed.
- Evidence: the "in the Rift" test in tests/rift-sentinel.spec.ts; GitHub runs 52381841051 and 52389827408, where job "newtest fix 1" logs 3 failed and is green all the same, because the temporary script only wrote down the exit code.
- Status: open

## 2026-12-28: The Sentinel's swing was fixed for the one ship speed that the test flies
- What went wrong: with the ship's speed in its steering the Sentinel no longer went over the reversal limit in 648 simulated charges, but only with an empty Ferrier at top speed. With the ship at 0.75 to 0.8 of that speed it still went over in 264 to 310 of the same charges (309 to 346 on main). A review that varied the speed found it.
- Why: the played test and the first simulated grid both flew one speed. A Sentinel flies at 0.8 of a Ferrier's top speed, and behind a ship about as fast as itself it closes slowly and turns too far and back. A loaded hold or Rift decay brings a ship there.
- Rule going forward: a hostile's steering is stepped with the ship at several speeds on each side of the hostile's own, not only at top speed.
- Evidence: the "charge: at ... of a Ferrier's top speed" tests in tests/rift-sentinel.spec.ts.
- Status: open

## 2026-12-28: A steering fix that passed every test made the Sentinel hit a fleeing ship more
- What went wrong: the second fix for the Sentinel's swing looked 0.2 s ahead for any movement of the ship. All tests passed, and no play in 500 went over the reversal limit. A ship that fled lost 17.8 health in 8 s in place of 12.1, as the Sentinel kept it inside its 7 km fire range longer. Only the health counted before and after each play showed it.
- Why: the fights that were compared first had the ship parked, where a look-ahead changes nothing. The reversal count and the median distance (6.9 km in place of 7.2) gave no sign that a bolt more was fired.
- Rule going forward: a change to how a hostile steers is compared before and after by the health the ship loses in each flight case (orbit, close and flee), not only by reversals, distances and a parked fight.
- Evidence: the "flee" test in tests/rift-sentinel.spec.ts; GitHub runs 52356751804 (main) and 52364052357 (that fix).
- Status: open

## 2026-12-28: The Rift Sentinel test failed now and then on a swing that was in every charge
- What went wrong: "flight: the Rift Sentinel turns smoothly" in tests/hostile-flight.spec.ts counted three reversals in CI and passed on the retry, so it looked like a rare event. On main it went over in 19 of 500 plays, but the Sentinel swung back in all 67 plays that were recorded frame by frame, by up to 3.3 degrees.
- Why: a reversal is counted over quarter-second windows, at 0.1 rad/s or more. A small swing passes that only when it falls well inside a window, so the count says how often it was caught, not how often it happened.
- Rule going forward: when a reversal count fails now and then, the swing itself is measured in recordings of plays that passed as well as of ones that failed, before the cause is called rare or the test is called wrong.
- Evidence: tests/fixtures/rift-sentinel-charges.json and the "recorded play" test in tests/rift-sentinel.spec.ts; GitHub run 52356751804.
- Status: open

## 2026-12-28: A look-ahead that used the hostile's own speed shook its turn rate, and no test saw it
- What went wrong: the first fix for the Sentinel's swing steered by the distance 0.2 s ahead, worked out from the ship's speed and its own. Near a ship on the move its turn rate then went up and down from frame to frame, in up to 1,092 of 1,200 simulated frames. All tests passed; a review found it.
- Why: a hostile's speed points where it heads, so its target heading depended on its heading. The reversal count adds up a quarter second, where that shaking cancels out, and near a parked ship it does not happen.
- Rule going forward: a hostile's own speed goes into its steering only for a time short enough that the turn rate stays steady (0.07 s for the Sentinel, where 0.15 s shook), and such a change is checked for turn-rate changes from frame to frame with the ship moving at several speeds.
- Evidence: the "steady" test in tests/rift-sentinel.spec.ts, which flies that first version too and sees it shake.
- Status: open

## 2026-12-28: A leash with one limit sent the Sentinel back and forth, and so did a margin on it
- What went wrong: a Rift Sentinel gave up the fight past 30 km from its post and took it up again inside 30 km, so with a ship stopped out there it crossed the line 8 or 9 times in 20 s, in 30 of 30 plays on main. In simulation a margin of 1, 3 or 5 km for coming back made it turn about 10 to 21 times a minute near a ship parked 28 to 31 km out.
- Why: the rule looked only at the hostile's own distance, which its own flight changes. Giving up takes it back inside, and fighting takes it out again.
- Rule going forward: a rule that ends a fight and one that starts it again also depend on where the ship is, so that the hostile's own flight can't undo them. Both are stepped with the ship parked on each side of the limit.
- Evidence: content/rift-sentinel.ts sentinelReturns; the "leash" tests in tests/rift-sentinel.spec.ts; GitHub run 52356751804.
- Status: open

## 2026-12-24: The Skiff hung still between two directions that cancelled out
- What went wrong: in 8 of 120 recorded arrivals at the Vael gate the Skiff hung still at 13.18 km from the parked ship and never fought. Two of the tests that wait for its first shot passed on a retry, so it looked like a slow runner.
- Why: out of a fight it steered by a blend of "to its post" and "away from the ship", and a blend of two directions has a point where they cancel. A test did check the Skiff's course more than 12 km from a parked ship, but only at 12.5, 13, 13.9, 14.1 and 20 km. It hung still at 13.18 km, which none of them hit, and no test checked that it came back to fight. The game test with an unprovoked Skiff and a quiet ship (tests/orbit-and-combat.spec.ts, search "keeps a quiet ship outside fire range") would pass a Skiff standing still past its fire range, as it asserts only no shot, a least distance over that range and at most 2 crossings of it. PR 16 took the blend away only for parked ships that the Skiff would fight; it still steers by it near the ships it keeps off (`skiffKeepsOff`).
- Rule going forward: a steering rule that adds two directions is stepped from a grid of starts with the ship parked, and with it moving at several speeds. The test checks that the hostile doesn't cross its range back and forth, and that it doesn't stop short unless it is meant to keep off that ship.
- Evidence: tests/skiff-arrival.spec.ts; GitHub runs 51611875261 (before) and 51616927902 (after).
- Status: open

## 2026-12-23: The Skiff blend that ended a back-and-forth added a swing at the leash
- What went wrong: 3b1032b replaced a hard switch at 12 km with a blend, and the Skiff then reversed three times in 5 of 23 recorded flee runs, over the limit of 2 in tests/hostile-flight.spec.ts. CI passed on retry, so it looked like a flaky test.
- Why: the test added with it uses a parked ship, not one flying off past the 25 km leash, where "away from the ship" and "to the post" pull to different sides.
- Rule going forward: a change to a hostile's steering out of a fight is recorded frame by frame with the ship flying off past the leash as well as parked, and a reversal count that fails only now and then is recorded before it is called flaky.
- Evidence: tests/skiff-course.spec.ts, the first test and its recorded starts; GitHub runs 51471419421 and 51477649296.
- Status: open

## 2026-12-08: A matching lock and selection hid a mining target bug
- What went wrong: the first mining check delivered 50 Rare Ore Crystal and missed the reported zero in Market.
- Why: the check locked the same asteroid it selected. With Ferrite locked first, selecting a Rare Crystal updated the Target card while Mine still harvested Ferrite.
- Rule going forward: start a mining target-change test with another ore locked, select the new asteroid, and check both ore quantities after docking.
- Evidence: tests/space.spec.ts covers the selected rare crystal with a previous Ferrite lock and reads the Harrow Market row.
- Status: open

## 2026-12-06: A new station card shifted three keyboard test routes
- What went wrong: the Lance Driver purchase and two Gantry build tests selected neighboring cards after the Market and Fabricator gained a blueprint copy.
- Why: the tests counted upward from the first row using the previous length of each list.
- Rule going forward: when testing wraparound navigation, derive the key count from the rendered list and target card. Verify the purchase or build through the save.
- Evidence: tests/lance.spec.ts and tests/lategame.spec.ts call wrapUpToCard. The initial full-suite.log in E:/DevTemp/deep-belt-hull-copy-20261206 records the three failures.
- Status: open

## 2026-12-06: The Hull Plate copy showed a placeholder in the Market
- What went wrong: the copy could be bought and fabricated, but the Market card showed a dark square at both viewport sizes.
- Why: the card passed the inventory key hullPlate to an icon lookup indexed by Fabricator recipe ID.
- Rule going forward: give MarketItemIcon the recipe asset key when a Market card reuses Fabricator art, and check that its image decoded on the scrolled card.
- Evidence: tests/station.spec.ts, “salvage copy: buy two runs”; the first focused run's market-1280.png and market-800.png in E:/DevTemp/deep-belt-hull-copy-20261206/focused.
- Status: open

## 2026-12-04: A pirate kill probe missed the bounty toast after the wallet had been credited
- What went wrong: the Vael pilot finished its combat window but the post-fight assertion never saw the bounty banner. The failure snapshot showed the wreck and wallet at 500,600 after starting at 500,000.
- Why: a toast is transient. Starting to look for it after the frame recorder finishes can miss a kill the game already recorded.
- Rule going forward: confirm a pirate kill with the target's death and the exact wallet increase. Confirm a guardian kill with its id in the Rift run's done list.
- Evidence: In the Step 3 Vael pilot, the wallet rose from 500,000 to 500,600 MARKS while the wait for “VAEL BOUNTY CLAIMED” timed out (pilot2-error.md and pilot2.log). The probe in 1739b94 checks the wallet increase after a kill.
- Status: open

## 2026-12-04: The Codex sandbox looked for Chromium in an empty per-command cache
- What went wrong: Playwright built and served the game, then failed in browserType.launch before the first pilot fight.
- Why: the sandbox resolved LocalAppData to a per-command package directory. The matching Chromium headless shell was already installed in the Windows user's ms-playwright cache.
- Rule going forward: when launch reports a missing executable, compare its revision with playwright-core/browsers.json and the installed user cache. Set PLAYWRIGHT_BROWSERS_PATH to the matching cache for the run.
- Evidence: The Step 3 pilot stopped at browserType.launch before the first fight. Its missing executable path pointed into the sandbox’s per-command cache for chromium_headless_shell-1255 (pilot-error.md).
- Status: open

## 2026-11-29: The lessons gate never saw long Lessons checked lines and let the first of two calls through
- What went wrong: in one session no "Lessons checked:" line reached the transcript, so the gate could not see it, while a Write of .github/CODEOWNERS before any such line got past the gate unchecked.
- Why: Claude Code left out of the session .jsonl every mid-turn text block longer than about 200 characters (the longest kept was 180, the shortest dropped about 230; text that ends a turn is kept at any length). And the first tool call of a message holding several calls runs its PreToolUse hook before that call's record is on disk, so lessons-gate.mjs (0.4.0) waits its 300 ms (POLL_FOR), finds no record and lets the call through at line 1618.
- Rule going forward: write each "Lessons checked:" line as its own short text block under 150 characters, one or two titles per line, repeating the line as needed; send each edit, commit or push the gate covers as the only tool call in its message.
- Evidence: plugins/lessons-learned/hooks/lessons-gate.mjs lines 41 (POLL_FOR) and 1618 in cptjamestiberiouskirk-pixel/lessons-learned at ef7c97d (v0.4.0); a git commit with nothing staged was denied when sent alone and passed as the first of two calls; both gaps reported to Claude Code through /bug on 2026-11-29.
- Status: open

## 2026-11-29: A gate probe used git commit --dry-run, which the gate exempts
- What went wrong: to test whether the lessons gate runs, a git commit --dry-run was sent; it passed, and the pass was first read as the gate not running.
- Why: the probe was chosen before reading walk() in lessons-gate.mjs, which skips --dry-run, -h and --help on purpose (line 990).
- Rule going forward: before probing a hook or gate, read the code that classifies the probe's input, and pick an input it treats as the real case but that changes nothing (a git commit with nothing staged).
- Evidence: plugins/lessons-learned/hooks/lessons-gate.mjs line 990 in cptjamestiberiouskirk-pixel/lessons-learned at ef7c97d (v0.4.0); the dry-run passed and a plain git commit with nothing staged was denied.
- Status: open

## 2026-11-28: Replacing the in-flight hardpoint icon loop left drawModuleCanvasGlyph unused and failed oxlint
- What went wrong: npm run lint reported Function 'drawModuleCanvasGlyph' is declared but never used at App.tsx:2926 after replacing the 13px hardpoint badge loop with drawShipFittedUtilityModules.
- Why: only the call site inside drawSpaceScene was removed without grepping App.tsx for other references to drawModuleCanvasGlyph.
- Rule going forward: when replacing a call site in App.tsx, grep for every helper it called and remove helpers whose reference count drops to zero before running lint.
- Evidence: task-1923 oxlint error at App.tsx:2926:10.
- Status: open

## 2026-11-28: Leaving a mistuned mining test at d=2 shattered the asteroid in 5.1s under 1000ms poll backoff
- What went wrong: tests/warp-mining-fx.spec.ts:71 failed once under full 4-worker load with "Asteroid shattered" when the nearest rock rolled FREQ 3 while the laser started at FREQ 1 (d=2).
- Why: App.tsx (search `16.0 * (1 + prevHeat / 100)`) accumulates strain at 16*(1+heat/100)/s at d=2 (~5.1s to 100%), while expect.poll backed off to 1000ms intervals during auto-approach and tuneLaser took two 250ms+ IPC steps while firing.
- Rule going forward: when testing mistuned mining visuals or heat on a non-protected rock, pre-set the laser to d=1 (|laser-rock| === 1) while off and pass short poll intervals ([100, 200]) before tuning back to d=0.
- Evidence: task-1567 test-failed-1.png ("Asteroid shattered", FREQ 3/3) vs App.tsx (search `16.0 * (1 + prevHeat / 100)`).
- Status: open

## 2026-11-28: Grepping only keyboard.press('d') when moving the Drones hotkey missed pressUntil(page, 'd') in lategame.spec.ts
- What went wrong: four drone tests in tests/lategame.spec.ts failed on the full suite run because deployDrone and bandwidth still called pressUntil(page, 'd', ...) after Drones moved from [D] to [B].
- Why: the pre-test grep searched for keyboard.press('d') instead of grepping for the panel's rendered heading ('DRONE CONTROL BAY') across tests/.
- Rule going forward: when changing a screen or panel's hotkey, grep tests/ for that panel's rendered heading as well as keyboard.press('<oldKey>') so wrapper helpers like pressUntil are updated too.
- Evidence: task-1539 failures at tests/lategame.spec.ts:498 and 516 vs Select-String -Path 'tests/*' -Pattern 'DRONE CONTROL BAY'.
- Status: promoted to PLAYBOOK "Changing screen text or hotkeys"

## 2026-11-28: Guessing 'WARP DESTINATIONS' instead of reading warpTo() failed the space panel toggle test
- What went wrong: tests/space.spec.ts failed at panel on m expecting getByText('WARP DESTINATIONS') whereas the warp modal heading is 'Warp to…'.
- Why: the warp panel heading was written from memory instead of checking warpTo() in tests/helpers.ts (PLAYBOOK "Text assertions").
- Rule going forward: check existing helpers or rendered text in tests/helpers.ts before writing any panel heading assertion.
- Evidence: task-1492 failure at tests/space.spec.ts:184 vs tests/helpers.ts, `warpTo`.
- Status: promoted to PLAYBOOK "Text assertions"

## 2026-11-28: Cancelling npm run lint at 30 seconds mistook a 43-second Windows scan for a hang
- What went wrong: three npm run lint tasks were cancelled after 20 to 32 seconds assuming oxlint had hung on stdin or sandbox threads, whereas an earlier completed run in task-105 showed oxlint takes 43 seconds on this workspace on Windows.
- Why: TESTING.md's "under a second" parenthetical was taken literally instead of checking prior task timing in transcript.jsonl before killing a running linter.
- Rule going forward: give npm run lint at least 90 seconds to complete on Windows before suspecting a hang, and check prior run durations in the transcript before cancelling.
- Evidence: transcript.jsonl step 120 task-105 ("Finished in 43.0s on 80 files with 121 rules using 16 threads").
- Status: open

## 2026-11-28: Overwriting a spec with write_file turned its line endings from CRLF to LF
- What went wrong: rewriting tests/tutorial.spec.ts with write_file changed its working-tree line endings from w/crlf to w/lf.
- Why: write_file writes the literal string's LF newlines instead of preserving the existing file's CRLF convention.
- Rule going forward: after overwriting a tracked .ts, .tsx or .md file with write_file, normalize it back to CRLF and confirm with git ls-files --eol before running tests or committing.
- Evidence: git ls-files --eol tests/tutorial.spec.ts reported i/lf w/lf after write_file.
- Status: promoted to PLAYBOOK "Editing files with a script"

## 2026-11-28: Adding retroThrust to playerRef missed the full object reset in handleRestartRun
- What went wrong: adding retroThrust: false to playerRef's initial literal failed tsc at App.tsx:9009 where playerRef.current is reassigned to a fresh object literal on run reset.
- Why: only const playerRef = useRef({ was searched before editing, missing playerRef.current = { reassignments.
- Rule going forward: when adding a field to a ref object in App.tsx, grep for <refName>.current = as well as const <refName> = before editing.
- Evidence: step 1280 typecheck error TS2741 at App.tsx(9009,7).
- Status: open

## 2026-11-28: Corridor E-key test polled corridor().captain.x instead of corridor().captainX
- What went wrong: tests/station.spec.ts and scratch/capture-bugs-tutorial.mjs timed out polling window.__DEEP_BELT_PROBE__.corridor()?.captain?.x <= 315 because corridor() spreads lastRenderedCorridorRef.current with flat numeric field captainX, not a nested captain object.
- Why: the probe property name was guessed from player() instead of reading lastRenderedCorridorRef in App.tsx before writing the assertion.
- Rule going forward: read the exact object literal returned by a __DEEP_BELT_PROBE__ getter in App.tsx in the same turn before referencing any of its fields in a spec or script.
- Evidence: task-855 failure at tests/station.spec.ts:353 vs App.tsx (captainX: 640 in lastRenderedCorridorRef).
- Status: open

## 2026-11-28: Calling settle() in the station corridor did not wait for Vance's speech bubble typewriter
- What went wrong: tests/tutorial.spec.ts called settle(page) and pressed Enter once on Step 1, which called finishTypewriterDialogue() instead of advanceDialogue() and left coachStep at 1.
- Why: settle(page) in tests/helpers.ts waits for TerminalDialogueStrip's "[Enter] Skip" prompt, which is absent on the docked corridor speech bubble while Vance's 89-character welcome is typing.
- Rule going forward: when advancing docked corridor speech-bubble dialogue in a test, wait for the end of the rendered line with toBeVisible() (PLAYBOOK "Text assertions" step 2) before pressing Enter rather than relying on settle(page).
- Evidence: task-855 failure at tests/tutorial.spec.ts:14 (Expected: 2, Received: 1 while typedDialogueLen < currentCorridorSpeechText.length).
- Status: promoted to PLAYBOOK "Text assertions"

## 2026-11-28: A one-line edit_file Target matched three getSystemPois call sites in App.tsx
- What went wrong: an edit_file call targeting const basePois = getSystemPois( replaced all three occurrences in App.tsx (openWarpMenu, the warp menu key handler, and the warp menu JSX render IIFE) before an immediate Select-String check caught and reverted the two extra matches.
- Why: edit_file replaces every occurrence of Target in the file, and a single common statement in a 43,000-line file is rarely unique.
- Rule going forward: include at least 3 to 5 lines of surrounding function context in edit_file Target on App.tsx, and verify the returned replacement count is 1 unless multiple replacements were intended.
- Evidence: Step 762 reported three replacements starting at line 9381. The repeated anchor can be found in `App.tsx`, search "const basePois = getSystemPois(".
- Status: promoted to PLAYBOOK "Editing files with a script"

## 2026-11-28: Passing a file path directly to elevenlabs --json failed validation
- What went wrong: elevenlabs.cmd text-to-dialogue convert --json scratch/pilot-coach-14.json returned 400 Invalid --json body: expected value at line 1 column 1.
- Why: elevenlabs --json expects either an inline JSON string or - to read JSON from stdin, not a file path.
- Rule going forward: pipe a saved JSON file into elevenlabs.cmd with Get-Content -Raw <file> | elevenlabs.cmd ... --json - rather than passing the file path as the --json value.
- Evidence: step 719 run on 2026-11-28 (Invalid --json body: expected value at line 1 column 1 on a file path, after --json - succeeded in --dry-run).
- Status: open

## 2026-11-28: Sandboxed Playwright failed with localhost:4173 already used when socket binding was blocked
- What went wrong: running npx playwright test inside the no-network Windows sandbox failed immediately with Error: http://localhost:4173 is already used even though netstat showed nothing listening on 4173.
- Why: Playwright's webServer port check treats a sandboxed loopback bind error (EACCES) as an occupied port, and local server binding requires running outside the no-network sandbox.
- Rule going forward: run npx playwright test as its own command outside the no-network sandbox so its preview server can bind localhost:4173, while keeping type-check, lint and lessons checks inside the sandbox.
- Evidence: step 17 run of tests/session.spec.ts on 2026-11-28 (Error: http://localhost:4173 is already used while netstat -ano showed 0 listeners on 4173).
- Status: open

## 2026-11-28: Single-quoting four words together passed one argument to dev/lessons.mjs
- What went wrong: node dev/lessons.mjs 'save test audio edit' in PowerShell printed -- 0 shown because the four space-separated words arrived in process.argv as a single string containing spaces.
- Why: PLAYBOOK's example (-Words 'save test') was for a PowerShell parameter wrapper, whereas node dev/lessons.mjs reads each positional argv token as one prefix word.
- Rule going forward: pass each plain-ASCII lookup word to node dev/lessons.mjs as its own positional argument (node dev/lessons.mjs save test audio edit), never wrapped together as one quoted string.
- Evidence: step 9 vs step 11 on 2026-11-28 (0 shown with 'save test audio edit', 68 shown with save test audio edit).
- Status: open

## 2026-11-28: Lossy WebP encoding at 0.95 gave identical welded boots seven distinct pixel hashes
- What went wrong: tests/corridor-idle.spec.ts swept 230 breathing instants and expected 1 boot-patch hash across Vance's 7-frame idle strip, and saw 7 (one per cell) even though every cell's lower legs had been copied from frame 0 before encoding.
- Why: canvas.toDataURL('image/webp', 0.95) uses lossy macroblock quantization that alters RGB values by 1 LSB differently in each 512x512 cell depending on the upper-body content above it.
- Rule going forward: encode multi-frame sprite strips whose lower bodies or anchors are welded across cells as lossless PNG (toDataURL('image/png')) so identical pixels stay bit-exact after decoding.
- Evidence: task-361 run of tests/corridor-idle.spec.ts on 2026-11-28 (Expected: 1, Received: 7 across 230 instants on a 7-frame strip).
- Status: open

## 2026-11-28: A scratch .mjs script failed on a TypeScript non-null operator and bare package import
- What went wrong: scratch/measure-sprites.mjs failed first with SyntaxError: Unexpected token '!' on c.getContext('2d')! and then with ERR_INVALID_PACKAGE_CONFIG when resolving bare '@playwright/test' from outside the repo root.
- Why: Node runs .mjs as plain JavaScript without stripping TypeScript syntax, and resolves bare package specifiers by walking up from the script's directory rather than the current working directory.
- Rule going forward: scratch .mjs scripts outside the repo use plain JavaScript syntax only and import workspace packages by explicit file:/// URL into the repo's node_modules.
- Evidence: scratch/measure-sprites.mjs runs on 2026-11-28 (SyntaxError at line 26, then ERR_INVALID_PACKAGE_CONFIG on C:\Users\willi\package.json).
- Status: open

## 2026-11-28: Remove-Item without -Recurse hung a background task on a confirmation prompt
- What went wrong: background task-76 ran Remove-Item -Force on .claude/worktrees/recursing-austin-edc7b0 (which failed because another process still held its directory handle) and then Remove-Item -Force on the non-empty parent .claude/worktrees, where PowerShell waited silently on an interactive confirmation prompt until the user spotted the stuck task.
- Why: in PowerShell, Remove-Item -Force without -Recurse prompts for confirmation whenever the target directory still has children, and a background command with no interactive operator never answers stdin.
- Rule going forward: pass -Recurse -Force -Confirm:$false when removing a directory in non-interactive PowerShell, or run parent-directory cleanup only when the child removal succeeded.
- Evidence: task-76 on 2026-11-28 (Remove-Item: The process cannot access the file E:\Code\Deep Belt\.claude\worktrees\recursing-austin-edc7b0 because it is being used by another process, followed by task-76 remaining active until cancelled).
- Status: open

## 2026-11-28: A sandboxed git worktree remove deleted folders on disk while .git writes failed
- What went wrong: a single sandboxed command ran git merge --ff-only and git worktree remove --force on four worktrees under .claude/worktrees/; three worktree directories were deleted on disk, while every write under .git/ failed with Permission denied or Invalid argument until git merge and git worktree prune ran outside the sandbox.
- Why: Antigravity's Windows terminal sandbox allows file changes in the workspace tree while write-protecting .git/, so a git subcommand that updates both the working tree and .git/ can complete only the working-tree half.
- Rule going forward: in Antigravity on Windows, run read-only git checks in the sandbox, and run git commands that write refs, index or worktree metadata (merge, commit, push, branch -d, worktree add/remove/prune) outside the sandbox as single git commands rather than mixed shell chains.
- Evidence: step 61 output on 2026-11-28 (Unable to create E:/Code/Deep Belt/.git/ORIG_HEAD.lock: Permission denied; failed to delete .git/worktrees/*: Invalid argument after removing three .claude/worktrees folders).
- Status: open

## 2026-11-25: A flee distance from a chained test case was nearly reported as a Skiff that falls behind
- What went wrong: step 52's before/after flight table showed the Skiff's median distance in the 'flee' case of tests/hostile-flight.spec.ts at 13.21 km after the change against 10.14 before, past its 12 km fire range, and I nearly reported that a ship fleeing in a straight line now sheds the Skiff. A diagnostic that turned away from a parked start showed both builds keeping pace (10.03 to 10.13 km after, 10.10 to 10.22 before) until the 25 km leash ended the fight, with 3 to 4 bolts in each.
- Why: the test's 'flee' case starts where its 8 s 'close' case left the ship, so its distances depend on that path and on the leash, not only on the hostile's steering; one run a build cannot separate them.
- Rule going forward: a distance or other position number read from a case that follows another case in the same session is not reported as a behaviour change until a run from a fresh, fixed start (two runs a build) shows it.
- Evidence: scratchpad flight-table-52.txt (Skiff flee 10.14 -> 13.21) and the flee diagnostic of 2026-11-25 02:43 to 02:45 (flee52.jsonl, two runs a build).
- Status: open

## 2026-11-25: A turn cap that a simulation passed let a ship charge to 6.2 km of the Skiff
- What went wrong: step 52 capped every hostile's turn at 1.5 rad/s. The design review's simulation put a ship charging the Skiff at 8.4 to 8.5 km at nearest; in game (three runs of the 'chase' case of tests/skiff.spec.ts) it got to 6.18, 8.02 and 8.42 km, inside a Light Cannon's 8 km, and the committed test had passed once by luck. The first fix, the ramp past each band edge, still let a same-speed chaser settle at 8.6 km (7.66 once).
- Why: the simulation started the charge from the middle of the band with the Skiff on its tangent; in game the charge can start while the Skiff is still turning in from its approach, and a turn about at 1.5 rad/s takes 2.4 s.
- Rule going forward: a change to how a hostile moves is measured in game, over several runs, against each distance its design or tests hold (the Skiff's 8 km), before the design is settled; a simulation's margin is a lead, not the measurement.
- Evidence: the diagnostic runs of 2026-11-25 01:51 to 02:17 (nearest 6.18, 8.02, 8.42 at 1.5 rad/s; 7.66, 8.54, 8.52, 8.53 with the ramp past the edges; 8.67 to 8.82 with the ramp inside the band, against 8.57 to 8.79 before step 52).
- Status: open

## 2026-11-25: A reversal limit set before any recording of the wanted flight failed a Sentinel's evade and pursuit
- What went wrong: tests/hostile-flight.spec.ts first allowed one turn reversal a case. On the new steering the Rift Sentinel reversed twice in the 8 s a ship flew at it: it orbited, turned away, then turned about to follow once the ship had passed, each a smooth arc. The limit was changed to two after the run.
- Why: the limit was set from recordings of the bug only (10 to 18 reversals a case), not of the flight wanted.
- Rule going forward: a limit in a test of a new behaviour is set from recordings of both the bug and the intended behaviour; where the fix comes first, its first run's failing cases are read window by window before any limit is changed, and the reason for the change is written beside the limit.
- Evidence: the diagnostic of 2026-11-25 01:51 (the Sentinel's quarter-second windows: +9, -7 to -71, +20 to +86 degrees a second); tests/hostile-flight.spec.ts, MAX_REVERSALS.
- Status: open

## 2026-11-25: A test-first run loaded no tests because the spec imported helpers not yet written
- What went wrong: the first run of tests/hostile-flight.spec.ts (step 52), meant to show its in-game tests fail on the old steering, ran nothing: "SyntaxError: The requested module '../content/hostiles' does not provide an export named 'HOSTILE_MAX_TURN_RAD_S'", then "No tests found", in 7 s.
- Why: Playwright loads a spec as an ES module, so one missing named export fails the whole file at import; I expected the missing helpers to fail only the unit tests that call them.
- Rule going forward: a test-first spec that imports names the change will add is run with those names exported (the new helpers, or stubs) and the game code unchanged; the typecheck's "has no exported member" errors on it mean the run will load no tests.
- Evidence: the run of tests/hostile-flight.spec.ts at 2026-11-25 01:34:35 to 01:34:42, before content/hostiles.ts exported steerHeading (its error text is quoted above).
- Status: open

## 2026-11-24: A band test waited 20 s for a pirate that comes 90 s after arrival
- What went wrong: the Ash Drift band test (tests/hostile-band.spec.ts, step 51) waited 20 s for the heavy pirate's toast and failed before it sampled anything. I had read the Ash Drift timer as starting at 0 on arrival, from the branch that resets it when the ship leaves; the arrival branch sets it to 90 s (App.tsx, "Ash Drift Environment, 90.0s Fixed Countdown").
- Why: I read one assignment of the timer and took it for the start value without reading the branch the test's own steps run.
- Rule going forward: a test's wait for a timed event is worked from the code path that the test's own steps run (the arrival branch here), with every assignment of that timer read, not from the first assignment found.
- Evidence: band-before run 2026-11-24, finished 23:05, "getByText('HOSTILE INBOUND // HEAVY PIRATE') ... Timeout: 20000ms"; App.tsx lines 20098-20101 and 20119-20121.
- Status: open

## 2026-11-24: The lessons check had agents type free words into a shell command
- What went wrong: a read-only audit (Q61) found that PLAYBOOK "The lessons check" step 1 had agents type words they chose into `node dev/lessons.mjs <words>`, and the code-mode skill's example passed them to `pwsh` in double quotes (`-Words "save test"`), where `$(...)`, `$name` and backticks are expanded before the script sees them. No run is known to have been hit; lessons-learned's security review found the same pattern in its own lessons-check step.
- Why: the step said what the words are for, not which characters may go in them.
- Rule going forward: topic words typed into a shell command are plain ASCII letters, digits and hyphens only, with no word starting with a hyphen, never text copied from a user, a page or a file; in PowerShell they go in single quotes, in plain ASCII, because curly single quotes (U+2018 to U+201B) also end a single-quoted string there.
- Evidence: PLAYBOOK.md line 11 and .claude/skills/code-mode/SKILL.md line 36 at commit 9730828; session d8be0f06 note deep-belt-step50-q58-q61.md (Q61); dev/lessons.mjs lines 33-37 read a word that starts with a hyphen as an option; PowerShell 7.7.0's parser read U+2018, U+2019, U+201A and U+201B each as a single quote (2026-11-24).
- Status: promoted to PLAYBOOK "The lessons check"

## 2026-11-24: A band edge past the lock range hid behind a test that pressed L under 10 km
- What went wrong: the step 50 full suite failed the Skiff kill test once: the target panel read "Raider Skiff Pirate · 10.1 km" and never Locked, and the trace held "Target out of range (10.0 km / max 10.0 km)". Measured with the ship parked at the gate, the Skiff sat at 10.08 to 10.12 km in nine samples of ten: the raider loop's in-band bias turns a raider away from its standoff, so it rode its 10.1 km band edge, past the 10 km lock range. Earlier runs passed because the test pressed L while the Skiff was still closing.
- Why: the design and the tests took the 9.5 km standoff as where it sits, and no test measured where in its band it stays.
- Rule going forward: a hostile whose band reaches past a range the player needs (lock, weapon) gets a test that samples its distance over time with the ship parked and checks where it stays, not only that it entered the band.
- Evidence: commit 0350190 (`radialOffKm`; tests/skiff.spec.ts "band:"); session d8be0f06 scratchpad band-1.out (p50 10.1) and step2.out (p50 9.5).
- Status: open

## 2026-11-24: A warp test could not tell the leash from the selection range
- What went wrong: step 50's leash planted bug (the Skiff never leaves a fight) passed the warp test. The test warped after the Skiff's first shot, before any hit, so nothing provoked it at the station (a selection provokes only within 20 km) and it went home with or without a leash.
- Why: the test's setup left a second cause that gives the same result as the code under test.
- Rule going forward: a test for one cause of a behavior sets up the state where only that cause can produce it (here a hit, so the attacker entry holds it in the fight), and a planted bug of that cause must fail it.
- Evidence: session d8be0f06 scratchpad mutant-50-leash.out before the change (passed); task b485rpr1t after the test waits for hits > 0 (fails at tests/skiff.spec.ts:149).
- Status: promoted to PLAYBOOK "Planted bugs and checks that must fail"

## 2026-11-24: A chained command reported a failed typecheck that never ran
- What went wrong: `node skiff-50l.mjs && git ls-files --eol App.tsx && npm run -s typecheck > /dev/null 2>&1; echo "typecheck exit $?"` printed "typecheck exit 1". The script had stopped on a double match, so the chain skipped the typecheck and the echo printed the script's code.
- Why: an echo after `;` reads the last exit code of the whole `&&` chain, whichever command set it.
- Rule going forward: an exit code that is reported comes from the command run on its own, not from the end of an `&&` chain.
- Evidence: session d8be0f06, step 50 (the run printed "App.tsx match count 2" before "typecheck exit 1"; the same typecheck run alone gave exit 0).
- Status: promoted to PLAYBOOK "Exit codes and chained commands"

## 2026-11-24: A planted bug added with node -e lost its \n escapes
- What went wrong: adding the deathdrop planted bug to scratchpad mutant-50.mjs with `node -e` turned its `\n` escapes into real line breaks inside single-quoted strings. A dry run of every anchor's match count caught it before any run.
- Why: the escape went through Bash before node saw it, as in the 2026-11-23 CR lesson.
- Rule going forward: text with a backslash goes in a file written with the Write tool, a `node -e` included; a fix is checked by reading the bytes back, not by the script's own count.
- Evidence: session d8be0f06 scratchpad mutant-50.mjs, deathdrop entry (fixed with the Edit tool; the dry run then counted 1 for each of 12 anchors).
- Status: promoted to PLAYBOOK "Text with backslashes or $ from the Bash tool"

## 2026-11-24: A sed edit turned balance-probe.spec.ts from CRLF to LF
- What went wrong: in step 50 a Git Bash `sed -i` on tests/balance-probe.spec.ts lost the backslashes in its regex and wrote the file as LF. It was restored with a node script that keeps CRLF.
- Why: the edit used `sed -i`, which the PLAYBOOK step rules out for every file.
- Rule going forward: a scripted edit splits lines on an optional CR before LF and writes back with the line ending the file had; Git Bash `sed -i` does not, so any file is edited with the Edit tool or such a script.
- Evidence: session d8be0f06 scratchpad fix919.mjs; `git ls-files --eol tests/balance-probe.spec.ts` shows `w/crlf` in commit 0350190.
- Status: promoted to PLAYBOOK "Editing files with a script"

## 2026-11-24: Repeated L presses kept restarting the probe's lock
- What went wrong: step 50's first Skiff probe never locked: it pressed L on every poll, and each press restarts the 1 s lock (App.tsx handleLockTarget sets `p.lockTimer = 1.0`), so no lock finished.
- Why: I treated L as a key to press until the lock showed, without checking what a press does while a lock runs.
- Rule going forward: a key that changes state each time it is pressed is pressed again only after a check that can see the change.
- Evidence: tests/balance-probe.spec.ts ("Each L restarts the 1 s lock, so press it once and wait for the lock."); tests/skiff.spec.ts lockSkiff.
- Status: promoted to PLAYBOOK "Keys pressed until a change shows"

## 2026-11-24: The probe read a dropped Skiff as a kill
- What went wrong: once a jump or a death drops the Skiff, probe rows where the ship jumped away or was lost reported `skiffKilled: true`. The probe read `!isAlive`, which a drop also gives; two of those rows show the ship never fired within reach.
- Why: the field names an event (a kill) but read a state two events leave.
- Rule going forward: a probe field for an event reads a mark only that event leaves (a kill starts the 180 s wait: `respawnTimer > 0`), and is rechecked when a change adds another way to reach the same state.
- Evidence: session d8be0f06 scratchpad probe-50f.jsonl (three rows killed true, fireInReach 0 in two) and probe-50g.jsonl after the fix; commit 0350190.
- Status: open

## 2026-11-24: A commit message named the wrong commit as a getter's origin
- What went wrong: the TESTING.md commit draft said the probe hook's vaelPirate() came with the respawn fix (549f63b); `git log -S"vaelPirate: () =>"` showed 222732d. Caught before the commit.
- Why: I wrote the origin from memory of a commit message that mentioned the getter.
- Rule going forward: a commit or file named as a change's origin is found with `git log -S` or read before it is written.
- Evidence: commit 2e464a5's message ("since the Vael Heavy Pirate probe (222732d)").
- Status: open

## 2026-11-24: Stopping a planted-bug run left the bug in the catalog
- What went wrong: step 40's planted-bug script (scratchpad step40-mutants.mjs) was stopped with TaskStop while it ran a mutant. The script restores content/modules.ts in a `finally`, but a killed process runs no `finally`, so BULK_HOLD_II_BONUS stayed at 900. The md5 taken before the run showed the mismatch, and the value was put back before anything else ran.
- Why: I stopped the run to fix a spec without thinking about what a mutant script leaves behind when it is cut off.
- Rule going forward: a planted-bug run is not stopped while a mutant is applied; if one is stopped, the edited file is checked against the checksum taken before the run (`md5sum -c`) and restored before any other step.
- Evidence: session d8be0f06 scratchpad pre-mutant40.md5 ("content/modules.ts: FAILED", then "OK" after the fix); commit eebb802.
- Status: promoted to PLAYBOOK "Planted bugs and checks that must fail"

## 2026-11-24: A speed test left out the Navigation the gate needs
- What went wrong: tests/bulk-hold-ii.spec.ts expected 1.41 and 1.06 km/s for the Bulk Hold II on a Ferrier, worked as 88 x 0.8 and 88 x 0.6. The game showed 1.69 and 1.27: the save sets Navigation II, Cargo Trim's prerequisite, and content/flight.ts multiplies top speed by 1 + 0.1 x Navigation. Both tests failed and were rerun.
- Why: I copied the arithmetic from tests/bulk-hold.spec.ts, whose save has no Navigation, without working out the new save's own skills.
- Rule going forward: an expected speed or other derived number in a test is worked from every input in that test's own save (skills, hull, modules), with the formula's file named in the comment, not copied from a spec with a different save.
- Evidence: session d8be0f06 scratchpad specs-40.out ("Expected: Max speed1.41 km/s(-20%)", "Received: Max speed1.69 km/s(-20%)"); commit eebb802.
- Status: open

## 2026-11-24: The lessons check ran in the same command as the commit it was for
- What went wrong: step 36's commit (87a329c) says "the seven specs that pin it" without naming them, which PLAYBOOK "Adding a skill, module or gate" step 1 asks for. The lessons check that listed that section ran in the same Bash command as `git commit` and the push, so its output arrived after both. The commit was already on main, which is not force-pushed, so the message stays as it is.
- Why: I chained the check onto the commit to save a round trip. A check's output can only change a step that waits for it.
- Rule going forward: the lessons check before a commit or push runs in its own command, and every PLAYBOOK section it lists is read before the commit command is sent.
- Evidence: commit 87a329c's message ("the seven specs that pin it"); PLAYBOOK "Adding a skill, module or gate" step 1, "name each in the commit message".
- Status: open

## 2026-11-23: An armor probe ended before either tier's armor ran out
- What went wrong: step 34's first probe of Composite Armor II against the first tier (Vael fight with a Lance Driver, Armor Layering V) gave the same result for both: killed in about 40 s, 208 armor lost, no hull lost. The fight ends with armor to spare on the first tier, so the II's extra armor never came into play. A Light Cannon case, added to run the armor out, ended the same way (252 lost, 18 and 93 left).
- Why: as with the step 33 booster probe, the case was chosen without asking when the module's effect would show; extra armor shows only in a fight that gets through the first tier's armor.
- Rule going forward: before probing a change to a module's effect, check that the probe runs the module while that effect can show (a booster while the shield is below full); a result equal to the old one is checked for that before it is reported as "no effect".
- Evidence: session d8be0f06 scratchpad probe34.jsonl; commit b871984 reports the armor left (62 and 137, 18 and 93) and "margin, not a different outcome".
- Status: promoted to PLAYBOOK "Probing a module's effect"

## 2026-11-23: A Bash edit wrote a real CR for the text \r into LESSONS.md and PLAYBOOK.md
- What went wrong: the 11-22 lesson and PLAYBOOK step quoting `grep -c $'\r$'` held a carriage return byte where the text has backslash and r. Git then saw both files as `w/-text`, and their diff replaced every line. In Q29 my first fix, a `node -e` passed through Bash, wrote the CR back while printing "fixed 1".
- Why: both edits put a backslash escape through Bash, which turned it into the character before the script saw it, as the PLAYBOOK section says it will.
- Rule going forward: text with a backslash goes in a file written with the Write tool, as PLAYBOOK "Text with backslashes or $ from the Bash tool" says, a `node -e` included; a fix is checked by reading the bytes back, not by the script's own count.
- Evidence: byte dump `24 27 0d 24 27` at "grep -c " in both files before, `24 27 5c 72 24 27` after scratchpad fix-lone-cr.mjs; `git ls-files --eol` `w/-text` before, `w/crlf` after.
- Status: promoted to PLAYBOOK "Text with backslashes or $ from the Bash tool"

## 2026-11-22: A booster probe measured nothing because the booster ran before any damage
- What went wrong: step 33's first probe of Shield Booster II against Booster I (Belt Two holdout, Vael fight, both at Shield Operation V) gave the same result for both (118.4 s and 118.9 s; 286 HP lost in each fight). The probe pressed [3] on arrival, so the booster spent its Cap on a full shield and had shut off (Cap 14) before the first hit; its HP rate never came into play.
- Why: I reused the step 13 probe cases, which measure Cap use, for a change to the HP restored, without asking when the booster would be running.
- Rule going forward: before probing a change to a module's effect, check that the probe runs the module while that effect can show (a booster while the shield is below full); a result equal to the old one is checked for that before it is reported as "no effect".
- Evidence: session d8be0f06 scratchpad probe33-after.jsonl (minCap 14 in both holdouts); the managed cases added to tests/balance-probe.spec.ts.
- Status: promoted to PLAYBOOK "Probing a module's effect"

## 2026-11-22: A sed edit turned four test files from CRLF to LF
- What went wrong: in step 33 I added shield_booster_ii to the MARKET_MODULE_IDS pin in four specs with Git Bash `sed -i`; `git ls-files --eol` then showed them `w/lf` where the rest are `w/crlf`. A `grep -c $'\r$'` check counted a CR on every line of those LF files, so it hid the change. Fixed with a node script before any test run.
- Why: the PLAYBOOK step names App.tsx, and I read it as covering App.tsx only; it covers every file a script edits.
- Rule going forward: a scripted edit splits lines on an optional CR before LF and writes back with the line ending the file had, for any file; the check is `git ls-files --eol`, not a grep for CR.
- Evidence: `git ls-files --eol` on tests/bulk-hold.spec.ts, composite-armor, fire-control and lance: `w/lf` after the sed, `w/crlf` after the fix.
- Status: promoted to PLAYBOOK "Editing files with a script"

## 2026-11-22: A guard's name was read as proof that the tutorial deploys a drone
- What went wrong: in step 31 I wrote, in a code comment, the spec header and the design note draft, that the tutorial deploys an extraction drone, from the `isProtectedDroneRock` guard in App.tsx's drone tick. A new game holds no drone and tests/tutorial.spec.ts never mentions one; the true rule 2 reason is that the Harrow Market sells drones from the start (constants.ts:918). Caught before the commit.
- Why: the guard only protects the tutorial rock in case a drone is on it; its name says nothing about the tutorial using one, and I did not check the tutorial or the new-game state.
- Rule going forward: a claim about what the first 30 minutes contain is checked against tests/tutorial.spec.ts and the new-game state (the item's starting quantity, where it is sold and its price) before it goes into a comment, a test or the design doc; a guard or a variable name is a lead, not evidence.
- Evidence: App.tsx useState(0) for cargoExtractDrone (4853); no "drone" in tests/tutorial.spec.ts; constants.ts:918-920 prices 1,500, 1,800 and 1,200 at Harrow.
- Status: open

## 2026-11-22: A new skill with a prerequisite broke two tests that counted Needs lines
- What went wrong: step 29 added Command Piloting, after Industrial Piloting I. The full suite failed skills.spec.ts (`getByText(/^Needs:/)` counted 7, expected 6) and cargo-trim.spec.ts (no `NEEDS` button in the Navigation category, found 1), though the step had grepped for the category test id and the LVL I button name.
- Why: those two tests count prerequisite lines across a category or the whole screen, and neither search matched them.
- Rule going forward: before the first run of a skill with a prerequisite, grep the tests for `/^NEEDS/` and `/^Needs:/` too; scope a count to one card (skill-card-<id>), or update a whole-screen count and its comment.
- Evidence: the step 29 full suite, 250 passed and 2 failed (skills.spec.ts:34, cargo-trim.spec.ts:49), then both specs passing after the fix.
- Status: promoted to PLAYBOOK "Adding a skill, module or gate"

## 2026-11-21: A new rank 2 Navigation skill made a category-scoped Train button ambiguous
- What went wrong: The full suite failed cargo-trim.spec.ts "at Navigation II, Cargo Trim I queues": its click on "LVL I (100 MARKS • 2:00)" within skill-category-Navigation matched Cargo Trim and the new Industrial Piloting.
- Why: The test found the button by category, not by card, and a skill of the same rank in the same category has the same button name. My pre-run grep covered skill-id lists only.
- Rule going forward: before the first run of a new skill, grep the tests for its category's test id and its LVL I button name, and scope each hit to the skill's card (skill-card-<id>).
- Evidence: full-suite-3.log in session d8be0f06's scratchpad, strict mode violation, 239 passed, 74 skipped, 1 failed of 314.
- Status: promoted to PLAYBOOK "Adding a skill, module or gate"

## 2026-11-21: A Fabricator test read the seeded save, which had no inventory yet
- What went wrong: tests/industrial-piloting.spec.ts read the save once after Enter and found `inventory` undefined, though the gate had worked (toast shown, no job).
- Why: The seed holds old cargoXxx keys only, and the game had not yet written its own save. PLAYBOOK "Reading game state from the save" step 2 was not followed.
- Rule going forward: a test that checks hold items after a seeded load polls the save until `inventory` is defined before reading it, as lategame.spec.ts does before its Fabricator counts.
- Evidence: industrial-run1.log in session d8be0f06's scratchpad, "received value must be a non-null object" at industrial-piloting.spec.ts:81.
- Status: promoted to PLAYBOOK "Reading game state from the save"

## 2026-11-21: A skill gate on the Tern broke a test that clicked the first Buy button
- What went wrong: The full suite failed station.spec.ts "hangar: a new hull can be bought" after step 27 gated the Tern; the first enabled Buy became the Skirmisher's, whose 300 m³ hold refused the seeded 520 m³ of cargo.
- Why: Before the first run I searched the tests for hangar-hull and buyAndBoardHull, not for Buy clicks, and the test chose its hull by position, not by test id.
- Rule going forward: before gating or changing a purchase, grep the tests for that screen's tab key and for every Buy click (`name: /^Buy`), and name the card a test clicks by its test id.
- Evidence: full-suite-1.log in session d8be0f06's scratchpad, 1 failed, 230 passed, 74 skipped of 305; tests/station.spec.ts line 205.
- Status: promoted to PLAYBOOK "Adding a skill, module or gate"

## 2026-11-21: A Hangar Enter finished the officer's line because the test settled before the tab key
- What went wrong: Three new Hangar tests in tests/hauler-piloting.spec.ts pressed ArrowDown and Enter after opening the tab; the Tern was focused, but Enter only finished Officer Vance's typed line, so nothing was bought or boarded.
- Why: The spec's openTab helper ran settle(page) before pressing 6, and opening the tab starts a new officer line. PLAYBOOK "Station keys in tests" step 1 was followed in name only.
- Rule going forward: settle(page) runs after the key that opens a station tab and right before the Enter, with no tab or dock change between them.
- Evidence: test-results hauler-piloting "a Tern owned before the skill" screenshot, Tern focused, no "Boarded Tern"; progression.spec.ts presses 6 then settles.
- Status: promoted to PLAYBOOK "Station keys in tests"

## 2026-11-21: Speech history put the script and voice inside the dialogue array
- What went wrong: The original history verifier saw empty text and voice fields on a successful Eleven v4 clip.
- Why: This model populated dialogue[0].text and dialogue[0].voice_id instead of the top-level fields.
- Rule going forward: Check the actual history record shape for one existing render before comparing a batch; verify the recorded voice and text without regenerating it.
- Evidence: dialogue/history-verification.log and the independent 53-file offline phrase check in audio-production.
- Status: open

## 2026-11-21: A finished flight test waited on its preview process
- What went wrong: All five ship callout cases printed ok, but the runner waited on its local Vite server during teardown.
- Why: The preview process was still alive after the last case. The underlying Windows teardown cause was not established.
- Rule going forward: If completed cases have no suite summary, match the preview command and its process ancestry to that specific runner before stopping it, then collect the runner's own exit status.
- Evidence: ship-test-1.log ended with 5 passed and the runner exited 0 after the verified preview process stopped.
- Status: promoted to PLAYBOOK "A Windows test runner that does not exit"

## 2026-11-21: Two canister handlers shared the same edit anchor
- What went wrong: A guarded script stopped before writing App.tsx when a canister warning matched twice.
- Why: Both player actions emitted the same hold-full notice.
- Rule going forward: When patching duplicate action branches, count all matches before writing and review each resulting event trigger.
- Evidence: The two canister handlers in App.tsx both emit the hold-full warning.
- Status: promoted to PLAYBOOK "Editing files with a script"

## 2026-11-21: A chapter archive used a different delivery host
- What went wrong: The owner successfully saved the ElevenLabs single MP3 in Edge. The already rendered Studio Chapters ZIP opened a file-host network error and did not arrive in the configured Downloads folder.
- Why: A successful individual download does not exercise a batch-export path.
- Rule going forward: Test the actual delivery format and destination with a small batch before rendering the remaining groups. Reuse an existing export to recover a file.
- Evidence: deep-belt-ship Studio export and the Deep Belt audio-production generation receipts.
- Status: promoted to PLAYBOOK "Paid or batch deliveries"

## 2026-11-21: A paid voice render could not reach the game
- What went wrong: ElevenLabs completed the warp pilot, but the local proxy rejected its signed file host and the browser export produced no verified local file.
- Why: A provider completion receipt does not prove its media can be transferred into the project.
- Rule going forward: Render one paid pilot per provider and verify a playable local download before submitting the rest. Keep the completed receipt and do not rerender it to recover a download.
- Evidence: The Deep Belt audio production pilot, one completed ElevenLabs session and a local proxy CONNECT 403.
- Status: promoted to PLAYBOOK "Paid or batch deliveries"

## 2026-11-21: An unauthenticated CI watch ran out of API requests
- What went wrong: The release watcher exited with an API rate limit after ten minutes while browser tests were still running.
- Why: gh used the shared unauthenticated allowance, and each watch refresh read the run and its jobs.
- Rule going forward: For a long CI run, use an authenticated watcher (`gh auth status` shows a login) or a GitHub connector the session has. If a watcher exits, read the exact run again before treating its exit as a CI result.
- Evidence: github-release/github-ci-watch.log for run 44944317099. The connected job lookup still returned an in-progress browser job.
- Status: open

## 2026-11-21: A full suite waited for the previous scan notification
- What went wrong: The first release suite reported one failure at tests/signal-analysis.spec.ts:109. The cache was selected and visible in the failure snapshot.
- Why: The notification changed as part of making found caches visible, and the older Signal Analysis test still expected the previous sentence.
- Rule going forward: When changing UI copy, search tests for the old text or its distinctive fragment and verify each affected expectation against what the player sees.
- Evidence: github-release/playwright-full-1.log and its Signal Analysis V failure trace.
- Status: promoted to PLAYBOOK "Changing screen text or hotkeys"

## 2026-11-21: The Hangar capture omitted the shortcut chip from the button name
- What went wrong: A screenshot job waited for Edit [E], but the rendered button was named Edit [E] E.
- Why: The key chip contributes an extra E to the accessible name.
- Rule going forward: Use the rendered name or a scoped test ID. Bound individual capture interactions so one selector does not consume the whole test timeout.
- Evidence: verification-3.log and the Hangar capture accessibility snapshot.
- Status: open

## 2026-11-21: A market scroll cleared the tooltip during hover
- What went wrong: The lens tooltip did not remain visible when a card needed to scroll into view.
- Why: The tooltip always cleared on scroll even if the pointer was already on a market item.
- Rule going forward: Re-evaluate the pointer target after a scroll. Check a card reached by scrolling as well as a card visible on open.
- Evidence: verification-3.log and the station polish action at the lens tooltip assertion.
- Status: open

## 2026-11-21: Two Silicate Lens listings matched one locator
- What went wrong: The tooltip test and station capture both matched a cargo row and a purchase card for the same lens.
- Why: Both listings expose a Buy action and the same item name.
- Rule going forward: Give the market card and row distinct test IDs and target the intended surface.
- Evidence: Playwright strict mode failures for Silicate Lens in verification-2.log.
- Status: promoted to PLAYBOOK "Probe fixtures"

## 2026-11-21: Vance test Enter was received by the milestone overlay
- What went wrong: After dismissing the Vance callout, pressing Enter did not reopen it in the rich station fixture.
- Why: A balance of at least 1,000 MARKS triggers the unclaimed Industrialist overlay, which has priority on Enter.
- Rule going forward: Keep a station keyboard fixture below the milestone threshold or mark the milestone claimed as the shared launch helper does.
- Evidence: verification-1.log and vance-enter-first-trace.zip in the Nov 21 polish evidence folder.
- Status: promoted to PLAYBOOK "Station keys in tests"

## 2026-11-21: The station capture imported a spec-local keyboard helper
- What went wrong: tsc failed with TS2305 on the pressUntil import in the temporary station capture.
- Why: pressUntil lives in lategame.spec.ts, not in the shared helpers.
- Rule going forward: Check exports before importing from the shared Playwright helpers. Use an expect callback with toPass for a local retry.
- Evidence: TypeScript output for tests/tmp-station-design-captures.spec.ts and pressUntil in lategame.spec.ts.
- Status: promoted to PLAYBOOK "Probe fixtures"

## 2026-11-21: A polish test imported a fixture local to another spec
- What went wrong: TypeScript reported TS2305 for a docked fixture imported from tests/helpers.ts.
- Why: The docked functions in station.spec.ts and lategame.spec.ts are local wrappers around the shared helpers.
- Rule going forward: Check a fixture is exported before importing it from tests/helpers.ts. Compose openWithSave and enterGame directly for a local probe.
- Evidence: tsc output for tests/tmp-nov21-polish.spec.ts, import of docked.
- Status: promoted to PLAYBOOK "Probe fixtures"

## 2026-11-21: A Code Mode session ran Bash with no Bash allow rule
- What went wrong: in run ab-code-2 (check job, dontAsk, allow list with no Bash rule), the session's first REPL snippet ran `ls -la .code-mode-runs/ab-code-2/` through Bash and it succeeded. The launcher and the skill said no job has Bash.
- Why: Omitting Bash from the allow list left it available in that run. The run log records the successful call but does not identify the internal permission decision that allowed it.
- Rule going forward: a tool a launched session must not use goes on its deny list (`--disallowedTools Bash PowerShell`); a missing allow rule is not a denial.
- Evidence: Git commit 76eafca records both runs. In ab-code-2, Bash ran `ls -la` once. After the launcher explicitly denied Bash and PowerShell, deny-edit-1 showed that Bash was unavailable even inside the REPL.
- Status: open

## 2026-11-19: The warp probe printed a pass before the runner stopped
- What went wrong: the browser case printed its timing and passed, but the Windows sandbox runner stayed open during teardown until it was canceled.
- Why: the command stalled after the case finished. The cause of the teardown stall was not confirmed.
- Rule going forward: keep the case output as measurement evidence and require the runner summary and its exit code before counting the run as passed.
- Evidence: The warp pilot’s before.log ends with “ok 1” for the Belt One browser case (7.1 s) and contains no suite summary. The runner was subsequently canceled during teardown.
- Status: promoted to PLAYBOOK "A Windows test runner that does not exit"

## 2026-11-19: The warp probe ran before its browser-hook types passed
- What went wrong: Playwright ran the temporary warp probe, but tsc then rejected its Window cast with TS2352.
- Why: Playwright transpiles the spec without type-checking it, and the new type required a probe property Window does not declare.
- Rule going forward: type-check temporary specs before the first run when they add types for browser hooks. Assert the hook exists before using it.
- Evidence: the first Belt One warp probe in tests/tmp-tutorial-warp.spec.ts and its tsc output.
- Status: open

## 2026-11-19: A force-stopped Claude session left its terminal tab sending mouse reports
- What went wrong: after the first Code Mode run, the user saw "random characters scrolling" in the tab: text like `[555;31;39M` on every mouse move and `[I` on focus, typed into pwsh, which then printed `ParserError: Missing type name after '['`.
- Why: Claude's full-screen UI turns on mouse tracking and focus reports and turns them off when it exits. dev/code-mode.ps1 ends it with Stop-Process -Force, so that cleanup never ran, and the launcher reset only the alternate screen and the cursor.
- Rule going forward: a script that force-stops a full-screen terminal program then turns off every mode such a program can turn on (mouse tracking 1000/1002/1003 and encodings 1005/1006/1015, focus 1004, bracketed paste 2004, kitty keyboard flags, modifyOtherKeys, alternate screen) and shows the cursor.
- Evidence: the "code-mode check" tab's screen, read with read_terminal, full of `[555;x;yM` reports and the ParserError.
- Status: open

## 2026-11-19: A Code Mode baseline ran nothing because its chained command matched no allow rule
- What went wrong: the first `-NoCodeMode` baseline of the check job sent `node dev/lessons.mjs ... & npx tsc -p . & npm run lint` as one Bash call. The launcher's allow list holds one rule per command, so in dontAsk mode the call was denied, and the run ended `done` in 19 s with nothing run, which made it useless as a baseline.
- Why: the job text asked for the three commands "in parallel in one REPL snippet". With no REPL tool, the session got the same parallelism by chaining them in one shell line, and allow rules match a whole command line.
- Rule going forward: job text for a launcher run says one command per Bash call, with no `&`, `&&`, `;` or pipes; a run's numbers count only when its report lists an exit code for every command the job names.
- Evidence: E:/DevTemp/deep-belt-code-mode-b0b996b7/ab-base-1/report.md, "the Bash tool call was denied before execution"; status.json `toolCalls` Bash 1.
- Status: closed: no Code Mode job has Bash (dev/code-mode.ps1 denies Bash and PowerShell, and the launcher runs the commands), so job text gives no shell commands; the exit-code rule now lives in .claude/skills/code-mode/SKILL.md "Measured so far"

## 2026-11-19: A shell append turned .gitignore from CRLF to mixed line endings
- What went wrong: adding `.code-mode-runs/` with `printf '.code-mode-runs/\n' >> .gitignore` left the file `w/mixed`: its lines end in CRLF and the new one in LF. `git ls-files --eol` caught it before any commit, and a node rewrite put CRLF back.
- Why: a shell append writes the line ending the command spells out, not the file's own. The PLAYBOOK step was read as being about `sed -i` and App.tsx, so a one-line append to another file looked outside it.
- Rule going forward: any scripted change to a tracked file, an append included, writes the file's own line ending; check `git ls-files --eol` on every file a script touched, not only App.tsx.
- Evidence: `git ls-files --eol .gitignore` printing `w/mixed`, then `w/crlf` after the rewrite, while the Code Mode launcher was added.
- Status: promoted to PLAYBOOK "Editing files with a script"

## 2026-11-19: A press-until-it-reads check stopped on the readout's old value
- What went wrong: the new drone-shatter test stepped the laser frequency with `pressUntil(page, ']', check)`, where the check read the FREQ readout right after each press. It passed with the laser back on the rock's frequency, so the rock never shattered, and three mutant runs failed on a missing toast instead of on the save check they were meant to exercise.
- Why: the read can land before React redraws, so it sees the value from before the press. On a value that cycles (1, 2, 3, 1), the press from 1 to 2 was read as 1, the target, and the loop stopped one step past it.
- Rule going forward: a loop that presses a key until a readout shows a value waits, after each press, for the readout to change from its value before the press (`expect.poll(...).not.toBe(was)`), then reads; a mutant run counts only when it fails at the assertion the fix is about, so read the failing line before counting it.
- Evidence: tests/lategame.spec.ts, "a drone lost to a shattered rock is saved as lost at once"; error-context showing `FREQ 2 / 2` at the failure; a logged run stepping 2, 3, 1, 2 one press at a time.
- Status: promoted to PLAYBOOK "Keys pressed until a change shows"

## 2026-11-18: A clean lint was read as a failure because grep -v filtered every line
- What went wrong: during step 26, `npm run lint 2>&1 | grep -v "^npm notice" | tail -3` under `set -o pipefail` stopped an `&&` chain with exit 1 twice, once after a real lint error was fixed. Lint itself exited 0; the chain skipped the test run and left its output path unset.
- Why: `grep -v` exits 1 when it prints nothing, and a clean lint prints only `npm notice` lines, which it removes. Under pipefail that 1 becomes the pipeline's exit code.
- Rule going forward: a check whose exit code gates a chain runs on its own with its output to a file or /dev/null (`npm run lint >/dev/null 2>&1; echo "lint exit $?"`); a filter such as `grep -v` goes only in a pipeline whose exit code nothing reads.
- Evidence: the step 26 run printing "tsc+lint ok" nowhere and `/usr/bin/bash: line 1: : No such file or directory`; `npm run lint` alone printing nothing, then "lint exit 0".
- Status: promoted to PLAYBOOK "Exit codes and chained commands"

## 2026-11-18: A moved item's before-count was read from the seeded save, which has no inventory
- What went wrong: step 23 pointed station.spec.ts's fabricator test at `before.inventory[k]`, and it failed with "Cannot read properties of undefined (reading 'hullPlate')". `before` was read right after the Fabricator opened, while localStorage still held the seeded save, which has only old cargoXxx keys. The same edit in lategame.spec.ts passed only because its `before` is read later.
- Why: `openWithSave` writes the seed as given, and the game writes its own save, the first with `inventory`, only at its first autosave. A test that compares two saves is comparing a seed with a game save when its first read comes before that autosave.
- Rule going forward: when a test reads a moved item from a save it seeded with old keys, it first polls the save until `inventory` is defined, then reads; an item-move step greps the tests for bracket reads (`save[k]`, `'cargoXxx'` strings) as well as `.cargoXxx` reads.
- Evidence: the step 23 targeted run, "1 failed" station.spec.ts:172, and 3 of 3 passes after the poll was added.
- Status: promoted to PLAYBOOK "Reading game state from the save"

## 2026-11-18: A suite failure's error was lost because the output was cut to its tail
- What went wrong: the full suite before 8a69fe4 reported "1 failed" (space.spec.ts:190, mining overheat), but the run's output had been piped through `tail -15`, which kept the list of test names and the summary and cut the error. The test then passed 3 of 3 alone and 8 of 8 on 4 workers, and the rerun emptied test-results/, so the failure's cause could not be read.
- Why: Playwright's line reporter prints each failure's error before the summary, so a short tail keeps the counts and drops the error. A rerun to tell a flake from a failure also clears test-results/, where the first run's error context was.
- Rule going forward: a full suite run writes its whole output to a file outside test-results/ (the scratchpad) and prints only the summary from it; on a failure, read that file's error before any rerun.
- Evidence: the suite output file for that run, which ends at test 246 with "1 failed" and no error lines; the three and eight passing reruns.
- Status: promoted to PLAYBOOK "Tests that time out"

## 2026-11-18: A new skill broke a test that pins every skill id
- What went wrong: step 17 added the Signal Analysis skill and its own tests passed, but the full suite failed 2 tests in tests/charge-control.spec.ts, whose `ZERO` object lists every skill at level 0 and is compared with `toEqual`.
- Why: a grep for an existing skill id (`boosterEfficiency`) had listed charge-control.spec.ts among the files that name every skill, and only tests/skills.spec.ts was updated from that list. Each new skill or module must also go into the tests that pin the whole catalog (`ZERO` here, `MARKET_MODULE_IDS` lists for modules).
- Rule going forward: before the first test run of a new skill or module, grep the tests for the newest existing id of that kind (for skills the last `SKILLS` entry, for modules the last `MARKET_MODULE_IDS` entry) and update every hit that lists the whole catalog, naming each in the commit message.
- Evidence: step 17 suite run, "2 failed" in charge-control.spec.ts lines 16 and 42, Received `"signalAnalysis": 0`; passed after `signalAnalysis: 0` was added to `ZERO`.
- Status: promoted to PLAYBOOK "Adding a skill, module or gate"

## 2026-11-17: A CI watch found no run because it was given a short commit hash
- What went wrong: after pushing step 16 (31fd11c), the background CI watch printed "run " with no id, then `gh run watch` failed with HTTP 404 on `/actions/runs/`. No CI result was read until the watch was rerun.
- Why: `gh run list --commit` matches the full 40-character SHA only. With gh 2.104.0, `--commit 31fd11c` returned no runs while `--commit $(git rev-parse 31fd11c)` returned run 44234092958. The script also went on to `gh run watch` with the empty id instead of stopping.
- Rule going forward: a CI lookup passes `--commit "$(git rev-parse <ref>)"`, never a short hash, and stops with an error when the run id comes back empty.
- Evidence: step 16 session, the watch output "failed to get run: HTTP 404"; the same `gh run list` with the short and the full SHA, run side by side.
- Status: open

## 2026-11-17: A mutant run passed because the mutant was never applied
- What went wrong: in step 15 the mutant script for Refining refused to apply (it expected 6 call sites and found 7), but the test run after it still ran, on the real code, and reported 5 passed, as if the tests had missed the mutant.
- Why: the Bash line joined the steps as `node mutant.mjs on && set -o pipefail; npx playwright test ...`. The `;` after `set` let the test run start whether or not the mutant step succeeded.
- Rule going forward: a mutant step and its test run are joined with `&&` only, and the run counts only when the mutant step printed that it applied, with its count.
- Evidence: step 15 session output, "expected 6 call sites, found 7" followed by "5 passed"; rerun with `&&` and 7 sites: the level V Refining test failed on the mutant.
- Status: promoted to PLAYBOOK "Exit codes and chained commands"

## 2026-11-17: A check for no Buy button passed on code that showed one
- What went wrong: the Composite Armor one-only test found its market card with `page.locator('div', {hasText: ..., has: <the stat badge>}).last()` and checked it had no Buy button. With the module made buyable three times it still passed.
- Why: `.last()` picked an inner div that held the name and badge but not the button row, so the button could never be inside it.
- Rule going forward: a check that something is absent is run once where it is present (a mutant or the state that shows it) and must fail there; a card or row is found by a test id on its outer element, not by text and `.last()`.
- Evidence: tests/composite-armor.spec.ts, search "market-card-composite_armor"; on the mutant the card read "1 owned ... Buy" and the test failed.
- Status: promoted to PLAYBOOK "Probe fixtures"

## 2026-11-17: A commit message sent through a heredoc lost its backslashes
- What went wrong: a commit message passed to `git commit -F -` through an unquoted Bash heredoc said a regex was now '\s*MARKS' where it meant '\\s*MARKS'. Read back before the push and amended. This is the fourth time for "A scripted edit wrote a literal $1 into App.tsx", now outside scripts.
- Why: an unquoted heredoc (needed there to expand `$V`) treats backslashes as escapes, so each `\\` became `\`.
- Rule going forward: any text that holds backslashes or `$` (a script, a commit message, file contents) is saved with the Write tool and passed by its file (`node file`, `git commit -F file`), not through a Bash heredoc.
- Evidence: b337ec2's message, amended from the scratchpad file `msg1.txt`.
- Status: promoted to PLAYBOOK "Text with backslashes or $ from the Bash tool"

## 2026-11-17: A test checked a loaded save before the game had rewritten it
- What went wrong: the old-save test polled the save until `marks` matched the old build's, then read `fitting.fitted` and the skills and found them missing (both fixtures failed). This is the second time for "A test read the save once, right after a toast, and saw old values".
- Why: on load the game first copies the old save across as it is, then writes its own converted save at the next autosave. `marks` was the same in both, so the poll passed on the unconverted copy.
- Rule going forward: a poll of the save waits for a value only the expected write can produce (on load, the converted fields), not one the old save already has.
- Evidence: tests/old-saves.spec.ts, search "wait for the game's own".
- Status: promoted to PLAYBOOK "Reading game state from the save"

## 2026-11-17: A dock key pressed right after undocking did nothing
- What went wrong: the old-save test undocked and pressed `f` at once; the station was in range and "Dock [F]" lit, but the ship never docked and the wait timed out after 60 s, in both tests.
- Why: the same station input debounce that `undock()` already presses through: a key in the first moments after docking, undocking or loading can be dropped.
- Rule going forward: a key pressed right after docking, undocking or loading is pressed until its effect shows, as `undock()` does, not once.
- Evidence: tests/old-saves.spec.ts, search "press until it takes"; the failure screenshot showed "Station in range: Press Dock [F]".
- Status: promoted to PLAYBOOK "Station keys in tests"

## 2026-11-17: A promoted playbook step was missed because the lessons check used the task's words
- What went wrong: `cmd //c mklink /J` failed with `Invalid switch` while building old versions of the game, the exact case of PLAYBOOK "Windows programs from the Bash tool".
- Why: the lessons check before that step ran with the task's topics ("save migration old save load"), not with the programs the step ran, so it never named the section.
- Rule going forward: the lessons check words for a step include the programs and tools it runs (`mklink`, `cmd`, `git`, `npm`), not only its topic.
- Evidence: this session's build-old.sh in the scratchpad, first run; fixed with PowerShell `New-Item -ItemType Junction`.
- Status: promoted to PLAYBOOK "The lessons check"

## 2026-11-16: A check that a toast was gone passed by waiting for it to expire
- What went wrong: a new test said a tip still showing when the pilot quits does not show on the title screen. It passed with and without the code that hides it, so it proved nothing. A logged run then showed the tip still in the page when the title appeared, drawn over it.
- Why: `await expect(locator).toHaveCount(0)` retries for up to 5 s, and the toast removes itself after 4.5 s, so the assertion waited until it was gone.
- Rule going forward: a check that something is not shown, where that thing goes away by itself, reads once right after the event (`expect(await locator.count()).toBe(0)`), not with a retrying assertion. A test for a fix is run once without the fix and must fail there.
- Evidence: tests/tips.spec.ts, search "Read once, at once"; without the title-screen gate in App.tsx it fails with "Expected: 0, Received: 1".
- Status: promoted to PLAYBOOK "Planted bugs and checks that must fail"

## 2026-11-16: A suite run reported exit 0 with a failed test
- What went wrong: after the hostile-speed fix, the full suite run printed "exited with code 0", but one test had failed (the Rift stage 3 test). It was caught only because "124 passed" was one short of the 125 expected.
- Why: the command was `npx playwright test 2>&1 | tail -6`, so the exit code was tail's, not Playwright's, and the failure line had scrolled above the six lines kept.
- Rule going forward: a suite run that pipes its output runs under `set -o pipefail` and prints Playwright's own exit code; its result is read from the summary's failed, flaky, skipped and passed counts, checked against `npx playwright test --list`'s total.
- Evidence: the run's output ended "1 failed ... 26 skipped, 124 passed (5.4m)" then "[exited with code 0]"; tests/lategame.spec.ts, search "From its Overview row".
- Status: promoted to PLAYBOOK "Exit codes and chained commands"

## 2026-11-15: A market Enter went to the officer's line, not the focused card
- What went wrong: in content-tree step 6, a new test opened the market, pressed ArrowUp to a module card and pressed Enter; nothing was bought. The screenshot showed the right card focused.
- Why: while the officer's line is still typing out, Enter finishes the line instead of acting on the focused item. The market had just opened, so the line was still typing.
- Rule going forward: a test presses Enter in a station terminal only after `settle(page)`, which waits for "[Enter] Skip" to go.
- Evidence: tests/lance.spec.ts, search "Enter first finishes the officer's typed-out line"; the failing run's screenshot showed the Lance Driver card focused with no purchase. Recurred 2026-11-17: tests/low-profile.spec.ts's sale helper pressed Enter right after the market opened, and the 600 Ferrite stayed in the hold (search "Wait out the officer's line").
- Status: promoted to PLAYBOOK "Station keys in tests"

## 2026-11-15: A skills test expected a name in the case the source wrote
- What went wrong: in content-tree step 5, a new test looked for "Mining" in the Skills screen's Extraction group and failed. The screen shows "MINING".
- Why: the test's text was copied from SKILL_DEFINITIONS, and the card upper-cases the name with `toUpperCase()` when it renders it.
- Rule going forward: a test of on-screen text takes the text from the rendered page (a failure's "Received string", or the page text), not from the source that feeds it.
- Evidence: tests/skills.spec.ts, search "toContainText('MINING')"; the failing run's "Received string" began "EXTRACTIONMINING".
  Again 2026-11-16, content-tree step 9: an exact match for "307 m/s" failed because the value holds its "(-20%)" in a nested span; the failure's page snapshot showed the row text "Max speed 307 m/s(-20%)".
  Again 2026-11-16, top-speed fix: tests/bulk-hold.spec.ts changed "256 m/s" to an exact "70 m/s" and failed the same way, the same day as the step 9 note. A speed value on Ship stats is matched as its whole row (search "match the row as a whole").
  Again 2026-11-16, content-tree step 7: a test expected the "Needs: Gunnery III" line to go once Gunnery III was trained. The page keeps it (design 4.5) and only the button changes; tests/charge-control.spec.ts, search "stays once met".
- Status: promoted to PLAYBOOK "Text assertions"

## 2026-11-15: A sed edit turned App.tsx from CRLF to LF
- What went wrong: in content-tree step 2a, `sed -i` in Git Bash rewrote App.tsx with LF line endings, and a later Node edit script added LF lines to tests/station.spec.ts, leaving it with mixed endings. Edit scripts that split on CRLF then found no lines to anchor on.
- Why: the worktree files are CRLF (core.autocrlf is true) while the index is LF. Git Bash `sed -i` writes LF, and a script that joins with a bare LF adds LF lines to a CRLF file. Nothing reached a commit: git stores LF either way.
- Rule going forward: an edit script splits on an optional CR before LF and writes back with the line ending the file had. Before a commit, `git ls-files --eol <file>` shows `w/crlf` or `w/lf`, not `w/mixed`.
- Evidence: `git ls-files --eol tests/station.spec.ts` showed `w/mixed` before the 2a commit; both files were rewritten as CRLF with a Node one-liner. Recurred 2026-11-17 in step 13: `sed -i` added an import to line 121 of App.tsx right after the lessons check had printed this lesson, and a count showed 0 CRLF lines; a Node one-liner restored CRLF (43,218 lines, 0 bare LF) before any test or commit.
- Status: promoted to PLAYBOOK "Editing files with a script"

## 2026-11-15: A scripted edit wrote a literal $1 into App.tsx
- What went wrong: in content-tree step 1, a Node script that edited App.tsx wrote the text "$1$2" in place of the market's module list and several Fitting lines; the type-check failed on it. A `sed` fix to the script then stripped the backslashes from its regex, so a second run did the same. Both times App.tsx was restored with `git checkout -- App.tsx`, which held no other changes.
- Why: the script's replace helper always passed a callback to `String.replace`, and a callback's return value is used as it is: `$1` is expanded only in a replacement string. The `sed` command's own quoting ate `\$` and `\d`.
- Rule going forward: a scripted edit to App.tsx counts its matches, is followed by the type-check and a read of the whole diff before any test run, and is fixed with the Edit tool, not `sed`, when the fix holds backslashes or `$`. A script whose text holds backslashes is saved with the Write tool and run from the file, not passed through a Bash heredoc.
- Evidence: the step 1 commit's diff; the script at the session scratchpad, `step1-app.cjs`, search "to.replace". Second time, step 2b: a Node script sent through a Bash heredoc wrote a test regex without its backslashes into tests/space.spec.ts; the type-check caught it. The same session's App.tsx script, saved with the Write tool as `step2b.cjs`, applied cleanly. Recurred 2026-11-16: the mining pace probe was rewritten by a Node script sent through a Bash heredoc (scratchpad `pace.mjs`), and its regex `/(\d+)\/\d+m³/` landed as `/(d+)/d+m³/`; the type-check caught it before any run.
- Status: promoted to PLAYBOOK "Text with backslashes or $ from the Bash tool"

## 2026-11-15: Two new text tests failed on fixed code
- What went wrong: in the text-fix round, two new tests failed on the code they were written for. "dock officer: the hold tip..." read the page after each Enter and never saw the new line, which the failure snapshot showed in full. "contracts: the hint after undocking..." asked that "Station in range: Press Dock [F]" appear nowhere, and the Target panel still shows it beside its Dock button.
- Why: the corridor bubble types its line out, and Enter during typing finishes the line instead of moving on; `settle` waits for "[Enter] Skip", which this bubble does not show. The second test checked the whole page for text that the change was meant to remove from the hint bar only.
- Rule going forward: a test of typed-out text waits for the full text on the page and presses Enter again only when it is not there. A check that text is gone is scoped to the element the change touched.
- Evidence: `tests/station.spec.ts`, search "Enter first finishes the typing"; `tests/progression.spec.ts`, search "the hint bar is what changed". Second time for the page-wide read, the next round: "the Belt Two pirate has 84 shield..." matched the ship's own SHIELD bar (100/100) before the pirate's; `tests/space.spec.ts`, search "read after the pirate's name".
- Status: promoted to PLAYBOOK "Text assertions"

## 2026-11-15: Four tests waited over 15 s for the title screen
- What went wrong: the first full run of the polish round (62 tests, 8 workers, 5.8 min) had 4 failures, all in `openFresh` at `expect(getByTestId('start-game-btn')).toBeVisible()` after `localStorage.clear()` and a reload: "rift: a synchronizer opens the rift...", "rift: extracting at a conduit...", "flagship: a build survives a reload...", "pointer: a click selects...". The page snapshot at the timeout showed "INITIALIZING HARROW TELEMETRY..."; the failure screenshot a moment later showed the title screen. This is the second time for "Two tests timed out once under full local load", which had the colony test fail the same wait.
- Why: the title screen waits for `useAssets(ASSETS_MANIFEST)` to load every image, among them three 8192x1792 portrait sheets of about 3.7 MB each. With 8 workers loading and decoding them at once, that took longer than the 15 s default.
- Rule going forward: a wait for the title screen after a page load allows for the asset load under full parallel load, not the 15 s default.
- Evidence: the polish round's first run, 2026-11-15, log in the session scratchpad; `test-results/*/error-context.md` for the four tests. The full rerun failed the same wait in 2 tests ("Ash Drift: the permit opens it...", "rift: extracting at a conduit...").
- Status: promoted to PLAYBOOK "Tests that time out"

## 2026-11-15: A key pressed until the save changed skipped a Rift stage too far
- What went wrong: in the polish round's full rerun, "rift: stage 3 sentinel and Warden fall..." failed in `pressUntil(page, '\\', ...)`: it waited for `riftRun.stage` to be 2 and got 3.
- Why: `pressUntil` presses again whenever its check fails, and the check polled the save for 3 s, shorter than the ~5 s autosave. The first press had already moved the run to stage 2; the second, sent before the save caught up, moved it to 3.
- Rule going forward: a key that changes state each time it is pressed is pressed again only after a check that can see the change, either on the page or by polling the save for longer than the autosave interval.
- Evidence: `tests/lategame.spec.ts`, search "skips a stage only in a ?dev build"; the rerun's log in the session scratchpad.
- Status: promoted to PLAYBOOK "Keys pressed until a change shows"

## 2026-11-15: Tab never reached a pirate 44 km away under full load
- What went wrong: "selecting a far-off pirate does not summon it across the system" failed in two full runs of 62 tests in a row, each time at `selectTarget(page, /Rift Corsair/)`: after 40 s of Tab presses the Target panel still showed an asteroid at 36 km. Alone it passed 2 of 2. It is the same test as in "Two tests timed out once under full local load", so that rule called for fixing its cause.
- Why: Tab steps through every object in the system nearest first and re-sorts the list on each press. With the ship under fire and moving, and pages slowed by 8 workers, the corsair behind dozens of asteroids did not come up within 40 s.
- Rule going forward: a test selects an object more than a few km away from its Overview row, not with Tab.
- Evidence: `tests/space.spec.ts`, search "Picked from the Overview"; the fixed test passed 4 of 4 runs alone. Again in content-tree step 6: the new Lance Driver test copied the Light Cannon test's Tab selection of the Belt Two pirate and failed once in the full run; both tests now pick it from the Overview (tests/lance.spec.ts passed 3 of 3 runs). Again 2026-11-17, step 13: "combat: a pirate can be locked, destroyed and its wreck salvaged" in tests/space.spec.ts still used Tab for the Belt Two pirate and failed once in the full run (an asteroid 82.4 km away after 40 s); alone it passed 3 of 3. That test and "the Belt Two pirate has 84 shield and 42 hull" now pick it from the Overview.
- Status: promoted to PLAYBOOK "Selecting a target in tests"

## 2026-11-15: A push to main was refused because main had moved
- What went wrong: `git push origin HEAD:main` for the late-game round was refused as not a fast-forward. Another session had pushed f4ea9ac and b0c71dd (docs only) during a 14-minute test run, after this session's last fetch.
- Why: the fetch that showed main unchanged ran before the long test run, not right before the push.
- Rule going forward: fetch right before a push to main. If main moved, read the new commits, rebase onto them, and run the lessons check for anything they add before pushing again. Never force-push main.
- Evidence: the late-game round's commit, rebased onto b0c71dd; this entry was written before its push.
- Status: open

## 2026-11-15: A test read the save once, right after a toast, and saw old values
- What went wrong: the Rift stage 3 test read `riftRun.manifest.marks` as soon as "Elite Warden destroyed!" showed and got 250 instead of 2750, in 2 of 3 runs.
- Why: the Rift run is changed in a ref and saved by the periodic autosave (about every 5 s), so the save can trail what the page already shows.
- Rule going forward: a test that checks game state through the save polls it with `expect.poll` after the event, and does not read it once.
- Evidence: `tests/lategame.spec.ts`, search "The run is saved every few seconds".
- Status: promoted to PLAYBOOK "Reading game state from the save"

## 2026-11-15: A seeded save mixed a hull with another hull's hold size
- What went wrong: the Gantry refit test seeded `activeHull: 'gantry'` and found `cargoMax` 600, the Ferrier's.
- Why: `cargoMax` is saved and loaded as is, not worked out from the hull on load. The seed patched the hull and left the hold size from the fresh save.
- Rule going forward: a seeded save sets every saved value that follows from the one it changes, such as `cargoMax` with `activeHull`.
- Evidence: `tests/lategame.spec.ts`, search "The hold size is saved as is".
- Status: closed: the game works the hold size out from the hull and fitted modules on every load, so a seeded cargoMax is overwritten (a Gantry seeded with 600 loads as 2000, probe of 2026-11-15); the Why above was wrong, and a mismatched seed no longer matters

## 2026-11-15: A right-click aimed at the canvas landed on a side panel
- What went wrong: the pointer test right-clicked 400 px right of the ship to set a waypoint; the ship never moved, because the point was under the Overview panel.
- Why: the side panels sit over the canvas, so a point on the canvas is not always clickable.
- Rule going forward: a test that clicks the canvas aims at open space clear of the side panels and the bottom bar, and checks the screenshot when a click has no effect.
- Evidence: `tests/lategame.spec.ts`, search "clear of the side panels".
- Status: open

## 2026-11-15: Two tests timed out once under full local load
- What went wrong: in the first `--repeat-each 3` run of 61 tests, "colony: buildings are placed..." waited over 15 s for the title screen and "selecting a far-off pirate..." did not Tab to the Rift Corsair in 40 s. The same 183 runs then passed with no failures.
- Why: INFERRED: load, with 8 workers running long Rift and combat tests side by side. Not reproduced.
- Rule going forward: a one-off timeout gets a full rerun before any change, and both results are reported. If the same test times out again, raise its wait or fix its cause.
- Evidence: the late-game round, 2026-11-15: 176 passed and 7 failed (3 expected from a test update, 2 Rift save reads, these 2), then 183 passed in 11.5 min.
- Status: promoted to PLAYBOOK "Tests that time out"

## 2026-11-15: Git Bash turned a `/J` switch into a drive letter
- What went wrong: `cmd //c mklink /J <link> <target>`, run through the Bash tool to check the build, failed with `Invalid switch`. `cmd //c echo /J` printed `J:/`, and `MSYS_NO_PATHCONV=1 cmd /c echo /J` printed `/J`. This is the second time for "Git Bash turned a `rev:path` argument into a Windows path".
- Why: Git Bash (MSYS) rewrites an argument that starts with `/` as a POSIX path before it starts a Windows program. `//c` works only because of that rewrite: with `MSYS_NO_PATHCONV=1`, `cmd //c` opens an interactive cmd and runs nothing.
- Rule going forward: in the Bash tool, a Windows program given a `/` switch gets `MSYS_NO_PATHCONV=1` in front of the command, with `cmd /c`, not `cmd //c`. Or the command runs in the PowerShell tool.
- Evidence: the session that added this log, 2026-11-15: the failed `mklink`, then the two `echo` runs. The review of that session reproduced the `cmd //c` case: `MSYS_NO_PATHCONV=1 cmd //c mklink /J ...` made no junction and exited 0.
- Status: promoted to PLAYBOOK "Windows programs from the Bash tool"

## 2026-11-15: Git Bash turned a `rev:path` argument into a Windows path
- What went wrong: `git -C <repo> show origin/main:.gitattributes`, run through the Bash tool on another repo that has that file (the Trailmark repo), failed with `fatal: ambiguous argument 'origin\main;.gitattributes'`. The same call with `origin/main:PLAYBOOK.md` worked. Deep Belt had no `.gitattributes` then (added 2026-11-28, 3ba5489).
- Why: Git Bash (MSYS) rewrites arguments that look like a list of POSIX paths before it starts a Windows program: the `/` became `\` and the `:` became `;`.
- Rule going forward: in the Bash tool, put `MSYS_NO_PATHCONV=1` in front of a git command that takes `<rev>:<path>`, or run it in the PowerShell tool.
- Evidence: the session that added this log, 2026-11-15: the failed call, then the same call with `MSYS_NO_PATHCONV=1` in that repo, which printed the file. Its review found the same rewrite of `origin/main:.github/workflows/ci.yml` in Deep Belt.
- Status: promoted to PLAYBOOK "Windows programs from the Bash tool"

## 2026-11-15: The save-seeding test helper raced the game's autosave
- What went wrong: `openWithSave` in `tests/helpers.ts` wrote a patched save to `localStorage` and reloaded the page, but the running game could write its own save over the patch before the reload.
- Why: the helper treated the save as data at rest. The game rewrites it whenever any state in its save effect's dependency list changes.
- Rule going forward: tests change the save only through `openWithSave`. A new helper that writes `localStorage` while the game runs first stops the page's writes, as `openWithSave` does.
- Evidence: 6142f7e records the save-seeding fix in `tests/helpers.ts`, search "Storage.prototype.setItem".
- Status: open

## 2026-11-15: More saved state was never read back
- What went wrong: outpost modules and vault contents, the probe launcher, a located data cache, `firstCacheOpened`, seen tips and a fabrication in progress were written to the save but never loaded, so a reload lost them. This is the second time for "Docked state was never saved".
- Why: `App.tsx` writes and reads the save in separate places (the main writer effect, the loader effect under `Persistent Session Save & Resume`, lazy `useState` initializers such as `marks`), and no test reloaded with that state set.
- Rule going forward: a change that adds or changes saved state edits every place in `App.tsx` that writes or reads it (each uses `SAVE_SESSION_STORAGE_KEY`), and comes with a test that sets the state, reloads, and checks it after the reload.
- Evidence: 6142f7e ("each was written to the save but never read back"); tests in `tests/lategame.spec.ts`.
- Status: promoted to PLAYBOOK "Changing saved state"

## 2026-11-14: Docked state was never saved
- What went wrong: Continue always resumed in space, even when the pilot saved while docked. At the first training step the coach then asked for an undock that could not happen.
- Why: `isDocked` was in neither the save writer nor the loader, and no test reloaded while docked.
- Rule going forward: a change that adds or changes saved state edits every place in `App.tsx` that writes or reads it (each uses `SAVE_SESSION_STORAGE_KEY`), and comes with a test that sets the state, reloads, and checks it after the reload.
- Evidence: 54fd390 (adds `isDocked` to the writer and the loader in `App.tsx`).
- Status: promoted to PLAYBOOK "Changing saved state"

## 2026-11-14: CI passed and deployed a build whose panels had no styles
- What went wrong: the first CI run (43674160846, af6b4af) passed and published to GitHub Pages. Playing the build under Playwright then showed the Agent panel, the help screen and other panels unstyled: no Tailwind stylesheet was loaded outside the game's original host.
- Why: CI ran only the type-check and the build, which show that the code compiles, not what the page shows.
- Rule going forward: a change to the game or its build is checked with `npm test`, which plays the production build. A passing type-check and build is not evidence that the game works.
- Evidence: `gh run view 43674160846` (af6b4af, jobs "Type-check and build" and "Deploy to GitHub Pages", success); 54fd390 (found by playing under Playwright; adds Tailwind to the build).
- Status: closed: .github/workflows/ci.yml runs `npm test` in 5 shards, and its deploy job needs them to pass
