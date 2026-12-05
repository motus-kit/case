---
folder: Guides
order: 1
---

# Writing docs

> All of this is in the [case skill](#/d/docs/guides/agents.md) too. `npx casekit skill` teaches it to your coding agent.

A doc is a small file beside a component: the props to render it with, and its variants.

```tsx
import { action, doc } from "@motus-kit/case";
import { Card } from "./Card";

export default doc(Card, {
  props: { title: "Invite team", onClose: action("onClose") },
  variants: { long: { body: "Anyone you invite can see every project. ".repeat(4) } },
  slots: { footer: { "Two buttons": () => <Actions /> } },
  canvas: { width: 320 },
  status: "beta",
  folder: "Surfaces",
});
```

| Field         | What it does                                                     |
| ------------- | ---------------------------------------------------------------- |
| `props`       | What every variant starts from                                   |
| `variants`    | Named changes to the props, each one a shot                      |
| `slots`       | Nodes to put in a prop, by name, to pick between in the viewer   |
| `canvas`      | The width a page would give it, and where it sits                |
| `description` | Markdown at the top of its page; unset, the component's comment  |
| `status`      | `stable`, `beta`, `experimental`, `deprecated` or your own word  |
| `links`       | Labelled links; a link to its source is added for you            |
| `folder`      | Where the sidebar lists it: `"Forms"`, or `"Forms/Inputs"`       |

Types, defaults and prop descriptions come from your TypeScript. Nothing to repeat.

## Longer notes

A `Button.doc.md` beside `Button.doc.tsx` adds Markdown to its page: when to use it, accessibility, anything else.

## Pages

Markdown files named by `docs` in `case.config.tsx` are pages in the sidebar, like this one. None are read unless you name them.

```ts
export default defineConfig({ docs: "docs/**/*.md" });
```

Front matter sets `title`, `folder` and `order`. Pages and components share folders. [Config](#/d/docs/guides/config.md) has the rest, including the page the site opens on.
