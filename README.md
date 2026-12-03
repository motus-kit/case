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
- **Compare**: the first shot of each variant becomes its baseline in `.case/baseline/`, committed with your code. A later shot that differs gets a diff image, and Accept in the viewer takes it as the new baseline. Baselines remember where they were shot: the OS for web, the device and its OS for native (`.case/baseline/env.json`): shots from another are skipped with the difference, until `casekit shot --new-env` makes it theirs.
- **Inspect**: `casekit inspect Button` prints props, types, defaults, variants and files, read from your TypeScript.
- **View**: `casekit open` shows every component, with a playground to edit props, variants below it, and light, dark or system mode.
- **Built for agents**: short output, `--json` everywhere, fixed exit codes, and a skill that teaches an agent the CLI.

Web (React) works today, and React Native and SwiftUI work on the iOS simulator, Compose on an Android emulator or device. The packages aren't published yet: until they are, use case inside this workspace.

## See it run

No screenshots here to go stale: run it and watch. From a clone, after `pnpm install` and `pnpm binary --install`:

```sh
cd examples/web
casekit open               # the viewer: every component, a playground, light and dark
casekit shot --all         # every variant as a PNG, then again: cached, a few ms
casekit shot Button --watch   # edit src/Button.tsx and watch each save land as a new shot
```

On a native client, the same commands drive the app on the device. Each shot comes with the app's own picture and its accessibility tree.

```sh
# SwiftUI, in the iOS simulator
cd examples/swiftui
xcodebuild -scheme Example -destination 'platform=iOS Simulator,name=iPhone 17' \
  -derivedDataPath .build -skipPackagePluginValidation build
xcrun simctl install booted .build/Build/Products/Debug-iphonesimulator/Example.app
xcrun simctl launch booted dev.motuskit.caseswiftui
casekit shot --target ios --all
casekit tree PillButton --target ios   # the tree beside the shot

# React Native (Expo dev build), in the iOS simulator
cd examples/expo
pnpm install --ignore-workspace && pnpm ios   # builds, installs and starts Metro
xcrun simctl openurl booted caseexpo://case
casekit shot --target react-native --all

# Compose, on an emulator or device (JDK 17 and the Android SDK)
cd examples/compose
./gradlew :app:installDebug
adb shell am start -n com.example.app/.CaseActivity
casekit shot --target android --all
```

Change a prop in a doc while the app runs and shoot again: the shot, its diff against the baseline and the tree's changed lines come back with no rebuild. More in [examples/README.md](examples/README.md).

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

