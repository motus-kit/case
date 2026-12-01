<p align="center"><img src="docs/images/header.jpg" alt="case: the viewer's overview, a component page and casekit ls in a terminal" width="100%"></p>

<p align="center">
  <b>Component docs and screenshots, for agents and people.</b><br>
  One small server and a CLI. Any component, in any state, as a PNG or a live page.
</p>

<p align="center">
  <img alt="Bun 1.3" src="https://img.shields.io/badge/Bun-1.3-000?logo=bun">
  <img alt="React 19" src="https://img.shields.io/badge/React-19-000?logo=react">
  <img alt="TypeScript strict" src="https://img.shields.io/badge/TypeScript-strict-000?logo=typescript">
  <img alt="No runtime dependencies" src="https://img.shields.io/badge/runtime%20deps-0-000">
</p>

---

## What it does

- **Shoot**: `casekit shot Button:danger` renders a component in a real browser and writes a PNG. A shot that hasn't changed isn't taken again.
- **Inspect**: `casekit inspect Button` prints props, types, defaults, variants and files, read from your TypeScript.
- **View**: `casekit open` shows every component, with a playground to edit props, variants below it, and light, dark or system mode.
- **Built for agents**: short output, `--json` everywhere, fixed exit codes, and a skill that teaches an agent the CLI.

Web (React) works today, and React Native and SwiftUI work on the iOS simulator, Compose on an Android emulator or device. The packages aren't published yet: until they are, use case inside this workspace.

## Screens

|                                Light                                 |                                Dark                                |
| :------------------------------------------------------------------: | :----------------------------------------------------------------: |
|   <img src="docs/images/overview-light.png" alt="Overview, light">   |   <img src="docs/images/overview-dark.png" alt="Overview, dark">   |
| <img src="docs/images/component-light.png" alt="Button page, light"> | <img src="docs/images/component-dark.png" alt="Button page, dark"> |

<sub>Taken from <code>examples/web</code>. Run <code>pnpm readme</code> to take them again, the header too.</sub>

## Start

Once the packages are published, in a React project (Node only, no Bun):

```sh
npm i @motus-kit/case-web
npm i -D @motus-kit/case typescript
npx casekit init            # --provider if components need a theme or context around them
npx casekit shot Button     # the first one downloads the browser case shoots with, about 105 MB
npx casekit open            # the viewer
```

macOS and Linux (glibc), arm64 and x64. The server starts when a command needs it and stops when idle.

### From this repo

