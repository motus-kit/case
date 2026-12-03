# case: vision

Every UI component, on every platform, renderable on demand from one tiny server. An agent or a person can see any component in any state with one command.

## Why

- Agents change UI they can't see. case gives them eyes: `casekit shot Button --target all --json` returns PNG paths in under a second.
- Teams ship the same component in React, React Native, SwiftUI and Compose. case shows all of them under one id (the file stem), side by side, and `casekit inspect` flags where their interfaces drift.
- Storybook-style tools are web-first, heavy, and built around addons. case is a protocol plus a CLI, and nothing more.

## Principles

1. **CLI first.** Every capability is a CLI command with `--json`. A UI is a client, never the core.
2. **Server agnostic of client.** The server holds docs and props, and it captures. It never renders and never imports user component code. The clients render.
3. **One contract.** A single JSON-RPC 2.0 contract, typed once in TS. It is generated for Swift and Kotlin, and the CLI, clients and agents all speak it.
4. **Idiomatic docs per platform.** `.doc.tsx`, `.doc.swift`, `.doc.kt`. Each one reads like its platform, with no cross-language DSL.
5. **Props are data.** JSON only. Functions become actions, and nodes become slots. That keeps props editable live, diffable and transferable.
6. **Minimal install.** One required package, platform clients opt in. Zero runtime npm deps. The CLI is a prebuilt binary, so users don't need Bun.
7. **Fast or it's wrong.** Measured budgets:
   - < 100 ms to start
   - < 20 ms from a props edit to the re-render
   - < 80 ms per warm web shot
   - < 50 MB idle
8. **Use the user's toolchain.** case never owns Metro, Xcode or Gradle builds. The one exception is the web client, which it builds.
9. **Less code.** Plain functions, small files, no abstraction before its second use. Lint, types, tests and size budgets run as one fast `pnpm check`, so a failure shows in seconds.

## Non-goals (for now)

- Interactions before a shot (tap, scroll, type). This comes in a later round as actions.
- Visual diffing and baselines. Shots plus an index file are enough for agents and people to compare.
- An addon or plugin ecosystem.
- Android Views. Compose only.
- Launching or building apps for the user.

## Shape

```
case.config.tsx ─┐
*.doc.{tsx,swift,kt} ─► case server (Bun binary) ◄─ JSON-RPC ─► CLI / agents
                              │  ▲
                   render ▼  │ rect
               web · react-native · SwiftUI · Compose clients
                              │
                capture (CDP · simctl · adb) ─► .case/shots/ vs baseline/
```

Details: [docs/plan.md](docs/design/plan.md).
