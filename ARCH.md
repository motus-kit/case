# How case fits together

One server per project. Everything else is a client of it.

```
  casekit (CLI, agents) ──── JSON-RPC over .case/run/rpc.sock ────┐
                                                                   ▼
 ┌──────────────────────── case server: bun, http://127.0.0.1:<port> ────────────────────────┐
 │ finds *.doc.tsx · builds web docs · keeps shots, baselines and diffs · serves the viewer   │
 │ /app: starts the React Native app's own Expo on first use, on a free port, and points there│
 └────────────────────────────────────────────────────────────────────────────────────────────┘
        │ WebSocket                 │ drives                         │ WebSocket, the case protocol
        ▼                           ▼                                ▼
   viewer (your browser)       headless Chromium                native clients
   ├ web doc:  iframe frame.html     web shots                   React Native: CaseHost in the app
   │           (case's bundle)                                   SwiftUI: CaseKit
   └ React Native doc: iframe                                    Compose: case-android
     /case.html on the app's Expo                                each renders a doc, sends the shot
     for web (CaseHost on web)
```

## Who renders what

| Doc is for   | Live in the viewer                     | Shots                                                                          |
| ------------ | -------------------------------------- | ------------------------------------------------------------------------------ |
| web (React)  | `frame.html`, built by case            | headless Chromium                                                              |
| React Native | `/case.html` on the app's Expo for web | headless Chromium with `react-native-web`, or the app in a simulator or device |
| SwiftUI      | not on the web: a "not rendered" note  | the app in a simulator                                                         |
| Compose      | not on the web: a "not rendered" note  | the app on an emulator or device                                               |

A doc's platform comes from its package: `react-native` in its dependencies makes it a React Native doc; with `react-native-web` it also supports the web screenshot target.

## Viewer frames

Every preview is an iframe that speaks one small protocol over `postMessage` (`packages/core/src/frame.ts`):

```
 viewer                                 frame (frame.html, or CaseHost on web)
   │  ◀──────────── ready ──────────────  │
   │  ── render {id, variant, props, width, mode} ─▶
   │  ◀──────────── size {rect} ─────────  │  whenever its layout changes
   │  ◀──── done {rect, settle, error?} ──  │
   │  ◀──────── action {name, args} ─────  │  a prop callback ran
   │  ── reload ─────────────────────────▶  │  the docs changed
```

- A frame starts loading a screen before it scrolls into view, and never unloads.
- Leaving a page keeps its frames. The next page renders into them instead of loading new ones. This only works in browsers that can move an iframe without reloading it (`moveBefore`).
- A doc that throws shows "Didn't render" in its box. The stack opens on click.

## The React Native app on web

- Only for projects with a React Native app. Web-only projects start no Expo and load no React Native code.
- The app is the folder whose `metro.config.*` uses `withCase`, at the root or up to 3 folders down.
- The first React Native preview starts `expo start` there; until it answers, previews say "Starting the app". Stopping case stops it.
- Previews load `/case.html`, which `withCase` adds to the app's Metro. The page is CaseHost alone, without the app's routes or root layout. Each doc loads on its own, so a doc whose imports can't run on web shows "Didn't render" and the others still render. The viewer and screenshot frame each keep one hidden page (`?host`, named `case-host`) that loads the app. The preview frame finds it through `parent["case-host"]` and has it draw the doc into its own `#root`, so screenshots and previews use the same web host.
- Expo uses the app's own Metro config, Babel and `.web.tsx` files. Nothing is mapped or stubbed by case. To make a component render on web, give its native-only import a `.web.tsx` file.
- `reactNative.provider` in case.config.tsx wraps every doc, on the device and on web. It takes a path to a module whose default export is the provider, or the component itself.
- The app's own case route also supplies browser screenshots when `react-native-web` is installed; the native target still shoots on a device.
- The app needs `react-dom` and `react-native-web` to run on web, as any Expo app does.

## Packages

| Path                   | Role                                                                 |
| ---------------------- | -------------------------------------------------------------------- |
| `packages/core`        | The doc API, the RPC contract and the frame protocol                 |
| `packages/server`      | The server above                                                     |
| `packages/cli`         | `casekit`                                                            |
| `clients/web`          | `frame.html` and the viewer                                          |
| `clients/react-native` | `CaseHost` (shots on device, frames on web) and `withCase` for Metro |
| `clients/swift`        | CaseKit                                                              |
| `clients/kotlin`       | case-android                                                         |
