# Examples

Small projects that use case the way any project would: their own package, their own config, docs beside the components. Tests build, type and shoot all of them. The web ones are the release gate: each variant must match its committed baseline in `.case/baseline/` ([RELEASE.md](../RELEASE.md#the-example-gate)). A change that breaks one shows up in `pnpm check --e2e`.

| Folder                 | What it covers                                                                                                                                                                                                                         |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `app`                  | A runnable app. Docs for its parts and for the whole page, CSS that follows the system, a slot                                                                                                                                         |
| `web`                  | A component set. Provider, context, theme, variants, actions, a portal, slots with fills to pick, doc comments for the API table, a doc that throws on purpose                                                                         |
| `react-router`         | A runnable shop on React Router (what Remix became). Loaders, an action, links and forms. Routes stay thin; docs cover what they render, inside one memory router from the provider                                                    |
| `monorepo`             | Two apps and a shared UI package under one root config. Each app's theme reaches the shared components; a dashboard with Suspense, `use` and an SVG chart                                                                              |
| `plain`                | No config at all                                                                                                                                                                                                                       |
| `expo`                 | Expo Router in a dev build, for `--target react-native`, with a slot to fill. Has its own lockfile: install it on its own                                                                                                              |
| `complex-react-native` | Laid out like a real app repo: an Expo app and a design-system package. The app's provider comes from the package entry, which also exports a SwiftUI control: on web that doc shows "Didn't render" and the rest render. Own lockfile |
| `swiftui`              | An Xcode project on the CaseKit package, for `--target ios`. Enums, optionals, lists, documented props                                                                                                                                 |
| `compose`              | A Gradle project on the case-android library, for `--target android`. The same docs as `swiftui`                                                                                                                                       |

```sh
cd examples/app
pnpm dev                   # the app itself
casekit ls                 # what can be shot
casekit shot TaskRow:due   # a PNG
casekit open               # the viewer
```

`monorepo` has a `case.config.ts` at its root and one in each app. Run `casekit start` at the root to see every project; run it in `apps/admin` to see that app alone. Shots land in the out folder of the project that owns the doc, so baselines match either way:

```sh
cd examples/monorepo
casekit ls                        # Button, Stat, Sparkline from packages/ui; Hero; Dashboard
casekit shot Dashboard:slowWeek   # apps/admin/.case/shots/Dashboard/web/slowWeek.png
```

`swiftui` and `compose` aren't pnpm packages, so run `casekit` itself there: `pnpm exec casekit` runs from the repo root and serves every doc in the repo.

For `swiftui`, build and run the `Example` scheme in a simulator first. Xcode asks once to trust the CasePlugin. From a terminal:

```sh
cd examples/swiftui
xcodebuild -scheme Example -destination 'platform=iOS Simulator,name=iPhone 17' \
  -derivedDataPath .build -skipPackagePluginValidation build
xcrun simctl install booted .build/Build/Products/Debug-iphonesimulator/Example.app
xcrun simctl launch booted dev.motuskit.caseswiftui
casekit shot --all
```

For `compose`, with a JDK 17, the Android SDK and one device:

```sh
cd examples/compose
./gradlew :app:installDebug
adb shell am start -n com.example.app/.CaseActivity
casekit shot --all
```

A new example is a new folder with a `package.json` like the others. Run `pnpm install` from the root, then `casekit shot --all` in it, and commit its `.case/baseline/`; the tests pick it up.
