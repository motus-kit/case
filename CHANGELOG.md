# Changelog

Every package shares one version. Each release covers the pull requests merged since the one before; `pnpm release` drafts it ([RELEASE.md](RELEASE.md)).

## 0.4.0 (2026-12-06)

### Added

- ⌘K (Ctrl+K off macOS) opens search in the viewer: jump to any component, variant, page or heading. The header search box shows ⌘ and K, with a chip for the case version beside it (#46)
- `description` in `case.config` sets the site's meta description, for search engines and link previews (#46)
- `casekit diff` says how a shot differs from its baseline in numbers: share and count of changed pixels, each changed region, size change and the baseline's age. A crop of just the change is saved next to the side-by-side picture (#44)
- A Swipe view in the viewer drags between a shot's baseline and the new shot (#44)

### Changed

- Read commands stay fast at thousands of components. At 1000 docs, `casekit check` with nothing changed takes 0.3s, down from 5s. At 5000 docs, `ls --grep` takes 0.14s, down from 20s. After a restart, docs whose files haven't changed are reused, and saving a file re-reads only the docs that import it (#47)

## 0.3.0 (2026-12-05)

### Added

- Markdown pages in the sidebar: `docs: "docs/**/*.md"` lists them, front matter sets `title`, `folder` and `order`, and `doc(X, { folder })` puts components in the same folders. Pages show in the viewer and in `casekit build` sites, with an "On this page" list and heading anchors (#41, #42)
- `home` opens the site on a Markdown page or a component, and `tiles: "rows"` lays Components out one a row (#42)
- `web: { css: [...] }` loads global stylesheets into every web preview and shot, without a provider (#42)
- Code samples on Markdown pages are coloured: comments and strings everywhere, keywords in JS and TS (#42, #43)
- case's own site, built with `casekit build`: https://motus-kit.github.io/case/ (#42)
- On npm: `@motus-kit/case`, published from this repo by trusted publishing (#37, #38)

### Changed

- **Breaking:** component globs move from `docs:` to `components:` in `case.config`. An old `docs:` with component globs fails with a message saying to rename it (#41)

### Fixed

- React Native on web: a package entry that also exports a native-only view no longer stops every doc; only docs using that view show "Didn't render" (#40)
- React Native shots launch on a booted simulator that has the app and load from case's Metro; a native view that sizes itself late is measured again (#40)
- SwiftUI shots stay light in dark mode (#40)
- Previews keep a doc's canvas width, drawn smaller instead of cut off (#40)

## 0.2.0 (2026-12-04)

### Added

- A config at a repo's root finds every `case.config.ts(x)` below it, so one server shows every app. Each app keeps its own docs, baselines and providers; the root's provider wraps each app's (#30)
- `casekit start --platform ios` starts the app's Expo and launches it on the simulator as the case host. Launched normally, the app is itself. With a server already running, it launches the app on that server (#31, #33)
- Examples for a React Router shop and a monorepo with shared UI (#32)

### Changed

- `docs` in the config is a glob or a list of globs, such as `"**/*.doc.{tsx,swift}"`, replacing `docs.roots` and `docs.match`. `ignore` moves to the top level (#30)

### Fixed

- Web shots of a Suspense boundary show its data, not the fallback (#33)
- React Native shots wait for a component that measures itself to draw again (#33)
- A React Native app reconnects to whichever server last started (#30)
- A file Metro serves from an old cache fails at once and names `--clear`, instead of waiting on each shot (#33)
- A component with no size says what to do: `flex: 0` on the provider's root, or `canvas: { width }` (#30)

## 0.1.0 (2026-12-03)

First release: tagged on GitHub, not on npm while the repo is private.

- case: core, server, CLI and web client (phases 0-4) (#1)
- React Native client (#2)
- Phase 7: SwiftUI (#3)
- Phase 8: Kotlin and Compose (#4)
- Phase 9: apps take their own picture (#5)
- Phase 10 (1/3): fixes for a fresh install (#6)
- Phase 10 (2/3): npm packages (#7)
- Phase 10 (3/3): Maven publication (#8)
- MIT licence; publish without provenance while private (#9)
- Viewer polish: DS-style page, icon pickers, logo, co-located shots, inline provider (#10)
- Viewer: component pages, props by type, node props as JSX, shots with baselines (#11)
- Bench for React Native, iOS and Android; compare 4x faster; README performance (#12)
- CI: flaky bench memory limit, no fail-fast (#17)
- Richer examples on web and native (#16)
- Bring the skill and README up to date; add SETUP.md (#15)
- Docs: status, accessibility, links, meta, a guide, and casekit read (#13)
- CI: Linux only, drop the macOS job (#18)
- Fix review findings; a cancelled run stops and says so (#14)
- casekit start opens the viewer; help is each command's spec (#19)
- Viewer: sized previews show their bounds, a fuller doc header; casekit start: a quieter, coloured terminal (#20)
- casekit for agents: manifest, tree, check, accept, sessions, watch (#21)
- Tidy .case/; doc.md as free Markdown (#22)
- Native capture: app-taken pictures, trees kept, the same flags everywhere (#23)
- React Native previews live on web, fast (#24)
- Skip shots from another OS or device instead of diffing (#25)
- React Native client: browse docs on the device (#26)
- Tidy docs and repo for a public release (#27)
