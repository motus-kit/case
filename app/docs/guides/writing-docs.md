---
folder: Guides
order: 1
---

# Writing docs

> All of this is in the [case skill](#/d/docs/guides/agents.md) too. `npx casekit skill` teaches it to your coding agent.

A doc is a small file beside a component: the props to render it with, and the states worth a picture. `casekit new Card` writes a first one.

```tsx
// Card.doc.tsx, beside Card.tsx
import { action, doc } from "@motus-kit/case";
import { Actions } from "./Actions";
import { Card } from "./Card";

export default doc(Card, {
  // What every variant starts from. Callbacks get action(): calls show in the viewer.
  props: { title: "Invite team", onClose: action("onClose") },

  // Each variant changes some props and is its own shot. Cover the states that look different.
  variants: {
    long: { body: "Anyone you invite can see every project. ".repeat(4) },
    empty: { body: "" },
  },

  // Nodes for a prop that takes one. Name several and the viewer offers them to pick from.
  slots: {
    footer: {
      "Two buttons": () => <Actions />,
      None: () => null,
    },
  },

  // The width a page would give it. align: "start" for a page section: top left, not centred.
  canvas: { width: 320 },

  // Shown on its page. Unset, description is the component's own doc comment.
  status: "beta",
  links: { Figma: "https://figma.com/file/…" },

  // Where the sidebar lists it. "Surfaces/Cards" nests.
  folder: "Surfaces",
});
```

Types, defaults and each prop's description come from your TypeScript and its doc comments. Nothing to repeat.

```tsx
/** A titled box for one task. Use one per task; don't nest them. */
export function Card(props: {
  /** Says what the task is, in a few words. */
  title: string;
  body?: string;
}) {}
```

Keep data fixed: no clocks, random values or network. Then a shot only changes when the component does.

## Longer notes

A `Card.doc.md` beside the doc is free Markdown for its page. Front matter adds facts; each `##` is a section, in the order written.

```md
---
status: beta
accessibility: Focus moves to the title when it opens.
links:
  Figma: https://figma.com/file/…
---

Use a card for one task the user can finish here.

## When not to

For a message that needs an answer now, use a Dialog.

## Variants
```

`## Playground`, `## Variants`, `## API` or `## Screenshots` places that part of the page there.

## Pages

Markdown files named by `docs` in `case.config.tsx` are pages in the sidebar, like this one.

```tsx
export default defineConfig({ docs: "docs/**/*.md" });
```

```md
---
title: Get started   # unset: the first # heading
folder: Guides       # pages and components share folders
order: 1             # lower first
---
```

[Config](#/d/docs/guides/config.md) has the rest, including the page the site opens on.
