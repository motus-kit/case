# React Native

`examples/expo` is a working setup. In short:

1. `npm i @motus-kit/case-react-native` and `npm i -D @motus-kit/case`. In `metro.config.js`, wrap the config: `module.exports = withCase(getDefaultConfig(__dirname))`, with `withCase` from `@motus-kit/case-react-native/metro`.
2. Build the dev app once (`npx expo run:ios`), then:

   ```sh
   casekit start --platform ios   # starts Metro, launches the app as the case host
   casekit shot --target react-native --all
   ```

`--platform ios` uses the booted simulator, or boots one. The app starts from its own Metro with `-case 1`, so it mounts only the host: no route, no "Open in" dialog. Launch it as usual and it is your app again. Android isn't supported yet.

Shots are taken from the simulator's screen, about half a second each. Add `react-native-view-shot` to the app (`npx expo install react-native-view-shot`, then rebuild) and the app takes its own, as SwiftUI and Compose apps do: no device screenshot, and no status bar or keyboard in the picture. Without it, nothing else changes.

The viewer shows React Native docs live, on web. Add `react-dom` and `react-native-web` to the app (`npx expo install react-dom react-native-web`); there is nothing to configure. The first preview starts the app's own Expo on a free port, and stopping case stops it. Previews use a page `withCase` adds (`/case.html`), not your route, so the app's root layout doesn't need to run on web. A doc whose imports can't run on web shows "Didn't render" and the rest still render. That holds through a package entry or `index.ts` that also re-exports something native-only: only docs that use the native-only export fail. To make it render, give the native-only module a `.web.tsx` file. [ARCH.md](../../ARCH.md) shows how the pieces connect.

If components need a theme or context around them, add it in `case.config.tsx`. It wraps every doc, on the device and on web:

```tsx
export default defineConfig({
  reactNative: {
    provider: ({ children }: { children: ReactNode }) => <ThemeProvider>{children}</ThemeProvider>,
  },
});
```

The provider's root view sizes every doc. `GestureHandlerRootView` and `SafeAreaProvider` default to `flex: 1`, which makes each shot the screen's height, or nothing at all with `--width`. Give them `style={{ flex: 0 }}`. A component that fills its parent's width needs `canvas: { width }` in its doc. The same goes for a component whose own root has `flex: 1`: on the device it has no height of its own, so its shot is empty (on web it still shows). Let the parent give the flex, as `examples/complex-react-native`'s `RunCard` does for `StatTile`. A whole screen is the exception: `canvas: { height: "content" }` gives it the screen's height, then grows it until its ScrollView shows all it holds, so the shot is the full length with no wrapper of your own. `height: "screen"` stops at the screen's height. Shots taller than 4096 px are taken in tiles and stitched, since the device can't draw one picture past 8192 px.

Shots come from react-native-view-shot, which draws the doc's own views. A native sheet, an alert, a menu or a `Modal` sits in a window of its own, so it isn't in them. `casekit shot --capture device` takes the simulator's or emulator's screen instead; a doc with `canvas: { height: "screen" }` then fills the whole screen, above case's bar, and the shot is that screen as a user sees it. Open what you want in it with `steps`, then a `wait` for its animation. A tab bar or a navigation title shows when the doc renders its navigator.

In a repo with several apps, a `case.config.ts` at the root shows them all: see [A repo with several projects](../cli.md#a-repo-with-several-projects).

A shot waits for Fast Refresh, so Metro must be running; if every shot says `not fresh`, look for a syntax error first. One that says "Metro's cache" needs `npx expo start --clear`. Each simulator running the host gets its own shot.

## Try it

```sh
cd examples/expo
pnpm install --ignore-workspace && npx expo run:ios --no-bundler   # builds and installs, once
casekit start --platform ios
casekit shot --target react-native --all
```
