# Setup

From a fresh clone to a screenshot and the viewer. macOS or Linux (glibc), arm64 or x64.

## 1. Tools

- [Bun](https://bun.sh), the version in `.bun-version`.
- pnpm.
- Git.

Only for native targets:

- iOS (SwiftUI, React Native): Xcode and a booted simulator.
- Android (Compose): a JDK 17, the Android SDK and `adb` on your PATH, with one emulator or device.

## 2. Install

```sh
pnpm install               # also points git at .githooks
pnpm binary --install      # casekit as one file in ~/.local/bin, which must be on your PATH
casekit doctor --install   # the pinned browser, about 105 MB, into ~/.cache/case/browsers
```

Skip `pnpm binary --install` and use `pnpm exec casekit` inside a project instead, if you prefer. After a reinstall, run `casekit stop` in projects whose server is up, so the next command starts the new one.

`casekit doctor` says what's there: the browser, `adb`, and the packages the project needs.

## 3. First run

```sh
cd examples/web
casekit ls                  # docs and their variants
casekit shot Button         # renders it; the line ends with the PNG path
casekit inspect Button      # props, types, defaults, variants, files
casekit open                # the viewer in your browser
casekit start               # or: the server in this terminal, its log, and the viewer; Ctrl-C stops it
```

The server starts with the first command and stops when idle. `casekit status` shows it, and `casekit stop` stops it.

Shots go to `.case/shots/<id>/<target>/<variant>.png`. The first of each is copied to `.case/baseline/`, which you commit. A later shot that differs gets a `.diff.png` beside it; Accept in the viewer makes it the new baseline.

## 4. Everyday runs

```sh
casekit shot Button:danger              # one variant
casekit shot --all                      # everything; prints only what changed or failed
casekit shot Button --width 390         # at a narrow width
casekit set Button title="Delete all"   # try props in the open viewer and later shots
casekit set Button --reset              # undo that
casekit logs --level warn --since 5m    # what went wrong
```

Every command takes `--json`, and `casekit help <command>` lists its flags.

## 5. Your own project

In a package of this workspace, add `@motus-kit/case`, `@motus-kit/case-cli` and `@motus-kit/case-web` as `workspace:*` dev dependencies (see [examples/app/package.json](examples/app/package.json)), then:

```sh
pnpm install
casekit init                # case.config.tsx; --provider if components need a theme or context
casekit skill               # teaches your agent case
```

Put a `Button.doc.tsx` beside `Button.tsx`, as in [docs/writing-docs.md](docs/writing-docs.md), and `casekit shot Button`.

React Native, SwiftUI and Compose: see [docs/platforms/](docs/platforms/) and [examples/README.md](examples/README.md). A React Native app doesn't need `@motus-kit/case-web`: add `react-dom` and `react-native-web` to the app and the viewer previews its docs live, starting the app's Expo itself. How it connects: [ARCH.md](ARCH.md).

## 6. Working on case

```sh
pnpm check           # lint, types and tests; prints failures only
pnpm check --e2e     # the same, with browser tests; run this before a commit
pnpm fix             # format
pnpm test <file>     # one test file
pnpm test -u         # update goldens (each test's golden/ folder)
```

The pre-commit hook runs `pnpm check --changed`: don't skip it.

## When something fails

| You see                       | Do                                                                   |
| ----------------------------- | -------------------------------------------------------------------- |
| `command not found: casekit`  | Add `~/.local/bin` to your PATH, or use `pnpm exec casekit`          |
| `browser not installed`       | `casekit doctor --install`                                           |
| Exit 2 with a `hint:`         | A usage mistake; the hint says what to type                          |
| Exit 3, `no client`           | Nothing to shoot on that target: open the app or the simulator first |
| Exit 4 with `at file:line`    | The component threw there; fix it and shoot again                    |
| Exit 5, `not fresh`           | The client hasn't loaded your change yet; shoot again                |
| Old behaviour after an update | `casekit stop`, then run the command again                           |
| Anything else                 | `casekit logs --req <id>`, with the `r…` id from the end of the line |
