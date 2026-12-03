---
name: dev-checks
description: Run the repo's checks to catch every problem before a commit or PR. Use after changing code or docs in this repo, before committing, or when CI fails.
---

# Dev checks

One command runs everything CI runs on code:

```sh
pnpm check --e2e
```

It formats-checks and lints (biome), checks repo rules (files under 300 lines, package.json, generated Swift and Kotlin types fresh), type-checks (tsgo), runs every test, and checks size budgets. It prints only failures as `file:line rule message`, then one `summary` line. Exit 0 means clean.

| Flag        | Use                                                                 |
| ----------- | ------------------------------------------------------------------- |
| `--e2e`     | Fail if the browser isn't installed, as CI does. Use before a PR    |
| `--changed` | Only files changed from `main`; the pre-commit hook runs this       |
| `--json`    | Failures as JSON                                                    |

## Fixing

- Format: `pnpm fix`, then run the check again.
- A golden test changed on purpose: `pnpm test -u`, and read the diff.
- Generated types stale (`gen-fresh`): `pnpm gen`.
- Browser missing: `pnpm exec casekit doctor --install`.
- A file over 300 lines: split it, don't raise the limit.
- A size budget over (`scripts/size.ts`): cut code first; raise the budget only for real new features.

## Beyond `pnpm check`

Only when the change touches them:

- Swift client: `pnpm test:swift`
- Kotlin client: `pnpm test:kotlin` (JDK 17, Android SDK)
- Packaging: `pnpm pack:npm && bun scripts/fresh.ts`
- Speed: `pnpm bench`, `pnpm bench:native`

Never skip the pre-commit hook (`--no-verify`); fix what it reports.
