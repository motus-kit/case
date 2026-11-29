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

## Next

1. **Next step:** phase 2 server (`web.ts` build, `server.ts`, daemon, watch), then the CLI, then phase 3 (web client, browser, capture).
2. `examples/`, unstyled viewer, three styled mockups for the user to pick from. Then stop and wait for the pick.

## Notes

- `bunx tsgo` / `bunx biome` silently do nothing here. Scripts call `node_modules/.bin/<tool>` directly.
- tsconfig `include` needs `**/*` globs (`packages/*/src` alone matched no files with tsgo).
- The Stride repo's worktree guard blocks compound shell commands touching this repo from that session. Use plain commands or `git -C`.
- Open decision: native capture default (phase 9, by measurement). Recommendation: client-side snapshot, `simctl`/`adb` fallback.
- Doc eval, warm: ~1 ms typical. A doc importing a 500-file barrel takes ~10-12 ms, over the 5 ms phase 2 target. Not fixed.
- No persisted doc index: eval is cheap enough to rescan at start.
