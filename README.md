<div align="center">

<img src="docs/icon.svg" alt="Deep Belt Icon" width="96" height="96" />

# Deep Belt

**A 2D space mining game for the browser. Pilot the Ferrier mining frigate in the Harrow system, tune lasers to asteroid frequencies, and sell ore to upgrade your ship.**

[![CI](https://github.com/cptjamestiberiouskirk-pixel/deep-belt/actions/workflows/ci.yml/badge.svg)](https://github.com/cptjamestiberiouskirk-pixel/deep-belt/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-7.0-3178C6?logo=typescript&logoColor=white)](tsconfig.json)
[![Vite](https://img.shields.io/badge/Vite-8.3-646CFF?logo=vite&logoColor=white)](vite.config.ts)
[![Platform](https://img.shields.io/badge/Platform-Browser%20%7C%20Self--Contained-06B6D4)](#technical-notes)

<br />

[![Play Live in Browser](https://img.shields.io/badge/%E2%96%B6%EF%B8%8F%20Play%20Live%20in%20Browser-Launch%20Deep%20Belt-22d3ee?style=for-the-badge&labelColor=0f172a)](https://cptjamestiberiouskirk-pixel.github.io/deep-belt/)

<br />

[How the Game Works](#how-the-game-works) · [Controls](#controls) · [Project Layout](#project-layout) · [Running Locally](#running-locally) · [Technical Notes](#technical-notes) · [Contributing](#contributing) · [License](#license)

</div>

<p align="center">
  <img src="docs/demo.gif" alt="Deep Belt space mining gameplay in Belt Two" width="720" />
</p>

---

## How the Game Works

Pilot the **Ferrier** mining frigate: warp to asteroid belts, lock targets, cycle your mining lasers, then dock at Harrow Station to sell or refine ore and fit upgraded modules. Deep Belt is a single-player sandbox with no win or lose condition. Progress comes from mining, trading, and fitting.

```mermaid
flowchart LR
  A["Undock from Harrow Station"] --> B["Warp to Asteroid Belts"]
  B --> C["Lock Target & Tune Laser Frequency"]
  C --> D["Mine Ore & Evade Raiders"]
  D --> E["Sell, Refine & Fabricate"]
  E --> F["Train Skills, Fit Modules & Upgrade Ship"]
  F --> B
  F --> G["Jump to Vael, Outposts & The Rift"]
```

- **Laser tuning:** Match your mining laser frequency (`[` / `]`) to the rock's frequency. A mismatch overheats the laser. Socket crystal lenses or launch mining drones to help.
- **Station terminals:** Walk the corridor at Harrow Station to visit the Market, Fitting, Skills, Agent, Repair, Hangar, Refinery, Fabricator, and Schematics terminals.
- **Beyond the belt:** Construct an outpost, travel through the jump gate to the Vael system, or explore the Rift anomaly.

## Controls

The game plays with keyboard and mouse, or touch, in landscape orientation.

### In Space

| Input | Action |
| --- | --- |
| `W` `A` `S` `D` or Arrow keys | Thrust, turn, brake, and reverse |
| Mouse wheel | Zoom camera in and out (`0.45x` to `6.0x`); middle-click or click `ZOOM` pill to reset |
| Left-click empty space | Fly to that point |
| Left-click an object, or `Tab` | Select a target; `Tab` cycles the nearest ones |
| `L` | Lock the selected target |
| `1` / `2` | Mine / fire fitted weapon |
| `Q` / `O` | Approach / orbit target |
| `[` / `]` | Tune the mining laser to the rock's frequency (a mismatch overheats it) |
| `M` | Open the warp menu; `1` to `9`, `0`, `-` warp to a destination |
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
| `1` to `6`, `R`, `F`, `K` | Market, Fitting, Skills, Agent, Repair, Hangar, Refinery, Fabricator, Schematics |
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

- The game is self-contained. It makes no network requests beyond its own files, and the fonts (`Fredoka`, `Inter`, `JetBrains Mono`) are bundled locally.
- `index.html` carries a Content-Security-Policy that allows only the game's own files and blocks inline scripts. If you add assets from another origin, the policy must be updated to match.
- Progress saves to the browser's `localStorage`, so a save belongs to one browser on one address. New Game and Restart Run clear the save after confirmation; clearing browser site data also erases it.
- Developer shortcuts (free marks, cargo grants, teleport, forced laser heat or scan failures, skipping a Rift stage) are disabled in production builds. They work under `npm run dev` or when the page is opened with `?dev` added to the address.
- Tuning values such as thrust, max speed, mining yield, and cargo capacity live in the `CONFIG` object in `constants.ts`.
- Images and audio in `assets/` are loaded by URL at runtime and copied into `dist/assets/` by `vite.config.ts`.

## Contributing

Contributions, bug reports, and balance feedback are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) and [TESTING.md](TESTING.md) before opening a pull request.

## Third-Party Software

See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for bundled font and dependency attributions.

## License

Licensed under the [MIT License](LICENSE).
