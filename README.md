<div align="center">

<img src="docs/icon.svg" alt="Deep Belt Icon" width="96" height="96" />

# Deep Belt

**A self-contained 2D browser space mining, fitting, and industrial sandbox. Undock in the Ferrier mining frigate, tune lasers to asteroid frequencies, build up a fleet of 7 flyable hulls across Harrow and Vael, and run timed expeditions into the Cinder Rift.**

[![CI](https://github.com/cptjamestiberiouskirk-pixel/deep-belt/actions/workflows/ci.yml/badge.svg)](https://github.com/cptjamestiberiouskirk-pixel/deep-belt/actions/workflows/ci.yml)
[![License: MIT](docs/badges/license-mit.svg)](LICENSE)
[![TypeScript 7.0](docs/badges/typescript-7.0.svg)](tsconfig.json)
[![Vite 8.3](docs/badges/vite-8.3.svg)](vite.config.ts)
[![Platform: Browser | Self-Contained](docs/badges/platform-browser.svg)](#technical-notes)

<br />

[![Play Live in Browser](docs/badges/cta-play-live.svg)](https://cptjamestiberiouskirk-pixel.github.io/deep-belt/)

<br />

[Gameplay & Systems](#gameplay--systems) | [Architecture](#architecture) | [Controls](#controls) | [Project Layout](#project-layout) | [Running Locally](#running-locally) | [Technical Notes](#technical-notes) | [Contributing](#contributing) | [License](#license)

</div>

<p align="center">
  <img src="docs/hero-reel.webp" alt="Live Deep Belt gameplay reel: frequency-matched laser mining with Extraction Drones in Belt One, walking the Harrow Station concourse into Ship Fitting, and fighting a kiting Raider Skiff in the Halberd gunship in Vael" width="880" />
</p>

Deep Belt runs entirely in the browser with no backend, no external asset requests, and no win or lose state. You start docked at Harrow Station Alpha in a single mining frigate and expand at your own pace through ore extraction, station industry, ship fitting, combat, planetary colonies, player outposts, cross-system hauling, and three-stage Rift anomalies.

---

## Gameplay & Systems

### 1. Laser Frequency Mining, Crystal Lenses & Drones

<div align="center">
  <img src="docs/screen-1-mining-and-tuning.webp" alt="Animated Belt One laser frequency mining reel with Miner MK3, Silicate Lens, orbiting Extraction Drones, and live Exotic Ore Compression" width="880" />
  <p><em>Live Belt One extraction with a matched laser frequency, Miner MK3, orbiting Extraction Drones, and the 10-to-1 Exotic Ore Compression panel.</em></p>
</div>

- **Frequency tuning and thermal limits:** Every asteroid broadcasts an integer frequency (`1`, `2`, or `3`) shown as `FREQ <laser> / <rock>` in the Target panel. Match your mining laser frequency with `[` and `]` before cycling (`1`, max range `8.0 km`, `12 Cap` per cycle). Mining off-frequency overheats the laser into a cooling lockout and strains the asteroid until it shatters, destroying any Extraction Drones tethered to it.
- **Mining laser progression:** Start with the `Miner MK1` (`50 ore / 10s`), upgrade at the market to `Miner MK2` (`75 ore / 8s`, `1,200 MARKS`), and unlock `Miner MK3` (`100 ore / 8s`, `3,000 MARKS`) at `Mining V`. Each level of `Mining` adds `+10%` yield per cycle and each level of `Laser Tuning` cuts cycle time by `4%`.
- **Crystal lenses:** Socket one optical lens at the Fitting deck (`25` charges per lens) to raise ore yield on matched rocks:
  - **Silicate Lens** (`800 MARKS`): `+40%` yield on Ferrite and Pyroxite.
  - **Metallic Lens** (`1,200 MARKS`): `+40%` yield on Aurite and Chromite.
  - **Exotic Lens** (`2,400 MARKS`): `+50%` yield on Prismite, Nimbus, Radflux, and Rare Ore.
- **Autonomous drones (`B`):** Carry and deploy `Extraction` (`10.0s` base cycle, `1,500 MARKS`), `Defense` (`2.0s` cycle, `1,800 MARKS`), and `Salvage` (`2.0s` cycle, `1,200 MARKS`) drones. Active drone bandwidth depends on your hull (`1` on Skirmisher, Shade Skiff, and Halberd; `2` on Ferrier, Tern, and Lattice Tender; `5` on Gantry Command). The Halberd gunship launches defense drones only. Warping recalls all deployed drones into the hold, and `Drone Operation` cuts every drone cycle by `5%` per level (`25%` faster at level V).
- **Exotic ore compression (`C`):** Raw Cinder Rift exotics take `8 m³` (`Prismite`), `6 m³` (`Nimbus`), or `10 m³` (`Radflux`) per unit. Compress `10` raw units into `1` packed block (`1 m³`) in space to stretch your hold and prepare inputs for hull assembly or Rift Synchronizers. `Exotic Packing` raises packed exotic sale prices by `+4%` per level (`+20%` at level V).

### 2. Harrow Station Corridor & 9 Interactive Terminals

<div align="center">
  <img src="docs/screen-2-station-and-fitting.webp" alt="Animated Harrow Station concourse walk past Officer Vance into live Ship Fitting, Skills Matrix, and Fabricator terminals" width="880" />
  <p><em>Walk the cel-shaded concourse with A/D or open any of the 9 station terminals directly by hotkey.</em></p>
</div>

Docking at Harrow Station Alpha or Vael Station repairs shields, armor, and hull for free and sheds active raider waves. Officer Vance greets you once per visit to Harrow. Click him in the corridor to hear him again. Opening or closing terminals leaves his voice quiet. Walk the corridor (`A` / `D` or click the floor) past Officer Vance and press `E` beside any bay, or jump straight to any terminal by shortcut:

| Key | Terminal | What It Does |
| --- | --- | --- |
| `1` | **Market** | Sell raw ores, refined bars, Module Scrap, fabricated parts, and packed exotics (`Enter` sells one stack, `S` sells all). Buy 16 priced ship modules, 3 lenses, 3 drones, the `Core Probe Launcher` (`450 MARKS`), `Orbital Command Hub` (`6,000 MARKS`), and `Station Core Deed` (`5,000 MARKS`). Harrow and Vael publish different regional ore schedules (for example, Aurite sells for `40 MARKS` at Harrow vs `30` at Vael, while Ferrite sells for `16` at Vael vs `12` at Harrow). |
| `2` | **Fitting** | Fit modules into typed `Extraction`, `Utility`, and `Weapon` slots, socket crystal lenses, and inspect live ship stats. Unused modules stay in the station hangar, and each hull saves its own loadout when you switch ships. |
| `3` | **Skills** | Train **20 skills** across **6 categories** (`Extraction`, `Gunnery`, `Defense`, `Navigation`, `Industry`, `Science`) from level `I` to `V` in real time while you fly. Rank `1` to `3` multipliers and prerequisite trees govern advanced modules and hull classes, and every skill card calculates exact numbers for your fitted miner and weapon. |
| `4` | **Agent (Osk Varran)** | Run the three-part opening contract chain (`200 Ferrite`, `Pest Control` at Belt Two, `300 Ferrite`) to earn the **Gate Access Permit**, pick up cross-system **Hauling Contracts** (`Hull Plates to Vael`, `Sensor Core to Harrow`), and unlock the `Chart the Drift` capstone (`150 Pyrox` from Ash Drift). |
| `5` | **Repair** | Inspect shield, armor, and hull status while docked. Shields regenerate passively in space, `Armor Mending` restores up to `1.0 armor HP/s` after `4s` without taking fire, and hull integrity recovers at a station. |
| `6` | **Hangar** | Buy, board, and switch between all 7 hulls, or press `E` on your active hull to bolt fabricated hardpoints onto its airframe: `Armor Plate` (`+20 HP`), `Cargo Pod` (`+200 m³`), `Thruster` (`+15%` speed and thrust), and `Sensor` (`+2.0 km` lock range). |
| `R` | **Refinery** | Process batches of `50` raw ore (`Ferrite`, `Aurite`, `Chromite`, `Pyrox`) into `25` refined goods (`Tritanium`, `Aurite Concentrate`, `Chromite Bar`, `Pyroxite`). Each level of `Refining` adds `+1` output unit per batch (`30` at level V). |
| `F` | **Fabricator** | Build **14 researchable recipes** across four tiers: T1 parts (`Hull Plate`, `Thruster Coil`, `Sensor Core`), intermediate alloys (`Lattice Alloy`, `Conductive Mesh`, `Thermal Alloy`), advanced components (`Quantum Core`, `Integrity Seal`, `Thermal Grid`, `Polymer Composite`, `Rift Synchronizer`), and hull projects (`Lattice Tender`, `Gantry Command`, `Gantry Hold Refit`). The Market also sells a **Hull Plate Blueprint Copy** for 500 MARKS. Each copy grants two runs. Each run uses 8 Module Scrap to build one Hull Plate in 8 seconds. Cancel an active job to recover its run and scrap. |
| `K` | **Schematics** | Research Material Efficiency (`ME 0-5`, up to `-10%` input quantities) and Time Efficiency (`TE 0-5`, up to `-20%` build duration) on individual Fabricator blueprints. |

**Ship modules (17 across 6 groups):**

- **Mining lasers (`Extraction`):** `Miner MK1` (starter), `Miner MK2` (`1,200 MARKS`), `Miner MK3` (`3,000 MARKS`, requires `Mining V`).
- **Cargo expanders (`Utility`):** `Expanded Hold` (`+500 m³`, up to 3 owned), `Expanded Hold II` (`+750 m³`, `Navigation V`), `Bulk Hold` (`+900 m³`, `-20%` speed and thrust), `Bulk Hold II` (`+1,350 m³`, `-20%` speed and thrust, `Cargo Trim V`).
- **Shield boosters (`Utility`):** `Shield Booster` (`+8 HP/s` for `3s`, `25 Cap`, up to 3 owned), `Shield Booster II` (`+12 HP/s`, `25 Cap`, `Shield Operation V`); `Booster Efficiency` cuts booster Cap cost by `8%` per level.
- **Armor (`Utility`):** `Composite Armor` (`+100 armor HP`, `0 Cap`), `Composite Armor II` (`+150 armor HP`, `Armor Layering V`); `Armor Layering` scales base and fitted armor by `+10%` per level.
- **Fire control (`Utility`):** `Fire Control Relay` (`+20%` weapon damage), `Fire Control Relay II` (`+30%` weapon damage, `Gunnery V`).
- **Projectile weapons (`Weapon`, up to 2 owned each):** `Light Cannon` (`30 dmg / 3s`, `8 km`, `8 Cap`), `Light Cannon II` (`45 dmg / 3s`, `8 km`, `Gunnery V`), `Lance Driver` (`47 dmg / 4s`, `12 km`, `14 Cap`, `Gunnery II`), `Lance Driver II` (`70 dmg / 4s`, `12 km`, `Gunnery V`).

### 3. Hostile Skiff Combat, 7 Flyable Hulls & Wreck Salvage

<div align="center">
  <img src="docs/screen-3-combat-and-hulls.webp" alt="Animated Vael combat reel with the Halberd gunship firing dual recoiling Lance Drivers at the kiting Raider Skiff, 7-hull Hangar showcase, and post-kill Wreck salvage" width="880" />
  <p><em>A Halberd gunship engaging Vael's kiting Raider Skiff with dual Lance Drivers, plus the 7-hull Hangar catalog and post-kill wreck salvage.</em></p>
</div>

**Flyable hulls:**

| Hull | Class | Acquisition | Base Hold | Cap | S / A / H | Slot Layout | Role & Distinct Trait |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Ferrier** | Frigate | Starter (`0 MARKS`) | `600 m³` | `100` | `100 / 80 / 60` | `1 Ext, 2 Util, 1 Wpn` | Starter mining frigate; drone bandwidth `2` |
| **Tern** | Hauler | `2,200 MARKS` (`Hauler Piloting I`) | `1,200 m³` | `80` | `90 / 70 / 50` | `1 Ext, 2 Util` | High-volume ore hauler (`+5%` hold per Hauler Piloting level) |
| **Skirmisher** | Frigate | `2,800 MARKS` | `300 m³` | `120` | `140 / 90 / 70` | `1 Ext, 2 Util, 1 Wpn` | Combat frigate with `+25%` weapon damage multiplier |
| **Shade Skiff** | Frigate | `3,500 MARKS` | `400 m³` | `90` | `80 / 55 / 45` | `1 Ext, 2 Util` | Stealth extractor; lowers sensor signature from `8.0 km` to `3.0 km` |
| **Lattice Tender** | Industrial | Fabricator (`Industrial Piloting I`) | `900 m³` | `110` | `110 / 90 / 80` | `1 Ext, 2 Util, 1 Wpn` | Built from Quantum Core, Integrity Seal, and Thermal Grid (`+5%` hold/lvl) |
| **Gantry Command** | Command | Fabricator (`Command Piloting I`) | `2,000 m³` (`2,500` refitted) | `140` | `140 / 110 / 120` | `1 Ext, 3 Util, 1 Wpn` | Flagship with `5` module slots and drone bandwidth `5` (`+5%` hold/lvl) |
| **Halberd** | Gunship | `6,000 MARKS` (`Gunship Piloting I`) | `250 m³` | `140` | `150 / 110 / 90` | `2 Util, 2 Wpn` | Dual weapon mounts on independent timers; no mining slot; defense drones only; `Gunship Piloting` cuts weapon Cap per shot by `5%` per level |

**Hostiles, Notice & Salvage:**

- **Standoff steering AI:** Engaged hostiles fly smooth turn-rate-capped arcs and hold their preferred standoff distance instead of twitching on range edges.
- **Belt pirates & kiting Skiffs:** Select a hostile to see its current and maximum shield, armor, and hull in the Target panel. Belt Two holds an outlaw Pirate Frigate (`84/56/42` HP, `5.0 km` orbit, `250 MARKS` bounty). Crossing into Vael introduces Heavy Pirate Frigates (`200/200/200` HP, `22` dmg bolts, `600 MARKS`) and the **Raider Skiff** patrolling the Vael gate (`60/40/30` HP, `100%` base Ferrier speed, `3.5 rad/s` turn cap, `9.5 km` orbit, `12 km` fire range, `300 MARKS`). The Skiff stays outside a `Light Cannon`'s `8 km` reach unless you bring `Navigation` speed or a `12 km` `Lance Driver` (the Overview highlights out-of-reach hostiles in amber).
- **Notice & raider waves:** Laser mining (`0.8 Notice/s`) and selling more than `200` Ferrite at once (with each refined `Tritanium` counted as `2` Ferrite) raise your `Notice` meter (`0-100`). Hitting `100` dispatches two wave raiders after your ship. Each pays `250 MARKS` in either system for a weapon or defense-drone kill; training `Low Profile` expands the safe sale cap up to `600` Ferrite and halves mining Notice.
- **Wreck salvage, scanning & insurance:** Destroying a hostile pays its bounty and selects its wreck for salvaging (`E` or a Salvage Drone) to recover `Module Scrap`. In open space, a `Core Probe Launcher` (`P`) runs a 3-ring timing sweep (`2` hits of `3`, widened by `Signal Analysis`, lockout shortened by `Signal Recovery`) to uncover `Data Cache` containers (`600 MARKS` plus a capacitor battery, `60s` cooldown). If your ship is destroyed, cargo is lost and you are towed back to Harrow for a flat insurance fee while fitted modules remain intact.

### 4. Frontier Progression & Self-Contained Engineering

<div align="center">
  <img src="docs/screen-4-frontier-and-engineering.webp" alt="Animated frontier and engineering reel showing Player Outpost Hardpoints, Harrow Outer Jump Gate, and The Cinder Rift Stage 1 pulse sweep with CSP, save migration, fast-check, and Playwright CI verification telemetry" width="880" />
  <p><em>Player outposts, the Jump Gate to Vael, and the three-stage Cinder Rift, with offline CSP, save migrations, and 465 browser tests in CI (724 defined with opt-in probes).</em></p>
</div>

- **Player outposts:** Buy a `Station Core Deed` (`5,000 MARKS`), warp to `Belt One Anchor`, and deploy (`V`) your own dockable outpost. Open `Outpost Hardpoints` (`B` while docked) to install up to four modules using fabricated parts and MARKS: `Storage Bay` (`+2,000 m³` vault), `Refinery Annex` (`2.0s` cycle, `0%` fee), `Fab Bay` (local component fabrication), and `Docking Ring` (adds your outpost to the `M` warp menu).
- **Planetary colonies:** Deploy an `Orbital Command Hub` (`6,000 MARKS`) near any of four worlds (`Harrow II`, `Harrow V`, `Ember IV`, `Vael II`) and open `Colony Command` (`Y`). Place drills, processors, and connecting pipes on an `8x6` hotspot grid connected to the central hub to manufacture `Polymer Resin` and `Reactive Chemicals`, then launch scheduled or manual (`L`) cargo rockets to orbital depots for collection (`E`).
- **Jump Gate to Vael & Ash Drift:** Complete Agent Osk's three opening contracts for the Gate Access Permit, jump (`J`) through the `Harrow Outer Jump Gate` into `Vael System`, mine Aurite, Chromite, and Pyrox, or run high-risk Pyrox trips into lowsec `Ash Drift`.
- **The Cinder Rift (3-stage anomaly):** Fabricate a `Rift Synchronizer` (or salvage one from the Cinder Rift Corsair) and stabilize the `Rift Anomaly` (`Z`) to enter a 20-minute timed run (`Warp Blocked`, escalating decay phases I to IV):
  1. **Stage 1 (`Fracture Shelf`):** Pulse (`P`) to reveal `Data Containers`, pristine exotic clusters (`Prismite`, `Nimbus`, `Radflux`), two `Rift Sentinels`, and the `Rift Conduit` (advance or extract early).
  2. **Stage 2 (`Ember Vault`):** Three `Rift Sentinels`, higher-tier caches (`Quantum Core`, `Rift Synchronizer`), and denser exotic clusters.
  3. **Stage 3 (`Core Breach`):** Three `Rift Sentinels` and the **Rift Warden** boss (with telegraphed shockwave pulses) guarding the extraction `Collapse Gate`. Defeating the Warden banks `2,500 MARKS` plus an `Integrity Seal` into the run manifest and unlocks the exit gate.

---

## Architecture

<p align="center">
  <img src="docs/architecture-flow.svg" width="880" alt="Animated Deep Belt architecture diagram: pure content/ catalogs, index.html strict offline CSP, and constants.ts feed App.tsx's 60 FPS fixed-step simulation loop, driving HTML5 Canvas visuals, React 19 HUD and 9 station terminals, Web Audio SFX and voice lines, validated v4-to-v5 localStorage saves, and window.__DEEP_BELT_PROBE__ into 5-shard Playwright CI and GitHub Pages" />
</p>

- **Simulation and pure catalogs:** `App.tsx` runs the `60 FPS` fixed-step game loop (`maxSubSteps: 5`), canvas coordination, React 19 terminal overlays, and autosave timer. Gameplay rules and balance tables live in `content/` (`fitting.ts`, `hulls.ts`, `modules.ts`, `skills.ts`, `skill-cards.ts`, `lenses.ts`, `weapons.ts`, `flight.ts`, `hostiles.ts` with `standoffTurn()` and `steerHeading()`, `rift-sentinel.ts`, `inventory.ts`, `market.ts`, `dialogue-audio.ts`) and `constants.ts`, so the browser build and the Node-side `fast-check` property tests read the same files.
- **Rendering and layered audio:** `SpriteRenderer.ts` drives fixed-cell (`512x512`) station corridor character animations (`captain`, `vance`, `osk`, `lin`) with clamped delta time (`<= 0.05s`). `utils/ship-visuals.ts`, `utils/mining-visuals.ts`, and `utils/warp-visuals.ts` draw per-hull engine plumes, recoiling turrets (including the Halberd's dual mounts), directional shield ripples, mining laser pulses, tractoring ore chunks, and warp-tunnel star streaks. `utils/sound-effects.ts` decodes and layers 51 local WAV cues (`assets/audio/effects/`) plus 13 ship-computer and 63 spoken character/coach lines (`assets/audio/voice/`).
- **Validated save migrations:** Saves write to `localStorage` under `deep_belt_session_v5`. Older `deep_belt_session_v4` saves migrate automatically through `fromLegacy()` and unified `inventory` readers (`readItem()` falls back to legacy `cargoXxx` keys when absent). `parseFitting()` checks every module and hull key with `Object.hasOwn` and rejects non-finite or sub-1 hangar counts; real snapshots from earlier builds (`tests/fixtures/saves/v4-c99f154.json`, `v5-ff2f0ac.json`) are loaded and played in CI on every push to `main` and every pull request.
- **Property invariants and sharded Chromium CI:** `tests/properties.spec.ts` runs 10 `fast-check` property suites (`100-2,000` generated cases each) that check module conservation across fit/unfit/hull swaps, JSON round-trip identity, arbitrary JSON fuzzing into `parseFitting()`, monotonic cycle, Notice, and flight speed formulas, which ships the Skiff keeps away from, and how a Rift Sentinel turns for a moving ship. In CI (`.github/workflows/ci.yml`), `tsc -p .`, `oxlint --deny-warnings`, `vite build`, and `465` Playwright tests across `61` spec files (`724` total listed across `64` files, with `259` balance and performance probe tests behind `PROBE=1`) must pass across 5 Chromium shards before `dist/` deploys to GitHub Pages.

---

## Controls

The game plays with keyboard and mouse, or touch, in landscape orientation. In flight, the left HUD stacks ship status, active training instructions, and the selected target. Scroll inside the Target panel when its details extend below the available space. Starting the miner locks the selected asteroid and reports the ore delivered to your hold. Station skill cards reserve space for training progress. Refinery, Fabricator, and Schematics lists stay in place when jobs start or finish. Terminal-specific instructions and narration start when you open the indicated terminal.

### In Space

| Input | Action |
| --- | --- |
| `W` `A` `S` `D` or Arrow keys | Thrust, turn, brake, and reverse |
| Mouse wheel | Zoom camera in and out (`0.45x` to `6.0x`); middle-click or click `ZOOM` pill to reset |
| Left-click empty space | Fly to that point |
| Left-click an object, or `Tab` | Select a target; `Tab` cycles the nearest ones |
| `L` | Lock the selected target |
| `1` / `2` / `3` | Mine / fire fitted weapon(s) / toggle shield booster |
| `Q` / `O` | Approach / hold an orbit around the selected target |
| `[` / `]` | Tune the mining laser to the rock's frequency (a mismatch overheats it) |
| `M` | Open the warp menu; `1` to `9`, `0`, `-` warp to a destination |
| `F` | Dock when in range of a station or deployed outpost |
| `J` | Use a jump gate (with permit) |
| `Z` | Stabilize the Rift anomaly, hack Rift Data Containers, or activate Conduits / Collapse Gate |
| `P` | Run Core Probe Scanner in open space, or fire Rift Pulse inside the Rift |
| `E` | Salvage the nearest wreck, or collect orbital colony depot goods |
| `C` / `B` / `X` / `V` / `Y` | Compress exotic ore / Drone Control Bay / Jettison cargo / Deploy Outpost / Colony Command |
| `H` | Open full in-game controls help |
| `Esc` | Close the top menu, or open the game menu |

### Docked at a Station or Outpost

| Input | Action |
| --- | --- |
| `A` `D`, Left/Right arrows, or click the floor | Walk the station corridor |
| `E` | Use the nearest terminal (or open Hull Editor inside Hangar) |
| `1` to `6`, `R`, `F`, `K` | Market, Fitting, Skills, Agent, Repair, Hangar, Refinery, Fabricator, Schematics |
| `B` (at Player Outpost) | Open Outpost Hardpoints build deck |
| Arrow keys and `Enter` | Navigate and select in terminal menus |
| `Esc` | Close the active terminal |
| `U` | Undock into space |

> Press `H` at any time in-game for the full hotkey reference, including additional module and menu shortcuts.

---

## Project Layout

| Path | Contents |
| --- | --- |
| `index.html` | Host page and strict offline Content-Security-Policy configuration |
| `index.tsx` | Entry point; mounts `App` into `#root` |
| `App.tsx` | Core game simulation loop, station terminal overlays, and save persistence |
| `constants.ts` | `CONFIG` tuning numbers, station price schedules, 14 Fabricator recipes, 4 planets, POIs, Outpost modules, and Rift stages |
| `content/` | Pure catalogs and rules: `hulls.ts`, `modules.ts`, `skills.ts`, `skill-cards.ts`, `lenses.ts`, `fitting.ts`, `weapons.ts`, `flight.ts`, `hostiles.ts`, `rift-sentinel.ts`, `inventory.ts`, `market.ts`, `dialogue-audio.ts`, and `types.ts` |
| `SpriteRenderer.ts` | Fixed-cell sprite sheet animation helper for station corridor actors |
| `utils/` | Rendering, UI, and audio helpers: `ship-visuals.ts`, `mining-visuals.ts`, `warp-visuals.ts`, `sound-effects.ts`, `CargoHoldPanel.tsx`, `MarketPanel.tsx`, and `helper.tsx` |
| `assets/` | Runtime sprites, nebula backgrounds, 51 WAV effect cues, and 80 MP3 voice recordings |
| `design/` | Game design document (`game_design_document.json`), roadmap and balance log (`content-tree.md`), and asset manifest |
| `dev/` | Development scripts (`lessons.mjs`, `code-mode.ps1`), pre-push git hook (`dev/hooks/pre-push`), and the automated pull request review's scripts and rules (`tier.js`, `review-gate.js`, `risk-tiers.json`, with a `package.json` that makes Node read them as CommonJS) |
| `tests/` | Playwright specs and probe cases (`724` tests listed across `64` files), `fast-check` property invariants (`properties.spec.ts`), balance probes (`balance-probe.spec.ts`), archived real save fixtures (`fixtures/saves/`), and recorded Rift Sentinel charges (`fixtures/rift-sentinel-charges.json`) |
| `docs/` | Animated header icon (`icon.svg`), local SVG badges (`badges/`), live gameplay hero reel (`hero-reel.webp`), four animated WebP feature screens (`screen-1..4-*.webp`), animated architecture diagram (`architecture-flow.svg`), and legacy preview assets |

---

## Running Locally

Deep Belt is written in TypeScript 7.0 and React 19 and built with [Vite 8](https://vite.dev). You need [Node.js](https://nodejs.org) **22.12+** (`20.19+` on the Node 20 line also works).

### Development Server

```bash
npm install
npm run dev
```

Open the local URL printed by Vite (normally <http://localhost:5173>).

### Production Build & Preview

```bash
npm run build
npm run preview
```

The production bundle uses relative asset paths (`./`), so `dist/` can be served from any folder on a static web host. Opening `dist/index.html` directly via `file://` is blocked by browser ES module security policies; always serve `dist/` over HTTP.

### Type-Checking, Linting & Automated Play-Tests

```bash
npm run typecheck
npm run lint
npx playwright install chromium
npm test
```

`npm test` builds `dist/`, serves it locally on port `4173` (override with `PW_PORT`), and runs `465` headless Chromium tests across `61` spec files (`724` total listed across `64` files, with `259` balance and performance probe tests behind `PROBE=1`). The suite plays through the 15-step training loop, all 9 station terminals, v4-to-v5 save migrations, combat and hostile steering, destruction recovery, the Jump Gate to Vael, planetary colonies, player outposts, all three Rift stages, `fast-check` property invariants, and multiple viewport resolutions (`800x600` and `1280x800`). Balance measurements run via `PROBE=1 npx playwright test tests/balance-probe.spec.ts`. To measure just the Gunship fights in PowerShell, set `$env:PROBE='1'` and run `npx playwright test tests/balance-probe.spec.ts --grep 'gunship fight:'`. Each JSON line includes fight time, Cap, HP, per-mount shot counts and any weapon wait. Set `PROBE_OUT` to a fresh path to preserve the rows outside `test-results/`; the recorder appends to that file. Remove the flag with `Remove-Item Env:PROBE` before running the default suite.

Every push to `main` and every pull request runs `npm run typecheck`, `npm run lint` (`oxlint --deny-warnings`), `npm run build`, and five sharded Playwright Chromium jobs via GitHub Actions ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)). Pushes to `main` that pass all jobs deploy `dist/` to GitHub Pages.

The "protect main" ruleset requires those six CI jobs (`Type-check and build` and the five `Play-test in a browser` shards) to pass on a commit before it reaches `main`, by merge or by direct push. It also blocks force-pushes to `main` and deleting it. Nobody can bypass it, the owner included. It does not require a review, or a branch that is up to date with `main`.

Every pull request to `main` from a branch of this repository also gets an automated Claude review ([`.github/workflows/auto-review.yml`](.github/workflows/auto-review.yml), rules in [`REVIEW.md`](REVIEW.md) and [`dev/risk-tiers.json`](dev/risk-tiers.json)). It needs the owner's token in the `auto-review` environment. Pull requests from forks get no Claude review: the workflow gives no secret to code from outside. The gate runs in observe mode: it posts the status `auto-review/observe`, always success, saying whether it would pass. It is not a required check.

---

## Technical Notes

- **Self-contained offline runtime:** The game makes zero requests outside its own origin. `Fredoka`, `Inter`, and `JetBrains Mono` ship locally via `@fontsource`, and `vite.config.ts` sets `assetsInlineLimit: 0` so fonts are never inlined into blocked `data:` URIs.
- **Content-Security-Policy:** `index.html` enforces `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'` with `referrer: no-referrer`. Playwright's `watch()` helper fails any test that triggers an off-origin HTTP request or console error.
- **Browser save storage:** Progress saves to `localStorage` (`deep_belt_session_v5`), scoped to one browser and origin. `New Game` and `Restart Run` clear the save after confirmation; clearing browser site data erases it.
- **Developer shortcuts:** Testing shortcuts (free marks, cargo grants, teleport, forced laser heat or scan failures, Rift stage skipping with `\`) are disabled in production builds unless opened under `npm run dev` or with `?dev` appended to the URL.
- **Asset bundling:** Images and audio under `assets/` are loaded by relative URL at runtime and copied into `dist/assets/` by the `copyGameAssets()` Vite plugin in `vite.config.ts`.

---

## Contributing

Contributions, bug reports, and balance feedback are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md), [TESTING.md](TESTING.md), and [PLAYBOOK.md](PLAYBOOK.md) before opening a pull request.

## Third-Party Software

See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for bundled font, package, and generated audio attributions.

## License

Licensed under the [MIT License](LICENSE).
