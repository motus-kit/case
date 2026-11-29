# Progress

Handoff notes for the next agent. Read [VISION.md](../VISION.md) and [plan.md](plan.md) first. Update this file at the end of every session: move items from Next to Done, and log anything learned.

## How to work

- `pnpm install` (sets the git hook), then `pnpm check` after every edit. It prints failures only, then `summary …`. `pnpm check --json` to parse, `pnpm fix` to autoformat.
- Tools are pinned: Bun in `.bun-version`, pnpm in `packageManager`, exact dev deps (`.npmrc` `save-exact`).
- Commit small, push to `origin main` (`git@github.com:motus-kit/case.git`).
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
  - `.claude/worktrees` is gitignored.

## Next

Phase 0, remaining (see plan § Phases → 0):

1. Own rule `gen-fresh` (once `gen` exists) and `size.ts` package budgets (core 900, server 3,500, cli 900, gen 500, case-web 1,200).
2. Make biome output one line per failure (`--reporter=github` or parse `--reporter=json`) instead of the raw block check.ts prints now.
3. Golden test helper: `expectGolden(name, text)` writing `*.golden`, updated with `pnpm test -u` (add `scripts/test.ts`).
4. Exit checks: break a file per own rule and confirm one-line failures; run `pnpm check` twice and diff; 20 seeded test runs.
5. Confirm CI is green on both OSes.

Then phase 1 (Foundations): the three spikes first (compiled binary runs `Bun.plugin` on user `.tsx`; `Bun.spawn` extra fds for `--remote-debugging-pipe`; tsgo API resolves `ComponentProps`), with notes in `docs/spikes/`. Then `core`: `t` builder, `contract.ts` v1, `Peer`, `defineConfig` + loader, `fixtures/rpc`.

## Notes

- `bunx tsgo` / `bunx biome` silently do nothing here. Scripts call `node_modules/.bin/<tool>` directly.
- tsconfig `include` needs `**/*` globs (`packages/*/src` alone matched no files with tsgo).
- The Stride repo's worktree guard blocks compound shell commands touching this repo from that session. Use plain commands or `git -C`.
- Open decision: native capture default (phase 9, by measurement). Recommendation: client-side snapshot, `simctl`/`adb` fallback.
