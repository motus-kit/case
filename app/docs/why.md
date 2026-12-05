---
order: 2
---

# Why case

Agents change UI they can't see. case gives them eyes: `casekit shot Button --json` returns a PNG path in well under a second, and `casekit check` says, with one exit code, whether anything changed.

Teams ship the same component in React, React Native, SwiftUI and Compose. case shows all of them under one name, side by side, and `casekit inspect` flags where their interfaces drift.

Storybook-style tools are web-first, heavy, and built around addons. case is a protocol and a CLI, and nothing more.

## What it holds to

- **CLI first.** Every capability is a command with `--json`. A UI is a client, never the core.
- **Docs read like their platform.** `.doc.tsx`, `.doc.swift`, `.doc.kt`. No cross-language format.
- **Props are data.** JSON only. Functions become actions and nodes become slots, so props stay editable, diffable and easy to pass around.
- **Small.** One required package, no runtime npm dependencies, a prebuilt binary for the CLI.
- **Fast or it's wrong.** Budgets are measured on every pull request: a props edit reaches the preview in milliseconds, and a warm shot takes tens of them.
- **Your toolchain.** case never owns Metro, Xcode or Gradle. It uses what the app already runs.
