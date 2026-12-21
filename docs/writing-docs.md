# Writing docs

A doc sits beside its component and says how to render it: default props, and named variants.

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

Then `casekit shot Button:disabled`.

## What a page says

The viewer's API table comes from the component's types and doc comments: name, type, default, description, deprecated. The rest a doc adds:

```tsx
export default doc(Button, {
  description: "Starts an action on this page. **Markdown**.",
  status: "beta", // stable, beta, experimental, deprecated, or your own
  accessibility: "A real `<button>`: focus, Enter and Space.",
  links: { Figma: "https://figma.com/…" },
  meta: { Owner: "Design system" },
  // props, variants…
});
```

Or a `Button.doc.md` beside any doc, `.tsx`, `.swift` or `.kt`. Write it as you would any page; the viewer lays it out as you wrote it:

- Front matter, optional: `status`, `description`, `accessibility`, `links:` (indented `label: url`). Other keys show as facts under the title.
- Text before the first `##` sits under the title.
- Each `## Heading` is a section, with its own entry in the page's contents, in the order written.
- A heading named `Playground`, `Variants`, `API` or `Screenshots` puts that part of the page there, with your text above it. Parts you don't name keep their place: Playground and Variants first, API and Screenshots last.

A Source link to GitHub or GitLab is added from the git remote.

```text
---
status: stable
links:
  Figma: https://figma.com/…
owner: Design system
---

Use a button for an action on this page; a link to go somewhere else.

## When to use

One main action per view.

## Variants

Each tone, as it renders.

## Accessibility

A real `<button>`: focus, Enter and Space.
```

## Steps

A shot of a state a user reaches, not one you can set by props: `steps` run after the doc settles and before the shot.

```tsx
export default doc(Settings, {
  variants: { open: {} },
  steps: { open: [{ tap: "Advanced" }, { wait: 300 }, { swipe: "up" }] },
});
```

- `{ tap: name }` presses what has that test id (`testID`, `data-testid`), label (`accessibilityLabel`, `aria-label`) or text. On the device it calls the nearest `onPress` above it; on web it clicks.
- `{ wait: ms }` waits, for what settles late on its own: a map's tiles, say.
- `{ swipe: "up" | "down" | "left" | "right", on?: name }` scrolls the scroll view at `on`, or the first one, most of its length, as a finger swiping that way would.

An array runs for every variant; an object keys them by variant (`default` for the doc's own props). A step that finds nothing fails the shot with what it looked for. Each shot mounts fresh, so steps never leak into the next.

## Pages and folders

Markdown pages sit in the viewer's sidebar beside components. Name them in `case.config.tsx`; there are none by default:

```ts
export default defineConfig({
  components: "src/**/*.doc.tsx", // the default is every .doc.tsx, .doc.swift and .doc.kt
  docs: "docs/**/*.md",
});
```

A page's front matter is optional:

```text
---
title: Validation   # else its first # heading, else its file name
folder: Forms/Rules # else the top of the sidebar
order: 2            # lower comes first; else by title
---
```

`folder` on a doc puts a component in a folder too: `doc(Field, { folder: "Forms" })`. Without one it's under Components. Hidden folders, `node_modules` and a component's own `.doc.md` are never pages.
