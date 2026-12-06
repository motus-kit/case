---
order: 1
---

# Get started

> All of this is in the [case skill](#/d/docs/guides/agents.md) too. `npx casekit skill` teaches it to your coding agent.

In a React project, with Node. No Bun needed. macOS and Linux, arm64 and x64.

```sh
npm i @motus-kit/case-web
npm i -D @motus-kit/case typescript
npx casekit init
```

`init` writes `case.config.tsx`. Add `--provider` if your components need a theme or context around them.

## Write a doc

Put it beside the component. It names the props to render with, and any variants worth seeing:

```tsx
// src/Button.doc.tsx
import { action, doc } from "@motus-kit/case";
import { Button } from "./Button";

export default doc(Button, {
  props: { title: "Save", onPress: action("onPress") },
  variants: { disabled: { disabled: true } },
});
```

## See it

```sh
npx casekit shot Button:disabled   # a PNG (the first one downloads a browser)
npx casekit open                   # this viewer, live, for your components
npx casekit skill                  # teach your coding agent the CLI
```

The server starts when a command needs it and stops when idle. Nothing to keep running.

In the viewer, press ⌘K (Ctrl+K off a Mac), or tap Search in the header, to jump to any component, variant, page or heading, or to change the theme.

## Ship a site like this one

```sh
npx casekit build --out dist
```

A static copy of the viewer, with every web doc and Markdown page. This site is one: its source is the `app/` folder of the [case repo](https://github.com/motus-kit/case/tree/main/app).
