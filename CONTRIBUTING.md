# Contributing to Deep Belt

Thank you for your interest in contributing to **Deep Belt**! This guide covers local setup, verification standards, and pull request expectations.

## Prerequisites

- **Node.js** `22.12` or newer (`20.19+` on Node 20 also works)
- **npm** (uses lockfile via `npm ci`)
- **Playwright Chromium** (`npx playwright install chromium`) for end-to-end browser verification

## Local Development Workflow

1. Clone the repository and install dependencies cleanly:
   ```bash
   npm ci
   npx playwright install chromium
   ```
2. Enable the repository's pre-push sanity hook:
   ```bash
   git config core.hooksPath dev/hooks
   ```
3. Start the Vite development server:
   ```bash
   npm run dev
   ```
   Append `?dev` to the local URL if you need developer testing shortcuts while iterating.

## Code & Architecture Conventions

- **Self-Contained Runtime:** Deep Belt makes zero network requests to external origins. Keep all assets, fonts, and scripts self-hosted so `index.html`'s strict Content-Security-Policy continues to pass without console or network errors.
- **Catalogs & Tuning:** Shared modules, hulls, skills, market listings, fitting logic, and hostile flight parameters live under `content/` and `constants.ts`. Pure rules in `content/` are backed by `fast-check` property tests in `tests/properties.spec.ts`.
- **Line Endings:** Respect `.gitattributes` rules (`App.tsx` stays `CRLF`; files pinned to `eol=lf` stay `LF`; never introduce `w/mixed` line endings). Check with `git ls-files --eol` before committing.
- **Playbook & Lessons:** Before modifying game, test, or build code, review `TESTING.md` and `PLAYBOOK.md` (`node dev/lessons.mjs --check` validates format integrity). Files listed in `.github/CODEOWNERS` (`AGENTS.md`, `CLAUDE.md`, `LESSONS.md`, `PLAYBOOK.md`) govern contributor/agent workflows—propose changes to those in dedicated commits rather than mixing them into gameplay changes.

## Verification Checklist

Every change must be verified before opening a pull request (see [TESTING.md](TESTING.md) for full details):

```bash
npm run typecheck
npm run lint
npm run build
npm test
```

- Run targeted Playwright specs (`npx playwright test tests/<feature>.spec.ts`) while iterating, and run the full suite (`npm test`) before submitting gameplay or UI changes.
- Include a `Verified: ...` line in your commit message body summarizing what ran (for example, `Verified: typecheck, lint, build, and tests/space.spec.ts`), as enforced by `dev/hooks/pre-push`.

## Submitting a Pull Request

1. Create a focused branch from `main` for a single bug fix, improvement, or feature.
2. Confirm `git status` and `git ls-files --eol` are clean with no leftover scratch files or `test-results/` artifacts.
3. Open a pull request filling out `.github/PULL_REQUEST_TEMPLATE.md` with clear reproduction or verification notes.

## License

By contributing to Deep Belt, you agree that your contributions will be licensed under the [MIT License](LICENSE).
