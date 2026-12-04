<p align="center"><img src="docs/images/header.jpg" alt="case: every component, in any state, one command away. The viewer's Button page, with shoot, compare, inspect, view and agent features below" width="100%"></p>

<p align="center">
  One small server and a CLI. Any component, in any state, as a PNG or a live page.
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@motus-kit/case"><img alt="npm" src="https://img.shields.io/npm/v/@motus-kit/case?color=000&logo=npm"></a>
  <img alt="Bun 1.3" src="https://img.shields.io/badge/Bun-1.3-000?logo=bun">
  <img alt="React 19" src="https://img.shields.io/badge/React-19-000?logo=react">
  <img alt="TypeScript strict" src="https://img.shields.io/badge/TypeScript-strict-000?logo=typescript">
  <img alt="No runtime dependencies" src="https://img.shields.io/badge/runtime%20deps-0-000">
</p>

---

Write a small doc beside a component. case renders it in a real browser, simulator or emulator, and gives you back a PNG, a diff against the last accepted shot, and a live page.

| Feature    | What it does                                                                    | Try                          |
| ---------- | ------------------------------------------------------------------------------- | ---------------------------- |
| Shoot      | A PNG of any component in any state. One that hasn't changed isn't taken again  | `casekit shot Button:danger` |
| Compare    | The first shot is the baseline; a later one that differs gets a diff image      | `casekit check`              |
| Inspect    | Props, types, defaults and variants, read from your TypeScript                  | `casekit inspect Button`     |
| View       | Every component, a playground to edit props, light and dark mode                | `casekit open`               |
| For agents | Short output, `--json` everywhere, fixed exit codes, and a skill for your agent | `casekit skill`              |

| Platform     | Runs on                    | Setup                                                            |
| ------------ | -------------------------- | ---------------------------------------------------------------- |
| React (web)  | Headless Chromium          | Below                                                            |
| React Native | iOS simulator, and on web  | [docs/platforms/react-native.md](docs/platforms/react-native.md) |
| SwiftUI      | iOS simulator              | [docs/platforms/swiftui.md](docs/platforms/swiftui.md)           |
| Compose      | Android emulator or device | [docs/platforms/compose.md](docs/platforms/compose.md)           |

On the web, case works with React for now. Vue and other frameworks are planned for a later release.

## Start

Not on npm yet; until it is, run it from a clone ([SETUP.md](SETUP.md)).

In a React project, with Node (no Bun needed). macOS and Linux (glibc), arm64 and x64.

```sh
npm i @motus-kit/case-web
npm i -D @motus-kit/case typescript
npx casekit init           # --provider if components need a theme or context around them
```

Put a doc beside a component:

```tsx
// src/Button.doc.tsx
import { action, doc } from "@motus-kit/case";
import { Button } from "./Button";

export default doc(Button, {
  props: { title: "Save", onPress: action("onPress") },
  variants: { disabled: { disabled: true } },
});
```

```sh
npx casekit shot Button:disabled   # the first shot downloads the browser, about 105 MB
npx casekit open                   # the viewer
npx casekit skill                  # teach your coding agent the CLI
```

The server starts when a command needs it and stops when idle.

## Docs

- [Writing docs](docs/writing-docs.md): variants, descriptions, status, links, and `.doc.md` pages
- [CLI](docs/cli.md): every command, exit codes, agent skills
- [Performance](docs/performance.md): what each step costs
- [Architecture](ARCH.md): how the server, viewer and clients connect
- [Why case exists](VISION.md)
- [Examples](examples/README.md): working projects for each platform, a React Router shop, and a monorepo with shared UI

## Contributing

[CONTRIBUTING.md](CONTRIBUTING.md) covers setup, the repo layout and checks. Releases: [RELEASE.md](RELEASE.md). Security: [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE)
