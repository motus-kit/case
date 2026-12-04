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

Write a small doc beside a component. case renders it in a real browser, simulator or emulator, and gives you back a PNG, a diff against the last accepted shot, and a live page.

- **Shoot**: `casekit shot Button:danger` writes a PNG. A shot that hasn't changed isn't taken again.
- **Compare**: the first shot of each variant becomes its baseline in `.case/baseline/`. A later shot that differs gets a diff image; Accept in the viewer takes it.
- **Inspect**: `casekit inspect Button` prints props, types, defaults and variants, read from your TypeScript.
- **View**: `casekit open` shows every component, a playground to edit props, and light and dark mode.
- **Built for agents**: short output, `--json` everywhere, fixed exit codes, and a skill that teaches an agent the CLI.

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
