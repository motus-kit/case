# Examples

Small projects that use case the way any project would: their own package, their own config, docs beside the components. Tests build, type and shoot all of them, so a change that breaks one shows up in `pnpm check --e2e`.

| Folder    | What it covers                                                                                                                                                 |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `app`     | A runnable app. Docs for its parts and for the whole page, CSS that follows the system, a slot                                                                 |
| `web`     | A component set. Provider, context, theme, variants, actions, a portal, slots with fills to pick, doc comments for the API table, a doc that throws on purpose |
| `plain`   | No config at all                                                                                                                                               |
| `expo`    | Expo Router in a dev build, for `--target react-native`, with a slot to fill. Has its own lockfile: install it on its own                                      |
| `swiftui` | An Xcode project on the CaseKit package, for `--target ios`. Enums, optionals, lists, documented props                                                         |
| `compose` | A Gradle project on the case-android library, for `--target android`. The same docs as `swiftui`                                                               |

```sh
cd examples/app
pnpm dev                     # the app itself
casekit ls                 # what can be shot
casekit shot TaskRow:due   # a PNG
casekit open               # the viewer
```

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

A new example is a new folder with a `package.json` like the others. Run `pnpm install` from the root; the tests pick it up.
