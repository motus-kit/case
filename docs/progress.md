# Progress

Handoff notes for the next agent. Read [VISION.md](../VISION.md) and [plan.md](plan.md) first. Update this file at the end of every session: move items from Next to Done, and log anything learned.

## How to work

- `pnpm install` (sets the git hook), then `pnpm check` after every edit. It prints failures only, then `summary …`. `pnpm check --json` to parse, `pnpm fix` to autoformat.
- Tools are pinned: Bun in `.bun-version`, pnpm in `packageManager`, exact dev deps (`.npmrc` `save-exact`).
- Commit small, push to the feature branch (`git@github.com:motus-kit/case.git`); the user merges to main.
- Work web first. Native clients wait for the phase 5 review gate with the user.

## Done

- Plan, vision, example flows, agent-first output rules, CLI design, phase 0 guardrails (`docs/plan.md`).
- Phase 0, part 1:
  - pnpm workspace (`packages/{core,server,cli,gen}`, `clients/web`, `examples/*`), skeleton `package.json` + `src/index.ts` per package. `core` is published as `@motus-kit/case`.
  - `tsconfig.base.json` (strict, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`).
  - Biome 2.6.9 (`biome.json`: no `any`, no console, no `!` outside scripts/tests).
  - tsgo 7.0.0-dev.20260707.2 for types.
  - Own lint rules in `scripts/lint/rules.ts` with tests: `file-size` (300), `no-env`, `boundaries`, `no-runtime-deps`.
  - `scripts/check.ts`: own rules + biome + tsgo + `bun test --randomize` in parallel, fixed `TZ`/`LC_ALL`/`COLUMNS`, sorted failures, `--changed`, `--json`. Runs in ~130 ms on the skeleton.
  - `scripts/fix.ts`, `.githooks/pre-commit` (`pnpm check --changed`), CI on macOS + Linux (`.github/workflows/check.yml`).
  - `.claude/worktrees` is gitignored. CI is green on macOS and Linux for `main`.
- Phase 0, part 2:
  - `scripts/size.ts` budgets, run by check. `scripts/parse.ts`: biome, tsgo and test failures as `file:line rule message`.
  - `scripts/golden.ts` (`expectGolden(import.meta.dir, name, text)`), `pnpm test [-u]`, fixed env in `scripts/env.ts`. Test seed is on the summary line.

- Phase 0 exit checks (verified 2026-11-29): every own rule trips with a one-line failure (size by unit test); clean and broken trees give identical bytes before the summary; `pnpm fix` twice, no diff; 20/20 seeded test runs; CI green on `feat/phase-0`, both OSes. `gen-fresh` still waits for `gen`.
- Phase 1: spikes (`docs/spikes/`, tried on macOS arm64 only), `core` (`t`, contract, `Peer`, doc API, `fixtures/rpc`), config loader (`packages/server/src/config.ts`, in the server because browsers import core).
- Phase 2, part 1: doc bundling/eval (`bundle`, `evaluate`, `eval.worker`), discovery, `docs.ts` (ids, refs, overrides), `log.ts`.
- Phase 2: web build (`web.ts`), server, daemon, watch, CLI (all commands), `fixtures`/goldens.
- Phase 3: web frame and host, browser pool, capture, shot cache, `case build`, viewer (`clients/web/src/viewer`), `examples/web` and `examples/plain`. Viewer checked by hand in a browser on both the live server and the static build: index, component, variant, props edit, actions, shoot, compare, shots, reload on save, server stop and return, unknown doc. `scripts/e2e.test.ts` runs the path in the pinned browser; it is skipped where that isn't installed (`case doctor --install`), but `pnpm check --e2e` fails without it. CI installs the browser and runs that on macOS and Linux (green, run 46328286181).
- Viewer has no status or log page, and the server no longer pushes log lines to viewers (user's decision; the CLI has both).
- Agent skill: `case skill [claude github opencode]` adds or updates `skills/case/SKILL.md`; source `packages/cli/skills/case/SKILL.md`, this repo uses `.claude/skills/case` (a test fails when it is stale: run `bun packages/cli/src/main.ts skill`). Biome skips `SKILL.md`: its formatter breaks nested frontmatter.
- Viewer errors show source positions: the `error.explain` method maps them on the server (checked by hand in the viewer; a server cwd other than the root and a server lost mid lookup are untested).
- CLI thin entry (`http.ts`, `status.ts`): no fetch, node:fs, node:path or process.stdout on the common path.
- `case stop` took its full 5 s and could leave the process up. Connections closing during a stop re-armed the idle timer, and a page that had not connected kept a 10 s timer. Now 0.13-0.34 s: no re-arm after stop, and the CLI exits once output is flushed. No test times this yet.

- Viewer style: the user signed off on design 1, Grid (playground with code and props on top, variants under it, light/dark/system, light blue title name). Built in `33a43f7`.
- Viewer tests (`scripts/viewer.test.ts`, pinned browser): DOM outlines as goldens for 8 pages, prop edits, modes, no sideways scroll at 390 and 1280. `pnpm bench` is in CI (Linux). Numbers per round: [bench.md](bench.md). What is left is marginal or needs a bigger change.

## Next

1. User reviews screenshots of the real viewer.
2. Phase 4 (Inspect, TSX). Then stop: phase 5 is the user's review gate.
3. User decides on `status` speed (see Notes).

## Notes

- `bunx tsgo` / `bunx biome` silently do nothing here. Scripts call `node_modules/.bin/<tool>` directly.
- tsconfig `include` needs `**/*` globs (`packages/*/src` alone matched no files with tsgo).
- The Stride repo's worktree guard blocks compound shell commands touching this repo from that session. Use plain commands or `git -C`.
- Open decision: native capture default (phase 9, by measurement). Recommendation: client-side snapshot, `simctl`/`adb` fallback.
- Doc eval, warm: ~1 ms typical. A 500-file barrel of `export { X } from` lines takes ~3.8 ms (target 5, on a busy machine). Still over: `export *` ~11 ms, 500 folders with index.ts 17-39 ms, 500 real `.ts` files ~10 ms (9 ms is plain `Bun.build`).
- A doc that uses `instanceof` on a stubbed import loops forever. A stub can't be a superclass or be called with `new`.
- No persisted doc index: eval is cheap enough to rescan at start.
- Not checked: static build viewer since the restyle, offline note, width select. Themes that use `prefers-color-scheme` don't follow the viewer toggle; use `[data-theme]`.
- Linux, seen on CI (3 of 3 runs of 150 saves): a save now and then gets no `change` event, so an open viewer stayed on the old text. Why is not proven (Bun's `fs.watch` is the suspect). `App.#missed` compares mtimes every 500 ms while a viewer is open, so such a save shows within ~0.6 s. A new or removed doc whose event is lost is not covered.
- Suspected, not seen: `Web.build` treats a file as read if its mtime is before the build began; Linux mtimes lag by up to a clock tick, so a save within ~4 ms of a build start could count as built.
- CI red on ubuntu, cause unknown: e2e "a shot right after a save is never stale" once, and the provider test once. Clean since in 3 full CI runs, 15 runs alone and 8 under load, so unexplained, not fixed. Failures now print the error message.
- Flake, cause unknown, not reproduced (2160 loaded calls clean), seen twice: `http.test.ts` "bodies larger…" got "the server closed the connection". The two tests now use separate sockets so one can't fail the other.
- Timings measured on macOS arm64 only (tests pass on Linux in CI): status with auto-start 142-145 ms (target 150), status on a running server ~36 ms by the pnpm bin, ~20 ms direct (target 15, **not met**: Bun startup alone is 13.6-14.6 ms; options for the user: `.npmrc` `prefer-symlinked-executables=true` 22.1 ms, compiled binary 16.6 ms, a small non-Bun client), warm shot 40-50 ms server / 90-105 ms wall, save to shot ~100 ms, 100 changed shots 1.9 s (target 2 s, narrow).
- Bun's resolver can answer "not found" when `Bun.resolveSync` runs while a build reads the same folders, then keep that answer. `web.ts` resolves React and case before building.
- Public files count toward every web doc's rev (path and mtime), so changing one reshoots all docs.
- Build source maps name files relative to the server's cwd.
- Gaps: no Tailwind/plugins, workspace packages outside the root aren't watched (checked at shot time), `.swift`/`.kt` docs ignored, static builds show raw viewer stacks.
- Flake: e2e "a provider that throws or won't build … then recovers" can fail on a cold browser under heavy load (base 6/50, after viewer-stacks 5/50).