To build it you need [Bun](https://bun.sh) (the version in `.bun-version`) and pnpm.

```sh
pnpm install
pnpm binary --install      # once: puts casekit in ~/.local/bin, which must be on your PATH
cd examples/app
casekit ls                 # what there is
casekit shot TaskRow:due   # a PNG in .case/compare/, held against .case/baseline/
casekit inspect TaskRow    # its props and types
casekit open               # the viewer
```

`casekit` is one file and needs no Bun or Node to run. It works from any folder of any project that has the `@motus-kit` packages. Without installing it, `pnpm exec casekit` in a project does the same. After `pnpm binary --install` again, run `casekit stop` in projects whose server is up, so they start the new one.

## Add case to a package

1. Install as above. In this workspace instead, add `@motus-kit/case`, `@motus-kit/case-cli` and `@motus-kit/case-web` as `workspace:*` dev dependencies, with the rest of [examples/app/package.json](examples/app/package.json).
2. Run `casekit init`. `typescript` is what `inspect` reads types with.
3. Put a doc beside a component:

   ```tsx
   // src/Button.doc.tsx
   import { action, doc } from "@motus-kit/case";
   import { Button } from "./Button";

   export default doc(Button, {
     props: { title: "Save", onPress: action("onPress") },
     variants: { disabled: { disabled: true } },
   });
   ```

4. Run `casekit shot Button:disabled`.

## React Native

`examples/expo` is a working setup. In short:

1. `npm i @motus-kit/case-react-native` and `npm i -D @motus-kit/case`. In `metro.config.js`, wrap the config: `module.exports = withCase(getDefaultConfig(__dirname))`, with `withCase` from `@motus-kit/case-react-native/metro`.
2. Add a route that renders only the host, such as `app/case.tsx`: `export default () => <CaseHost />` from `@motus-kit/case-react-native`.
3. Run a dev build in a simulator, then open the route from a cold start:

   ```sh
   xcrun simctl terminate booted <bundle id>
   xcrun simctl openurl booted <scheme>://case
   casekit shot --target react-native --all
   ```

A cold start mounts only the host. With a home screen under it, a component that throws takes the whole app down. A shot waits for Fast Refresh, so Metro must be running; if every shot says `not fresh`, look for a syntax error first, then restart Metro. Each booted simulator with the route open gets its own shot.

## SwiftUI

`examples/swiftui` is a working setup. In short:

1. Add this repository as a Swift package. Link `CaseKit` to the app target and add `CasePlugin` as its build tool plugin.
2. Put a doc beside a view:

   ```swift
   // PillButton.doc.swift
   import CaseKit
   import SwiftUI

   struct PillButtonDoc: CaseDoc {
     struct Props: Codable {
       var title = "Save"
       var enabled = true
     }

     static let variants: [String: Props] = ["disabled": .init(enabled: false)]

     func body(_ p: Props) -> some View {
       PillButton(title: p.title).disabled(!p.enabled)
     }
   }
   ```

3. Show `CaseHost()` as the whole screen in a debug build, then run it in a simulator and `casekit shot --target ios --all`.

Saved values in `Props` and `variants` show in the next shot with no rebuild. A change to the fields of `Props`, or to a component, is refused as `rebuild the app` until you do.

## Compose

`examples/compose` is a working setup. In short:

1. Add `debugImplementation` of `com.motus-kit:case-android` and `kspDebug` of `com.motus-kit:case-ksp`, with the KSP plugin.
2. Put a doc beside a composable:

   ```kotlin
   // PillButton.doc.kt
   @CaseDoc
   object PillButtonDoc {
     data class Props(val title: String = "Save", val enabled: Boolean = true)

     val variants = mapOf("disabled" to Props(enabled = false))

     @Composable
     fun Render(p: Props) {
       PillButton(p.title, enabled = p.enabled) {}
     }
   }
   ```

3. Keep docs out of release builds:

   ```kotlin
   tasks.withType<KotlinCompile>().matching { "Release" in it.name }.configureEach { exclude("**/*.doc.kt") }
   ```

4. Show `CaseHost()` from `com.motuskit.casekit` as the whole screen of an activity in `src/debug`, inside your theme. Run it and `casekit shot --target android --all`.

The server finds devices with `adb` and forwards its port to them. Saved values need no rebuild, as with SwiftUI. Enum entries are written in lower camel case: `PRIMARY` and `Primary` are both `primary`.

## Use it with an agent

```sh
casekit skill                    # for the tools this project already uses
casekit skill claude opencode    # or name them: claude, github, opencode
```

This adds or updates `skills/case/SKILL.md` in each tool's folder.

## Commands

| Command                            | What it does                                   |
| ---------------------------------- | ---------------------------------------------- |
| `casekit ls`                       | List docs and variants                         |
| `casekit shot <id>[:variant]`      | Screenshot one, several, or `--all`            |
| `casekit inspect <id>`             | Props, types, defaults, variants, files        |
| `casekit open [<id>]`              | The viewer, in your browser                    |
| `casekit show <id>` / `set <id> …` | Drive an open viewer: pick a doc, change props |
| `casekit build`                    | A static copy of the viewer                    |
| `casekit status` / `logs` / `stop` | The server                                     |

`casekit help <command>` lists flags.

## Repo

| Path              | What it is                                                                        |
| ----------------- | --------------------------------------------------------------------------------- |
| `packages/core`   | The doc API and the protocol, published later as `@motus-kit/case`                |
| `packages/server` | Finds docs, builds them, drives the browser, caches shots                         |
| `packages/cli`    | The `casekit` command and the agent skill                                         |
| `clients/web`     | What renders a component, and the viewer                                          |
| `examples`        | Projects using case, all built and shot by the tests ([more](examples/README.md)) |
| `docs`            | [Plan](docs/plan.md), [progress](docs/progress.md), [benchmarks](docs/bench.md)   |

Why it exists: [VISION.md](VISION.md).

## Work on case

```sh
pnpm check         # lint, types and tests; prints failures only
pnpm check --e2e   # the same, and fails if the browser isn't installed
pnpm fix           # format
pnpm test -u       # update goldens
pnpm bench         # timings
pnpm binary        # dist/casekit
pnpm pack:npm      # what npm gets, in dist/npm; then bun scripts/fresh.ts installs it in a new project
```
