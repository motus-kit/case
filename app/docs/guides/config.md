---
folder: Guides
order: 2
---

# Config

> All of this is in the [case skill](#/d/docs/guides/agents.md) too. `npx casekit skill` teaches it to your coding agent.

`case.config.tsx` sits at the root of a project. `casekit init` writes one. Every key is optional; an empty config works.

```tsx
import { defineConfig } from "@motus-kit/case";

export default defineConfig({
  components: "src/**/*.doc.tsx",
  docs: "docs/**/*.md",
  home: "docs/intro.md",
  tiles: "rows",
  web: { provider: "./case.provider.tsx", css: "src/global.css" },
});
```

## Every key

| Key                    | What it does                                                         | Default                                 |
| ---------------------- | -------------------------------------------------------------------- | --------------------------------------- |
| `components`           | Globs for component docs, from the config's folder                   | Every `.doc.tsx`, `.doc.swift`, `.doc.kt` |
| `docs`                 | Globs for Markdown pages in the sidebar                              | None                                    |
| `home`                 | The page the site opens on: a Markdown page or a component           | Components                              |
| `tiles`                | How Components lays out its tiles: `"grid"` or `"rows"`              | `"grid"`                                |
| `ignore`               | Folder names never searched; `.gitignore` is read too                | `node_modules`, `.git` and the like     |
| `out`                  | Where shots and baselines go                                         | `.case`                                 |
| `web.provider`         | Wraps every web doc: a component, or a file that exports one         | None                                    |
| `web.css`              | Stylesheets every web doc loads                                      | None                                    |
| `reactNative.provider` | Wraps every React Native doc, on the device and in the viewer        | None                                    |

## Components

Each doc is a tile on the Components page. `tiles` sets how they sit:

- `"grid"` packs them. Each tile is as wide as its component, so small ones share a row.
- `"rows"` puts one a row, as wide as the page. Good for wide components, like page sections.

```tsx
export default defineConfig({ tiles: "rows" });
```

## Home

Unset, the site opens on Components. `home` opens it on something else, and Components moves to its own link in the sidebar.

| `home`                  | The site opens on                                      |
| ----------------------- | ------------------------------------------------------ |
| `"docs/intro.md"`       | That Markdown page, a path from the config's folder. It must match `docs` |
| `"Home"`                | That component, by its doc's name, full width          |

A component home is left out of Components and the sidebar: it is the page. This site's is `Home`, the tour one after another.

## Pages

`docs` names Markdown files. Each is a page in the sidebar. Front matter places it:

```md
---
title: Get started
folder: Guides
order: 1
---
```

| Field    | What it does                                                  | Default                 |
| -------- | ------------------------------------------------------------- | ----------------------- |
| `title`  | The name in the sidebar and at the top                        | The first `#` heading   |
| `folder` | The sidebar folder: `"Guides"`, or `"Guides/Setup"` to nest   | The top of the sidebar  |
| `order`  | Lower comes first in its folder                               | A to Z, after ordered pages |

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

A config at a monorepo's root finds every `case.config.ts(x)` below it. Each project keeps its own docs, provider and out folder; the root's provider wraps theirs. Every `web.css`, the root's and theirs, loads in every web preview, so keep a project's stylesheet to its own class names. Run `casekit start` at the root to see them all, or in one app's folder to see just it.

## Server flags

The server's own settings are flags, not config keys:

| Flag                           | What it does                              | Default   |
| ------------------------------ | ----------------------------------------- | --------- |
| `--port n\|auto`               | Where it listens                          | `auto`    |
| `--config path`                | Which config file                         | Found from the current folder up |
| `--out dir`                    | Where shots go, over `out`                | `.case`   |
| `--idle-server 30m`            | Stops when unused this long; `off` never  | `30m`     |
| `--idle-browser 5m`            | Closes the browser when unused this long  | `5m`      |
| `--browser pinned\|system\|<path>` | Which browser shoots                  | `pinned`  |

`casekit help start` lists them all.

## Ship a site

```sh
npx casekit build --out dist
```

The viewer, every page and every web component as plain files, for any static host. `home` and `tiles` work the same there. This site is one.