[SETUP.md](SETUP.md) walks through it step by step, with what to check when something fails. To build it you need [Bun](https://bun.sh) (the version in `.bun-version`) and pnpm.

```sh
pnpm install
pnpm binary --install      # once: puts casekit in ~/.local/bin, which must be on your PATH
cd examples/app
casekit ls                 # what there is
casekit shot TaskRow:due   # a PNG in .case/shots/, held against .case/baseline/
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

### What a page says

The viewer's API table comes from the component's types and doc comments: name, type, default, description, deprecated. The rest a doc adds:

```tsx
export default doc(Button, {
  description: "Starts an action on this page. **Markdown**.",
  status: "beta", // stable, beta, experimental, deprecated, or your own
  accessibility: "A real `<button>`: focus, Enter and Space.",
  links: { Figma: "https://figma.com/…" },
  meta: { Owner: "Design system" },
  // props, variants…
});
```

Or a `Button.doc.md` beside any doc, `.tsx`, `.swift` or `.kt`. Write it as you would any page; the viewer lays it out as you wrote it:

- Front matter, optional: `status`, `description`, `accessibility`, `links:` (indented `label: url`). Other keys show as facts under the title.
- Text before the first `##` sits under the title.
- Each `## Heading` is a section, with its own entry in the page's contents, in the order written.
- A heading named `Playground`, `Variants`, `API` or `Screenshots` puts that part of the page there, with your text above it. Parts you don't name keep their place: Playground and Variants first, API and Screenshots last.

A Source link to GitHub or GitLab is added from the git remote.

```md
---

status: stable
links:
Figma: https://figma.com/…
owner: Design system
---

Use a button for an action on this page; a link to go somewhere else.

## When to use

One main action per view.

## Variants

Each tone, as it renders.

## Accessibility

A real `<button>`: focus, Enter and Space.
```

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

Shots are taken from the simulator's screen, about half a second each. Add `react-native-view-shot` to the app (`npx expo install react-native-view-shot`, then rebuild) and the app takes its own, as SwiftUI and Compose apps do: no device screenshot, and no status bar or keyboard in the picture. Without it, nothing else changes.

The viewer shows React Native docs live, on web. Add `react-dom` and `react-native-web` to the app (`npx expo install react-dom react-native-web`); there is nothing to configure. The first preview starts the app's own Expo on a free port, and stopping case stops it. Previews use a page `withCase` adds (`/case.html`), not your route, so the app's root layout doesn't need to run on web. A doc whose imports can't run on web shows "Didn't render" and the rest still render. To make it render, give the native-only module a `.web.tsx` file. [ARCH.md](ARCH.md) shows how the pieces connect.

If components need a theme or context around them, add it in `case.config.tsx`. It wraps every doc, on the device and on web:

```tsx
export default defineConfig({
  reactNative: {
    provider: ({ children }: { children: ReactNode }) => <ThemeProvider>{children}</ThemeProvider>,
  },
});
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

| Command                            | What it does                                  |
| ---------------------------------- | --------------------------------------------- |
| `casekit init`                     | Write `case.config.tsx`                       |
| `casekit skill`                    | Teach your agent case                         |
| `casekit ls`                       | List docs and variants                        |
| `casekit shot <id>[:variant]`      | Screenshot one, several, or `--all`           |
| `casekit inspect <id>`             | Props, types, defaults, variants, files       |
| `casekit inspect [<id>] --md`      | The docs as Markdown, for an agent to browse  |
| `casekit open [<id>]`              | Show a doc in the open viewer, else a browser |
| `casekit start`                    | The server in this terminal, and the viewer   |
| `casekit set <id> …`               | Change props in an open viewer                |
| `casekit build`                    | A static copy of the viewer, web docs only    |
| `casekit status` / `logs` / `stop` | The server                                    |
| `casekit doctor [--install]`       | What's missing; `--install` gets the browser  |

`casekit help <command>` lists flags; `casekit --help --json` is the whole interface as data. Every command takes `--json`.

`casekit build` writes the web viewer with web docs. React Native docs preview live through the app's Expo, so a static build leaves them out for now; the viewer and CLI are the same either way.

Exit codes: 0 ok, 1 internal, 2 usage, 3 no client, 4 render error, 5 not fresh.

## Performance

Medians on an M-series Mac, from `pnpm bench` (web) and `pnpm bench:native` (React Native, iOS, Android). Both run in CI with loose limits, so a slowdown fails the build. More in [docs/bench.md](docs/bench.md).

The loop that matters is change a prop, see it.

| Change a prop, see it                   | Time   |
| --------------------------------------- | ------ |
| Web viewer, props panel to preview      | 4 ms   |
| Web viewer, doc saved to preview        | 100 ms |
| Web, doc saved to `casekit shot`        | 100 ms |
| React Native, `casekit set` then `shot` | 76 ms  |
| iOS, `casekit set` then `shot`          | 75 ms  |
| Android, `casekit set` then `shot`      | 74 ms  |

**Server and CLI**

| What                                        | Time           |
| ------------------------------------------- | -------------- |
| `casekit status`, starting the server       | 195 ms         |
| Any command on a running server             | 21-23 ms       |
| A shot already taken                        | 22-29 ms       |
| Type-check props, first call / warm         | 99 / 22 ms     |
| Read a Swift / Kotlin doc                   | 0.09 / 0.07 ms |
| Compile JSX typed in the viewer             | 0.02 ms        |
| Compare a 1170 × 600 shot with its baseline | 23 ms          |
| Cut a shot from a whole iPhone screen       | 31 ms          |
| Memory, idle / after 100 shots              | 141 / 410 MB   |

Most of a command's time is Bun starting the CLI (about 14 ms). Idle memory is mostly Bun's bundler. On Linux CI memory after the bench is 270-340 MB.

**Web**

| What                                   | Time          |
| -------------------------------------- | ------------- |
| First shot, browser launch             | 355 ms        |
| 100 shots, cold / cached               | 1.7 s / 48 ms |
| Viewer index of 100, every preview     | 190 ms        |
| Viewer component page / next component | 61 / 50 ms    |
| Viewer download, js / css              | 252 / 16 KB   |

**React Native, iOS, Android**

20 docs per platform, with a stand-in app on the real socket and protocol, so these are the server's and the wire's numbers.

| What                         | React Native | iOS    | Android |
| ---------------------------- | ------------ | ------ | ------- |
| `shot --all`, first          | 140 ms       | 263 ms | 262 ms  |
| `shot --all`, cached         | 25 ms        | 27 ms  | 27 ms   |
| `casekit set`                | 23 ms        | 22 ms  | 22 ms   |
| A new shot, in the server    | 6 ms         | 6 ms   | 5 ms    |
| Host work per render (props) | 0.5 µs       |        |         |

What the device adds, from a simulator and an emulator ([docs/spikes/native-capture.md](docs/spikes/native-capture.md), p50 / p90):

| Picture taken by             | iOS           | Android      |
| ---------------------------- | ------------- | ------------ |
| The app (`snapshot`)         | 67 / 109 ms   | 72 / 80 ms   |
| The device (`simctl`, `adb`) | 596 / 3957 ms | 565 / 750 ms |

On a device, add the app's ~70 ms to the edit loop above. `--capture device` is for what the app can't see, like a Compose `Dialog`.

```sh
pnpm bench             # web, server, CLI
pnpm bench:native      # React Native, iOS, Android, no device needed
```

## Repo

| Path                   | What it is                                                                        |
| ---------------------- | --------------------------------------------------------------------------------- |
| `packages/core`        | The doc API and the protocol, published later as `@motus-kit/case`                |
| `packages/server`      | Finds docs, builds them, drives the browser, caches shots                         |
| `packages/cli`         | The `casekit` command and the agent skill                                         |
| `packages/gen`         | Writes the Swift and Kotlin RPC types from the protocol (`pnpm gen`)              |
| `clients/web`          | What renders a component, and the viewer                                          |
| `clients/react-native` | `CaseHost` and the Metro plugin for React Native                                  |
| `clients/swift`        | The `CaseKit` Swift package and `CasePlugin` (`Package.swift` at the root)        |
| `clients/kotlin`       | `case-android` and `case-ksp` for Compose                                         |
| `examples`             | Projects using case, all built and shot by the tests ([more](examples/README.md)) |
| `docs`                 | [Plan](docs/plan.md), [progress](docs/progress.md), [benchmarks](docs/bench.md)   |

Why it exists: [VISION.md](VISION.md). How the server, viewer and clients connect: [ARCH.md](ARCH.md).

## Work on case

Setup and first runs: [SETUP.md](SETUP.md).

```sh
pnpm check         # lint, types and tests; prints failures only
pnpm check --e2e   # the same, and fails if the browser isn't installed
pnpm fix           # format
pnpm test -u       # update goldens
pnpm bench         # timings; bench:native for React Native, iOS, Android
pnpm binary        # dist/casekit
pnpm pack:npm      # what npm gets, in dist/npm; then bun scripts/fresh.ts installs it in a new project
```
