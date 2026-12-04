# React Native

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

The viewer shows React Native docs live, on web. Add `react-dom` and `react-native-web` to the app (`npx expo install react-dom react-native-web`); there is nothing to configure. The first preview starts the app's own Expo on a free port, and stopping case stops it. Previews use a page `withCase` adds (`/case.html`), not your route, so the app's root layout doesn't need to run on web. A doc whose imports can't run on web shows "Didn't render" and the rest still render. To make it render, give the native-only module a `.web.tsx` file. [ARCH.md](../../ARCH.md) shows how the pieces connect.

If components need a theme or context around them, add it in `case.config.tsx`. It wraps every doc, on the device and on web:

```tsx
export default defineConfig({
  reactNative: {
    provider: ({ children }: { children: ReactNode }) => <ThemeProvider>{children}</ThemeProvider>,
  },
});
```

The provider's root view sizes every doc. `GestureHandlerRootView` and `SafeAreaProvider` default to `flex: 1`, which makes each shot the screen's height, or nothing at all with `--width`. Give them `style={{ flex: 0 }}`. A component that fills its parent's width needs `canvas: { width }` in its doc.

In a repo with several apps, a `case.config.ts` at the root shows them all: see [A repo with several projects](../cli.md#a-repo-with-several-projects).

A cold start mounts only the host. With a home screen under it, a component that throws takes the whole app down. A shot waits for Fast Refresh, so Metro must be running; if every shot says `not fresh`, look for a syntax error first, then restart Metro. Each booted simulator with the route open gets its own shot.

## Try it

```sh
cd examples/expo
pnpm install --ignore-workspace && pnpm ios   # builds, installs and starts Metro
xcrun simctl openurl booted caseexpo://case
casekit shot --target react-native --all
```
