---
name: case
description: Render, screenshot and check UI components with the case CLI. Use when building, changing or reviewing a React component, when working in a *.doc.tsx file, or when you need to see what a component looks like.
metadata:
  managed-by: case
---

<!-- case:start (written by `casekit skill`; edits between these marks are replaced) -->
# case

case renders each component from a `*.doc.tsx` file and saves screenshots. Use it to look at your work.

The command is `casekit`. If it is not on your PATH, use `pnpm exec casekit`. The server starts by itself.

## Loop

1. `casekit ls --grep Button` finds the doc, `casekit inspect Button --md` says what it is for and what it takes. No doc: write one next to the component (below).
2. Edit the component.
3. `casekit shot Button` renders your latest edit. The line ends with the PNG path: open it and look.
4. On `error`, fix what the message and `at file:line` say, then shoot again.
5. Before finishing: `casekit shot --all`. It prints only what changed or failed, then a summary.

## Commands

| Command                                                                   | Use                                                        |
| ------------------------------------------------------------------------- | ---------------------------------------------------------- |
| `casekit ls [--props] [--grep text]`                                      | docs, variants, slots, props; grep reads prop names        |
| `casekit inspect --md`, `casekit inspect Button --md`                     | the docs as Markdown: status, guide, accessibility, API    |
| `casekit new Button`                                                      | a `Button.doc.tsx` beside `Button.tsx`, to fill from inspect |
| `casekit inspect Button`                                                  | props, types, defaults, variants, files, last shots        |
| `casekit shot Button`, `casekit shot Button:danger`, `casekit shot --all` | screenshots                                                |
| `casekit shot Button --width 390`                                         | at a narrow width                                          |
| `casekit shot 'Form*'`, `casekit shot -`                                 | a glob, or ids one per line on stdin                       |
| `casekit shot --all --target web,ios`                                     | only those targets                                         |
| `casekit shot Button --fields path`                                       | only the PNG path                                          |
| `casekit shot Button --watch --json`                                      | a JSON line each time a save changes the shot; stop it when done |
| `casekit tree Button`                                                     | what rendered as text: role, name, box; `small`, `unnamed` flag controls hard to tap or read aloud |
| `casekit accept Button`, `casekit accept`                                  | make the latest shots the baselines; no id: every changed one |
| `casekit check`                                                           | every doc against its baseline; run it before calling work done; exit 6 is a change to look at |
| `casekit diff Button`, `casekit diff`                                      | how a shot differs from its baseline, in numbers, from the last shot; no id: every changed one |
| `casekit set Button title="Delete all" disabled=true`                     | try props; `casekit set Button --reset` undoes it          |
| `casekit open Button`, `casekit open Button --no-launch`                  | show it in the open viewer, else a browser; or print the URL |
| `casekit logs --level warn --since 5m`                                    | what went wrong; `--req r42` for one request               |
| `casekit status`, `casekit doctor`                                        | server state; missing browser (`casekit doctor --install`) |
| `casekit start`, `casekit stop`                                           | run the server and open the viewer; stop it                |
| `casekit config`                                                          | the config in effect                                       |
| `casekit build --out dist`                                                | the viewer and every web doc as a static site              |
| `casekit init [--provider]`, `casekit skill`                              | first-time setup; write this skill for the repo's agents   |

`casekit help <command>` lists flags; `casekit --help --json` is the whole interface as data. Every command takes `--json`. Nothing prompts.

## Output

One line per item, verb first: `shot`, `same` (pixels unchanged), `cached` (nothing to redo), `skip`, `error`.
PNGs land in `.case/shots/<id>/<target>/<variant>.png`. The first of each is copied to `.case/baseline/` (committed). A later shot that differs by more than 0.1% of pixels prints a `diff` line: the share changed, the box around it, and `<variant>.crop.png`. Numbers first: `casekit diff <id>` prints a line each for share and pixel count, each changed region (`box`, picture pixels, 2x), size change, baseline age, and paths, and tree lines for words that changed; it reuses the last shot, so it is cheap. Open `crop.png` (was | now | changed, cut to the change) only if the numbers don't settle it; `side.png` is the same, whole. Never read the two PNGs. If the change is meant, `casekit accept <id>` makes it the new baseline (`--dry-run` lists what it would take); else fix the code.

Sharing the server with other agents? Add `--session <you>` to `set` and `shot`: your props stay yours, and shots go to `<target>@<you>/`, held against the one baseline but never accepted.
Baselines belong to the OS (web) or device and OS (native) that made them; shots from another skip and say why. `--new-env` makes this one theirs; `--add-env` gives it baselines of its own (`<target>~<device-os>/`), which its later shots use. More than one simulator? `--device <udid|name>` shoots one. `--appearance dark` (or `light`) shoots that way into `<target>-dark/`, against its own baselines; not on Compose yet. A slow screen that times out takes `--timeout 15000` (ms; default 5000). Shots shrink to 1568 px wide (`--max-edge`), so a tall screen stays sharp; a shot at another scale is compared at its baseline's. An app that crashes on a doc gets an error naming that doc; on an iOS simulator case launches it again once and the next shots go on.
Exit codes: 0 ok, 1 internal, 2 usage (read the `hint:`), 3 no client (every shot skipped), 4 render error, 5 not fresh (shoot again).

## Setup

Web: `npm i @motus-kit/case-web`, `npm i -D @motus-kit/case typescript`, `npx casekit init`.

