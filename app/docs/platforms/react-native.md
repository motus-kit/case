---
folder: Platforms
order: 2
---

# React Native

> All of this is in the [case skill](#/d/docs/guides/agents.md) too. `npx casekit skill` teaches it to your coding agent.

1. `npm i @motus-kit/case-react-native` and `npm i -D @motus-kit/case`.
2. In `metro.config.js`: `module.exports = withCase(getDefaultConfig(__dirname))`, with `withCase` from `@motus-kit/case-react-native/metro`.
3. Build the dev app once, then:

```sh
casekit start --platform ios   # starts Metro, launches the app as the case host
casekit shot --target react-native --all
```

The viewer shows React Native docs live on web too, through `react-native-web`: add `react-dom` and `react-native-web` to the app, nothing to configure.

Shots come from the simulator. Add `react-native-view-shot` and the app takes its own: no status bar or keyboard in the picture. Android isn't supported yet.
