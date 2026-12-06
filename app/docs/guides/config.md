---
folder: Guides
order: 2
---

# Config

> All of this is in the [case skill](#/d/docs/guides/agents.md) too. `npx casekit skill` teaches it to your coding agent.

`case.config.tsx` sits at the root of a project. `casekit init` writes one. Every key is optional; an empty config works.

## Every key

```tsx
import { defineConfig } from "@motus-kit/case";

export default defineConfig({
  // Globs for component docs, from this file's folder.
  // Default: every .doc.tsx, .doc.swift and .doc.kt.
  components: "src/**/*.doc.tsx",

  // Globs for Markdown pages in the sidebar. Default: none.
  docs: "docs/**/*.md",

  // The page the site opens on: a Markdown page or a component. Default: Components.
  home: "docs/intro.md",

  // How Components lays out its tiles: "grid" or "rows". Default: "grid".
  tiles: "rows",

  // The site in a sentence: its meta description, for search and link previews. Default: none.
  description: "Our design system: every component, live.",

  // The project's GitHub page: a GitHub button in the header. Default: none.
  github: "https://github.com/acme/ui",

  // Folder names never searched; .gitignore is read too.
  // Default: node_modules, .git and the like.
  ignore: ["fixtures"],

  // Where shots and baselines go. Default: ".case".
  out: ".case",

  web: {
    // Wraps every web doc: a component, or a file that exports one.
    provider: "./case.provider.tsx",
    // Stylesheets every web preview and shot loads.
    css: ["src/reset.css", "src/global.css"],
  },

  reactNative: {
    // Wraps every React Native doc, on the device and in the viewer.
    provider: "./case.provider.tsx",
  },
});
```

`casekit config` prints the config in effect, defaults filled in.

## Components

Each doc is a tile on the Components page.

```tsx
tiles: "grid"   // packed: each tile as wide as its component, small ones share a row
tiles: "rows"   // one a row, page wide: for wide things, like page sections
```

## Home

Unset, the site opens on Components. `home` opens it on something else, and Components moves to its own link in the sidebar.

```tsx
home: "docs/intro.md"   // a Markdown page, from this file's folder; docs must match it
home: "Home"            // a component, by its doc's name, full width
```

A component home is left out of Components and the sidebar: it is the page. This site's is `Home`, the tour one after another.

## Pages

`docs` names Markdown files. Each is a page in the sidebar. Front matter places it:

```md
---
title: Get started   # the name in the sidebar and at the top; unset, the first # heading
folder: Guides       # the sidebar folder; "Guides/Setup" nests; unset, the top
order: 1             # lower first in its folder; unset, A to Z after ordered pages
---
```

Pages and components share folders. Pages support headings, lists, links, code, quotes and tables; a quote at the top shows as a banner.

## Web

```tsx
export default defineConfig({
  web: {
    provider: ({ children }) => <Theme>{children}</Theme>,
    css: ["src/reset.css", "src/global.css"],
  },
});
```

- `provider` wraps every doc in a theme, router or store. Write it inline, or give a path: `"./case.provider.tsx"`. Packages it imports are stubbed while the config loads, so the config stays fast.
- `css` loads global stylesheets in every preview and shot, with no provider needed. Paths are from the config's folder.

## React Native

```tsx
export default defineConfig({
  reactNative: { provider: "./case.provider.tsx" },
});
```

The app's own Metro loads it, on the device and in the viewer.

## Several projects

A config at a monorepo's root finds every `case.config.ts(x)` below it.

```text
case.config.tsx                 # root: its provider wraps every project's
apps/web/case.config.tsx        # each keeps its own docs, provider and out folder
apps/mobile/case.config.tsx
```

Every `web.css`, the root's and theirs, loads in every web preview, so keep a project's stylesheet to its own class names. Run `casekit start` at the root to see them all, or in one app's folder to see just it.

## Server flags

The server's own settings are flags on `casekit start`, not config keys:

```sh
casekit start --port 8140             # where it listens; default auto
casekit start --config path           # which config; default found from here up
casekit start --out dir               # where shots go, over out
casekit start --idle-server 30m       # stop when unused this long; off never stops
casekit start --idle-browser 5m       # close the browser when unused this long
casekit start --browser system        # which browser shoots: pinned, system or a path
```

`casekit help start` lists them all.

## Ship a site

```sh
npx casekit build --out dist
```

The viewer, every page and every web component as plain files, for any static host. `home` and `tiles` work the same there. This site is one.