React Native: `npm i @motus-kit/case-react-native`, `npm i -D @motus-kit/case`; in `metro.config.js` wrap with `withCase` from `@motus-kit/case-react-native/metro`. `--target react-native` needs the app running as the case host: `casekit start --platform ios`. `not fresh` there often means a syntax error, or a module that throws, in any file: fix it, shoot again.

SwiftUI: the case repo as a Swift package, `CaseKit` linked, `CasePlugin` as a build tool plugin. A `.doc.swift` is a `CaseDoc` struct: `Props: Codable`, `variants`, `body(_ p:)`. `--target ios` needs the app running in a simulator on its `CaseHost()` screen. New values in a `.doc.swift` need no rebuild. `rebuild the app` means it: build, install, launch, shoot again.

Compose: `debugImplementation` of `com.motus-kit:case-android`, `kspDebug` of `com.motus-kit:case-ksp`. A `.doc.kt` is an `@CaseDoc` object: `Props` data class, `variants`, `@Composable Render(p)`. Then the same as SwiftUI with `--target android`, on an emulator or device that `adb devices` lists.

SwiftUI and Compose shots are drawn by the app: no status bar, keyboard, or Compose dialogs and popups. Add `--capture device` to shoot the device's screen instead. On React Native too: with `canvas: { height: "screen" }` the doc fills the whole screen, so its sheets, alerts, menus and the status bar are in the shot (add a `steps` tap and `wait` to open one).

`set` values last until `--reset` and change later shots, so reset when done.

## Writing a doc

```tsx
// Button.doc.tsx, next to Button.tsx
import { action, doc } from "@motus-kit/case";
import { Button } from "./Button";

export default doc(Button, {
  props: { title: "Save", onPress: action("onPress") },
  variants: { disabled: { disabled: true }, danger: { title: "Delete", tone: "danger" } },
});
```

- Each variant overrides `props`. Cover the states that look different.
- `action("name")` fills a callback prop. `slots: { footer: () => <Button title="OK" /> }` fills a node prop. Name several (`footer: { "One": () => …, "Two": () => … }`) and the viewer offers them to start from; the first is the default. The viewer shows a node prop as the JSX the doc writes (an arrow's body; a block body shows as `…`) and edits it in a code editor. On web, typed JSX renders with what the doc imports, so import what the JSX may use. React Native can pick a fill but not run typed JSX.
- In the viewer, ⌘K (Ctrl+K) or the header's Search jumps to a component, a variant (`Button:danger`), a page or a heading, or sets the theme.
- `canvas: { width: 420 }` sets the width of the render. Add `align: "start"` for a page: the viewer shows it top left, not centred.
- A whole screen (`flex: 1`, a ScrollView): `canvas: { height: "content" }` shoots it full length, grown until its scroll view shows everything (up to 20000 pt; tall ones are taken in tiles). `height: "screen"` is the device's height; a number sets it. React Native and web.
- `steps: [{ tap: "Advanced" }, { wait: 300 }, { swipe: "up" }]` reaches a state props can't set before the shot (an object keys them by variant). A tap finds a test id, label or text; a `wait` covers what loads late, like a map. See docs/writing-docs.md.
- The viewer's API table and description come from doc comments on the component and its props. `description: "…"` (Markdown) in the doc overrides the component's. `status`, `accessibility` (Markdown), `links` and `meta` (label to text) add to the page; a Source link to GitHub or GitLab comes from the git remote.
- `Button.doc.md` beside any doc (`.tsx`, `.swift`, `.kt`) is free Markdown. Optional front matter: `status: beta`, `description`, `accessibility`, `links:` with indented `label: url` lines; other keys show as facts. Text before the first `##` sits under the title; each `## Heading` is a page section in written order. `## Playground`, `## Variants`, `## API` or `## Screenshots` places that part there with the text above it; unnamed parts keep their place.
- `folder: "Forms"` lists a component in that sidebar folder (`A/B` nests); unset, under Components. Markdown pages come from `docs: "docs/**/*.md"` in `case.config.tsx` (none by default), with optional front matter `title`, `folder`, `order`. Component globs are `components:`.
- Use fixed data: no clocks, random values or network.

## Config

`case.config.tsx` (`defineConfig` from `@motus-kit/case`); every key optional:

| Key | Does | Default |
| --- | --- | --- |
| `components` | globs for docs | every `.doc.tsx`, `.doc.swift`, `.doc.kt` |
| `docs` | globs for Markdown pages | none |
| `home` | the page the site opens on: `"docs/intro.md"` or a component, `"Home"` | Components |
| `description` | the site in a sentence: its meta description, for search and link previews | none |
| `github` | a GitHub button in the header, to this URL | none |
| `tiles` | Components page: `"grid"` or `"rows"` | `"grid"` |
| `ignore` | folder names never searched (`.gitignore` too) | `node_modules`, `.git`… |
| `out` | shots and baselines | `.case` |
| `web.provider` | wraps every web doc: inline, or a path | none |
| `web.css` | stylesheets every preview and shot loads | none |
| `reactNative.provider` | wraps every React Native doc | none |

A root config finds each `case.config.ts(x)` below it; the root's provider wraps theirs, and every project's `web.css` loads for all. Server settings are `casekit start` flags (`--port`, `--out`, `--idle-server 30m`, `--browser`): `casekit help start`.
<!-- case:end -->
