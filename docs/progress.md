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

## Next

Phase 0, remaining (see plan § Phases → 0):

1. **Next step:** exit checks. Break a file per own rule (and size, biome, types, test) and confirm one-line failures; run `pnpm check` twice on a clean and a broken tree and diff the bytes before the summary; `pnpm fix` twice, no diff; 20 seeded `pnpm test` runs. Record results here.
2. Confirm CI is green on `feat/phase-0` (`gh run list --branch feat/phase-0`).

`gen-fresh` waits until `gen` exists.

Then phase 1 (Foundations): the three spikes first (compiled binary runs `Bun.plugin` on user `.tsx`; `Bun.spawn` extra fds for `--remote-debugging-pipe`; tsgo API resolves `ComponentProps`), with notes in `docs/spikes/`. Then `core`: `t` builder, `contract.ts` v1, `Peer`, `defineConfig` + loader, `fixtures/rpc`.

## Notes

- `bunx tsgo` / `bunx biome` silently do nothing here. Scripts call `node_modules/.bin/<tool>` directly.
- tsconfig `include` needs `**/*` globs (`packages/*/src` alone matched no files with tsgo).
- The Stride repo's worktree guard blocks compound shell commands touching this repo from that session. Use plain commands or `git -C`.
- Open decision: native capture default (phase 9, by measurement). Recommendation: client-side snapshot, `simctl`/`adb` fallback.
