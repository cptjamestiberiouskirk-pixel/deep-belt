<div align="center">

<img src="docs/icon.svg" alt="Deep Belt Icon" width="96" height="96" />

# Deep Belt

**Single-player space mining sandbox in the Harrow system — pilot industrial hulls, tune mining lasers to asteroid frequencies, and outfit your ship right in the browser.**

[![CI](https://github.com/cptjamestiberiouskirk-pixel/deep-belt/actions/workflows/ci.yml/badge.svg)](https://github.com/cptjamestiberiouskirk-pixel/deep-belt/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-7.0-3178C6?logo=typescript&logoColor=white)](tsconfig.json)
[![Vite](https://img.shields.io/badge/Vite-8.3-646CFF?logo=vite&logoColor=white)](vite.config.ts)
[![Platform](https://img.shields.io/badge/Platform-Browser%20%7C%20Self--Contained-06B6D4)](#technical-notes)

<br />

[![Play Live in Browser](https://img.shields.io/badge/%E2%96%B6%EF%B8%8F%20Play%20Live%20in%20Browser-Launch%20Deep%20Belt-22d3ee?style=for-the-badge&labelColor=0f172a)](https://cptjamestiberiouskirk-pixel.github.io/deep-belt/)

<br />

[Gameplay Loop](#-gameplay-loop) · [Controls](#controls) · [Project Layout](#project-layout) · [Running Locally](#running-locally) · [Technical Notes](#technical-notes) · [Contributing](#contributing) · [License](#license)

</div>

<p align="center">
  <img src="docs/demo.gif" alt="Deep Belt space mining gameplay in Belt Two" width="720" />
</p>

---

## ✨ Gameplay Loop

Pilot the **Ferrier** mining frigate across the Harrow system: warp to asteroid belts, lock mineral targets, tune and cycle your mining lasers, then dock at **Harrow Station** to sell or refine ore and fit upgraded ship modules. Deep Belt is a self-contained single-player sandbox with no win or lose condition — progression comes from extraction, trading, skill training, crafting, and fleet fitting.

```mermaid
flowchart LR
  A["Undock from Harrow Station"] --> B["Warp to Asteroid Belts"]
  B --> C["Lock Rock & Tune Laser Frequency"]
  C --> D["Extract Ore & Evade Raiders"]
  D --> E["Sell, Refine & Fabricate"]
  E --> F["Train Skills, Fit Modules & Upgrade Hulls"]
  F --> B
  F --> G["Jump to Vael, Outposts & The Rift"]
```

- **Frequency-Tuned Mining:** Match your mining laser frequency (`[` / `]`) to each asteroid's resonance to maximize extraction without overheating or shattering rock seams, and socket specialized crystal lenses or deploy autonomous drones.
- **Station Progression:** Walk the Harrow Station corridor to access dedicated terminals for the **Market**, **Fitting**, **Skills**, **Agent** missions, **Repair**, **Hangar**, **Refinery**, **Fabricator**, and **Schematics**.
- **Deep Frontier:** Expand beyond early belts into hostile piracy zones, construct a remote outpost, traverse the jump gate to the **Vael** system, and breach **The Rift** anomaly.

## Controls

The game plays with keyboard and mouse, or touch, in landscape orientation.

### In Space

| Input | Action |
| --- | --- |
| `W` `A` `S` `D` or Arrow keys | Thrust, turn, brake, and reverse |
| Mouse wheel | Zoom camera in and out (`0.45x`–`6.0x`); middle-click or click `ZOOM` pill to reset |
| Left-click empty space | Fly to that point |
| Left-click an object, or `Tab` | Select a target; `Tab` cycles the nearest ones |
| `L` | Lock the selected target |
| `1` / `2` | Mine / fire fitted weapon |
| `Q` / `O` | Approach / orbit target |
| `[` / `]` | Tune the mining laser to the rock's frequency (a mismatch overheats it) |
| `M` | Open the warp menu; `1`–`9`, `0`, `-` warp to a destination |
| `F` | Dock when in range |
| `J` | Use a jump gate, or open the Rift at the anomaly with `Z` |
| `E` | Salvage the nearest wreck |
| `C` / `B` / `X` / `V` | Compress exotic ore / drones / jettison cargo / deploy an outpost |
| `H` | Open full in-game controls help |
| `Esc` | Close the top menu, or open the game menu |

### Docked at Harrow Station

| Input | Action |
| --- | --- |
| `A` `D`, Left/Right arrows, or click the floor | Walk the station corridor |
| `E` | Use the nearest terminal |
| `1`–`6`, `R`, `F`, `K` | Market, Fitting, Skills, Agent, Repair, Hangar, Refinery, Fabricator, Schematics |
| Arrow keys and `Enter` | Navigate and select in terminal menus |
| `Esc` | Close the active terminal |
| `U` | Undock into space |

> Press `H` at any time in-game for the complete hotkey reference, including additional module and menu shortcuts.

## Project Layout

| Path | Contents |
| --- | --- |
| `index.html` | Host page and strict Content-Security-Policy configuration |
| `index.tsx` | Entry point; mounts `App` into `#root` |
| `App.tsx` | Core game simulation, rendering loop, station UI, and state persistence |
| `constants.ts` | Core game data and `CONFIG` tuning constants |
| `content/` | Catalogs and tuning numbers (modules, skills, hulls, flight, inventory, lenses, market, fitting, dialogue audio, and hostiles: the Skiff and the steering every hostile flies by, in `hostiles.ts`), with shared types |
| `SpriteRenderer.ts` | Procedural and sprite canvas rendering helpers |
| `utils/helper.tsx` | Input, audio, asset loading, and UI overlay helpers |
| `assets/` | Runtime images and audio assets |
| `design/` | Game design document, roadmap (`content-tree.md`), and asset manifest |
| `tests/` | End-to-end Playwright specs and `fast-check` property tests |

## Running Locally

Deep Belt is written in TypeScript and React 19 and built with [Vite](https://vite.dev). You need [Node.js](https://nodejs.org) **22.12+** (`20.19+` on the Node 20 line also works).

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

`npm test` builds `dist/`, serves it locally, and plays the game in headless Chromium across the full training loop, every station terminal, save/load migrations, combat, destruction recovery, the jump gate to Vael, outposts, the Rift, property-based invariants, and multiple viewport resolutions.

Every push and pull request runs type-checking, `oxlint`, production bundling, and sharded Playwright browser tests via GitHub Actions ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)). Pushes to `main` that pass all checks automatically deploy `dist/` to GitHub Pages.

## Technical Notes

- **Zero External Network Calls:** The game is completely self-contained. Fonts (`Fredoka`, `Inter`, `JetBrains Mono`) are bundled locally, and the runtime makes no external requests.
- **Strict Content-Security-Policy:** `index.html` enforces a `self`-only CSP that blocks inline scripts and third-party origins. Widening asset origins requires updating that policy.
- **Browser Save Storage:** Progress autosaves to `localStorage` per browser and origin. **New Game** and **Restart Run** clear the active save after confirmation; clearing browser site data also erases saved progress.
- **Developer Shortcuts:** Debug tools (free marks, cargo grants, teleport, forced laser heat/scan failures, Rift stage skip) are disabled in production builds and enabled under `npm run dev` or by appending `?dev` to the URL.
- **Runtime Assets & Tuning:** Ship/world tuning values (thrust, max speed, mining yield, hold size) live in `CONFIG` inside `constants.ts`. Images and audio under `assets/` are loaded by URL at runtime and copied into `dist/assets/` by `vite.config.ts`.

## Contributing

Contributions, bug reports, and balance feedback are welcome! Please read [CONTRIBUTING.md](CONTRIBUTING.md) and [TESTING.md](TESTING.md) before opening a pull request.

## Third-Party Software

See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for bundled font and dependency attributions.

## License

Licensed under the [MIT License](LICENSE).
