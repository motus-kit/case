# Progress

Handoff notes for the next agent. Read [VISION.md](../VISION.md) and [plan.md](plan.md) first. Update this file at the end of every session: move items from Next to Done, and log anything learned.

## How to work

- `pnpm install` (sets the git hook), then `pnpm check` after every edit. It prints failures only, then `summary …`. `pnpm check --json` to parse, `pnpm fix` to autoformat.
- Tools are pinned: Bun in `.bun-version`, pnpm in `packageManager`, exact dev deps (`.npmrc` `save-exact`).
- Commit small, push to the feature branch (`git@github.com:motus-kit/case.git`); the user merges to main.
- Work web first. Native clients wait for the phase 5 review gate with the user.

## Done

- Plan, vision, example flows, agent-first output rules, CLI design, phase 0 guardrails (`docs/plan.md`).
- Phase 0, part 1:
  - pnpm workspace (`packages/{core,server,cli,gen}`, `clients/web`, `examples/*`), skeleton `package.json` + `src/index.ts` per package. `core` is published as `@motus-kit/case`.
  - `tsconfig.base.json` (strict, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`).
  - Biome 2.6.9 (`biome.json`: no `any`, no console, no `!` outside scripts/tests).
  - tsgo 7.0.0-dev.20260707.2 for types.
  - Own lint rules in `scripts/lint/rules.ts` with tests: `file-size` (300), `no-env`, `boundaries`, `no-runtime-deps`.
  - `scripts/check.ts`: own rules + biome + tsgo + `bun test --randomize` in parallel, fixed `TZ`/`LC_ALL`/`COLUMNS`, sorted failures, `--changed`, `--json`. Runs in ~130 ms on the skeleton.
  - `scripts/fix.ts`, `.githooks/pre-commit` (`pnpm check --changed`), CI on macOS + Linux (`.github/workflows/check.yml`).
  - `.claude/worktrees` is gitignored. CI is green on macOS and Linux for `main`.
- Phase 0, part 2:
  - `scripts/size.ts` budgets, run by check. `scripts/parse.ts`: biome, tsgo and test failures as `file:line rule message`.
  - `scripts/golden.ts` (`expectGolden(import.meta.dir, name, text)`), `pnpm test [-u]`, fixed env in `scripts/env.ts`. Test seed is on the summary line.

- Phase 0 exit checks (verified 2026-11-29): every own rule trips with a one-line failure (size by unit test); clean and broken trees give identical bytes before the summary; `pnpm fix` twice, no diff; 20/20 seeded test runs; CI green on `feat/phase-0`, both OSes. `gen-fresh` still waits for `gen`.
- Phase 1: spikes (`docs/spikes/`, tried on macOS arm64 only), `core` (`t`, contract, `Peer`, doc API, `fixtures/rpc`), config loader (`packages/server/src/config.ts`, in the server because browsers import core).
- Phase 2, part 1: doc bundling/eval (`bundle`, `evaluate`, `eval.worker`), discovery, `docs.ts` (ids, refs, overrides), `log.ts`.
- Phase 2: web build (`web.ts`), server, daemon, watch, CLI (all commands), `fixtures`/goldens.
- Phase 3: web frame and host, browser pool, capture, shot cache, `casekit build`, viewer (`clients/web/src/viewer`), `examples/web` and `examples/plain`. Viewer checked by hand in a browser on both the live server and the static build: index, component, variant, props edit, actions, shoot, compare, shots, reload on save, server stop and return, unknown doc. `scripts/e2e.test.ts` runs the path in the pinned browser; it is skipped where that isn't installed (`casekit doctor --install`), but `pnpm check --e2e` fails without it. CI installs the browser and runs that on macOS and Linux (green, run 46328286181).
- Viewer has no status or log page, and the server no longer pushes log lines to viewers (user's decision; the CLI has both).
- Agent skill: `casekit skill [claude github opencode]` adds or updates `skills/case/SKILL.md`; source `packages/cli/skills/case/SKILL.md`, this repo uses `.claude/skills/case` (a test fails when it is stale: run `bun packages/cli/src/main.ts skill`). Biome skips `SKILL.md`: its formatter breaks nested frontmatter.
- Viewer errors show source positions: the `error.explain` method maps them on the server (checked by hand in the viewer; a server cwd other than the root and a server lost mid lookup are untested).
- CLI thin entry (`http.ts`, `status.ts`): no fetch, node:fs, node:path or process.stdout on the common path.
- `casekit stop` took its full 5 s and could leave the process up. Connections closing during a stop re-armed the idle timer, and a page that had not connected kept a 10 s timer. Now 0.13-0.34 s: no re-arm after stop, and the CLI exits once output is flushed. No test times this yet.

- Viewer style: the user signed off on design 1, Grid (playground with code and props on top, variants under it, light/dark/system, light blue title name). Built in `33a43f7`.
- Viewer tests (`scripts/viewer.test.ts`, pinned browser): DOM outlines as goldens for 8 pages, prop edits, modes, no sideways scroll at 390 and 1280. `pnpm bench` is in CI (Linux). Numbers per round: [bench.md](bench.md). What is left is marginal or needs a bigger change.
- Phase 4, Inspect (TSX): the schema worker (`schema.ts`, `schema.worker.ts`, `checker.ts`, `props.ts`; tsgo, else `typescript`; cached in `.case/cache/schema.json`), `casekit inspect`, `ls --props/--grep`, `props.set` validation. Both compilers give the same golden. Exit checks: goldens of `examples/web` (`scripts/inspect.test.ts`), 25 ms warm, 108 ms first call (`pnpm bench`, macOS arm64).

- Compare is removed from the viewer (user will do it another way). The phase 3 line above that names compare is history.
- `examples/app` (a runnable app with docs), `examples/README.md`, `scripts/examples.test.ts` (every example is static-built and shot; a new folder is picked up). `README.md`; `pnpm readme` retakes its pictures (it stops a server running for `examples/web`).

- The command is `casekit` (user's decision; the product, `case.config.tsx`, `.case/` and the skill folder keep "case"). `pnpm binary [--install [dir]]` compiles it to one file (`scripts/binary.ts`, `--install` defaults to `~/.local/bin`); `scripts/binary.test.ts` runs it with no Bun or Node on PATH.
- CI: Linux on every push, macOS on pull requests and `main` only (user's decision). Status target is 25 ms (user's decision).
- Soak after the stale page fix: 30 of 30 full suite runs clean.
- PR #1 to `main` is open. Review pass over the whole diff: dead code and repeated types removed (`capture.ts` takes its types from the contract), one `workerPath`, `scripts/page.ts` shared by the bench, README pictures and viewer tests. Two small bugs fixed: a malformed URL answers 400, `logs --since` refuses a time it can't read. The wire contract is unchanged; `hello.overrides`, `Status.stale`, `docs.show client`, `snapshot` and `t.bin` have no user yet and stay for phases 5 to 8.
- Second review, critical bugs fixed with tests: two refs could share one PNG (names that differ only by case or by odd characters); a reused pid after a crash or reboot blocked every command and `start`; a `package.json` caught mid-edit broke the whole scan. A page older than its provider's CSS now reloads (no test of its own). `running` now also connects to the socket (about 1 ms per command).
- Phase 5: the user reviewed and signed off (2026-11-30: merge PR #1, start the remaining phases). No wire change, so no version bump. The agent dry run was not done.

- Phase 6, React Native (`feat/phase-6`): BMP to PNG and a queue per device in the server, `clients/react-native` (`withCase`, `CaseHost`, `quiet`), `examples/expo`. On a simulator (iPhone 17, iOS 27.2): all 9 shots of `shot --target react-native --all`; an edit waits for Fast Refresh, then shoots; a throw is `-32007` with `file:line`; a syntax error is `-32005`; both recover; two simulators shoot in parallel.
- Phase 6 exit check not met: the shot under 450 ms. Best was 550-630 ms, of which `simctl` took about 579 ms; the rest is about 50 ms. The machine was at load 270-330, so measure again when it is calm. Phase 9 decides on client-side capture.

- Phase 7, Swift (`feat/phase-7`): the Swift doc scanner needs no toolchain (`packages/server/src/scan`), `CaseRPC.swift` is generated and checked (`gen-fresh`), `CaseKit` + `CasePlugin` + `CaseGen` at the root `Package.swift`, `examples/swiftui`. `pnpm test:swift` (CI, macOS) runs `fixtures/rpc` through the Swift Peer.
- Phase 7 exit checks, on a simulator (iPhone 17, iOS 27.2): a props edit shows in the next shot with no rebuild; a new `Props` field is `-32006 … rebuild the app`; a component change is `-32005`; `inspect` shows web/ios parity (a temporary web doc beside `PillButton`). Also: `set`/`--reset`, `--width`, reconnect after a server restart, and a Release build. 32 of 32 shots measured the right view after a fix for a late report from the view just replaced.

- Phase 8, Kotlin/Compose (`feat/phase-8`): one scanner for Swift and Kotlin docs (`packages/server/src/scan`), `CaseRPC.kt` generated and checked, `clients/kotlin` (`case-android`, `case-ksp`), `adb` shots with `adb reverse` and device discovery, `examples/compose`. `pnpm test:kotlin` (CI, Linux) runs `fixtures/rpc` through the Kotlin Peer. `casekit doctor` names `adb`.
- Phase 8 exit checks, on an emulator (API 35, arm64): a props edit shows in the next shot with no rebuild; a new `Props` field is `-32006 … rebuild the app`; a component change is `-32005`; `inspect` shows web/android parity (a temporary web doc beside `PillButton`). Also: `set` with type errors, a throw in composition with `file:line` and recovery, a crash in layout, the app in the background, a tap logged as an action, reconnect after a server restart, and a release build with no casekit strings. Shots 550-670 ms at load ~1000.

- Phase 9, native capture (`feat/phase-9`): apps take their own picture (`snapshot`: CaseKit, case-android on API 29+); `--capture device|client`; unset is the app, or the device where the app has no `snapshot`. Numbers and overlays in `docs/spikes/native-capture.md`: shots 67 ms (iOS) and 72 ms (Android) at p50, against 596 and 565 from the device; same pixels in 40 of 40 rounds. Not checked: the fallback on a running React Native app (unit tests only), a physical device.

- Phase 10 fixes (`feat/phase-10-fixes`): the browser downloads through `curl` where there is one (Bun's `fetch` tries dead IPv6 addresses one after another: 3 of 7 fresh installs took 101-107 s), and `doctor` passes in native-only projects.
- Phase 10, release, prepared but not published (`feat/phase-10-npm`): `pnpm pack:npm [--all]` writes what npm gets to `dist/npm` (JS and types, per-platform binaries as `optionalDependencies`, a Node launcher), `bun scripts/fresh.ts` is the exit check, `.github/workflows/release.yml` (by hand, publishes only with its `publish` box ticked).
- Phase 10 exit check, macOS arm64, Node 26 with no Bun on PATH, empty HOME and caches, packages from a registry on this machine: 6 of 6 runs in 30.5-38.0 s (limit 60).
- Phase 10 Maven (`feat/phase-10-maven`): `publish` writes both Kotlin modules to `clients/kotlin/build/maven`, with sources, javadoc and a POM; signed when `signingKey` is set. Runs in `pnpm test:kotlin`. Not run locally: iCloud evicted the Android SDK here, so CI is the check.

- Viewer polish (`feat/viewer-polish`, user notes 2026-11-30): component page as a design system page (sections with rules, cards, right "On this page" list with scroll spy, at 1180 px and up); icon pickers for mode and playground width (Lucide icons vendored in `clients/web/src/viewer/icons.tsx`, no new deps); the playground code keeps its tallest height at a given width, so a reflow doesn't move the page; logo and icons from `scripts/logo.ts` (`assets/brand`, viewer favicon, Expo and Compose launcher icons; SwiftUI has no asset catalog yet). Spinner docs in the web, SwiftUI and Compose examples.
- Screenshots: every capture lands in `.case/compare/<id>/<target>/<variant>.png`; the first of each is copied to `.case/baseline/` (committed, kept by the `.gitignore` case writes in `.case/`). A shot that differs by more than 0.1% of pixels (channels within 24 match) gets `diff: {ratio, path}` and `<variant>.diff.png`, changed pixels red. Cached shots are compared again, so a pulled baseline shows. `shots.accept {refs, targets?}` copies compare over baseline; empty refs means every changed one. Served as `/shots/<path from root>`. The index is `.case/cache/shots.json`.
- Viewer (`feat/toast-toc`, user notes 2026-11-30): server loss is a toast at the bottom, not a layout change (native hosts show no connection UI). "On this page" has a rule and follows the scroll by position (last part past 80 px; at the page end, the last on screen), so short windows work; a click holds until the reader scrolls. Shots grouped by platform and device, with recapture per shot, group and page. Index tiles span 1-3 columns by their component's width (container queries, dense flow), the whole tile is the link, title 16 px from top and left. Shots that differ show "% changed", Now / Was / Diff, and Accept (per shot, group, page). Polish pass: no all-caps labels; filter empty states with "Clear filter" (index and nav); index previews are `inert`, so Tab goes tile to tile; reduced motion drops the toast slide, transitions and smooth contents scroll (the spinner keeps turning); 16 px fields on phones; the unknown-route message links home.
- Component pages, richer (user notes 2026-12-01; after Storybook autodocs and Chromatic): a description under the title, from `description` in the doc or the component's doc comment; an API table (prop, type, default, description, required, deprecated) from the types `inspect` already read, so it costs the consumer only doc comments. `docs.list {types: true}` carries both; the static export too. The playground code has Edit: plain values (strings, numbers, booleans, JSON) parse back to props, `{onPress}` and `{…}` keep theirs, mistakes say how to fix them; ⌘ Enter applies, Esc cancels. Every capture and accept shows a spinner, then Captured / Accepted or Failed, keeping its width; shots being recaptured dim with a spinner; frames show one while loading; errors can be dismissed. Changed shots add Split (Was and Now side by side). Props controls follow the type: a union of literals is a dropdown, `boolean` a switch, `number` a number field, other types JSON; plain props the doc leaves unset show at the code's default, or "Not set". A node prop (`ReactNode`, `ReactElement`, or a slot) is a dropdown of the doc's fills by name, then Text and None; `slots: { footer: { "Two buttons": () => …, "One button": () => … } }` names them, and `$slot` carries the pick through `props.set`. Free JSX isn't editable: it would need compiling in the browser.
- Known: the Card doc's shot tab crashes the viewer (also on main), not looked at yet.
- Provider: `web.provider` may be a component written in `case.config.tsx` (user's call; `init --provider` writes that). A path still works. The server bundles the config with packages and styles stubbed, but the config's own local imports run there.

## Next

1. User's call (2026-11-30): MIT, repo stays private, npm only. Once the user has the `@motus-kit` scope and the `NPM_TOKEN` secret: run `release` with `publish` ticked, then tag `v0.1.0`. No provenance while private. Maven Central (namespace, domain proof, signing key) and a public SwiftPM package wait.

## Notes

- `bunx tsgo` / `bunx biome` silently do nothing here. Scripts call `node_modules/.bin/<tool>` directly.
- tsconfig `include` needs `**/*` globs (`packages/*/src` alone matched no files with tsgo).
- The Stride repo's worktree guard blocks compound shell commands touching this repo from that session. Use plain commands or `git -C`.
- Doc eval, warm: ~1 ms typical. A 500-file barrel of `export { X } from` lines takes ~3.8 ms (target 5, on a busy machine). Still over: `export *` ~11 ms, 500 folders with index.ts 17-39 ms, 500 real `.ts` files ~10 ms (9 ms is plain `Bun.build`).
- A doc that uses `instanceof` on a stubbed import loops forever. A stub can't be a superclass or be called with `new`.
- No persisted doc index: eval is cheap enough to rescan at start.
- Not checked: static build viewer since the restyle, offline note, width select. Themes that use `prefers-color-scheme` don't follow the viewer toggle; use `[data-theme]`.
- Linux, seen on CI (3 of 3 runs of 150 saves): a save now and then gets no `change` event, so an open viewer stayed on the old text. Why is not proven (Bun's `fs.watch` is the suspect). `App.#missed` compares mtimes every 500 ms while a viewer is open, so such a save shows within ~0.6 s. A new or removed doc whose event is lost is not covered.
- Suspected, not seen: `Web.build` treats a file as read if its mtime is before the build began; Linux mtimes lag by up to a clock tick, so a save within ~4 ms of a build start could count as built.
- CI red on ubuntu, cause unknown: e2e "a shot right after a save is never stale" once, and the provider test once. Clean since in 3 full CI runs, 15 runs alone and 8 under load, so unexplained, not fixed. Failures now print the error message.
- Flake, cause unknown, not reproduced (2160 loaded calls clean), seen twice: `http.test.ts` "bodies larger…" got "the server closed the connection". The two tests now use separate sockets so one can't fail the other.
- Timings measured on macOS arm64 only (tests pass on Linux in CI): status with auto-start 142-145 ms (target 150), status on a running server ~36 ms by the pnpm bin, ~20 ms direct, 17 ms by the compiled binary (target 25), warm shot 40-50 ms server / 90-105 ms wall, save to shot ~100 ms, 100 changed shots 1.9 s (target 2 s, narrow).
- Bun's resolver can answer "not found" when `Bun.resolveSync` runs while a build reads the same folders, then keep that answer. `web.ts` resolves React and case before building.
- Binary: workers load by path, so they are entry points built with `--root .`; `--compile-autoload-package-json` is needed to find project packages; `--splitting` took `status` from 27 to 17 ms. Tested on macOS arm64 by hand, on Linux by CI. A rebuilt binary has the same version, so a running server keeps old code until `casekit stop`. The binary bundles the server but uses the project's `@motus-kit/case-web`; nothing checks that the two match.
- Public files count toward every web doc's rev (path and mtime), so changing one reshoots all docs.
- Build source maps name files relative to the server's cwd.
- Gaps: no Tailwind/plugins, workspace packages outside the root aren't watched (checked at shot time), static builds show raw viewer stacks.
- tsgo's `openFiles` overlays are never re-read from disk. `checker.ts` closes and reopens files on each refresh, or types go stale after a save.
- An input saved in the same millisecond it is read is stamped "?" and never trusted, so its result isn't cached. The schema test sleeps 5 ms after a save: without it the `typescript` run failed once. That cause fits but was not proven; 6 of 6 runs passed since.
- Inspect limits: union members are sorted, not in source order. A new file or ambient `.d.ts` that isn't a recorded input doesn't drop the cache. Only the root tsconfig and package.json are stamped. Arrays and objects are checked shallowly. `casekit set X title=4` is refused for a string prop (use `title='"4"'`). Parity needs a second platform.
- `pnpm check --e2e` is ~17 s, over the 10 s target, since the schema tests run two compilers.
- React prebuild isn't done. Idle memory 138 MB (target 50) and doc save to preview 55-71 ms (target 20) still miss.
- Fixed: `Browser.close` closed the debugging pipes, and Bun closed the same fd numbers again at GC, so a file or socket that had taken them was lost (24 of 96 in a test, 0 after). It may explain the `http.test.ts` and other flakes; that is not proven. Seen once in 20 suite runs before the fix: `refs: exact…` timed out at 5 s, cause unknown.
- A bare `case` is a reserved word in bash and zsh, hence `casekit`. Lines above that name an old command were renamed with it.
- Fixed: a capture page that booted from one build and fetched a newer manifest reported the newer rev while running the old main script, so a shot could be stale (the "a provider that throws…" failures: 2 of 30 suite runs, 1 of 60 alone, always the old "Error: boom"). `Host` now reloads when its own script is not `manifest.main`. 0 of 300 alone after. A change to provider CSS alone or to public files in that same gap is not covered. It may also explain "a shot right after a save is never stale"; not proven.
- React Native gaps: image assets aren't part of freshness; one file that fails to reload blocks every doc's shot; parts taller than the screen are clipped; `images.ts` walks fiber internals; RN `Animated` isn't stilled (Reanimated is); `quiet.ts` deep-imports the dev banner (one Metro warning). Fast Refresh went silent once (`/hot` pushed nothing while transforms were fresh) until Metro was restarted; cause unknown. Android isn't tried.
- `CaseHost` must be the only mounted route: cold-open it (terminate, then the deep link). iOS asks "Open in app?" the first time.
- Tests get explicit paths (`scripts/tests.ts`): a bare `bun test` walks `examples/expo/ios` (51k files once built), and that broke child process pipes in 33 tests.
- Swift gaps: a spinner or `TimelineView` never settles (shot after 60 frames); `AsyncImage` isn't awaited; a local package is covered only if it is a dependency; a dark simulator gets a white background unless `background:` is passed; a runtime crash shows as "disconnected; it may have crashed". `caseAction` was never tapped on a device. The socket uses Network.framework because ATS blocks `ws://`.
- Native shots are 600-1700 ms here, with 6-10 s outliers. In the one outlier looked at, 6.3 s was `simctl` and 44 ms settle. Load was 300+. Phase 9 made the app take its own picture, which avoids this except on React Native.
- macOS, load 300+: a new doc was not listed 1 s after it was written, and was within 3 s. The watcher was late; nothing rescans for new docs on a command.
- Kotlin gaps: a throw in layout, draw or subcomposition (`LazyColumn`, `Scaffold`) crashes the app; only literals in `Props`; white background unless `background` is passed; only the module the KSP processor runs in is hashed for freshness; not on Maven; React Native on Android is out of scope.
- Bun: `new Response(stream).bytes()` and `readableStreamToBytes` gave an ArrayBuffer for long streams. Use `arrayBuffer()`.
- The Android toolchain used here is `.android-sdk/` (gitignored, 5.9 GB; `. .android-sdk/env.sh`). Deleting the folder removes it, apart from what adb and the emulator wrote in `~/.android`.
- This machine: `~/Documents` is in iCloud Drive and the disk is 97% full, so macOS evicted files in `node_modules` (`ls -lO` shows `dataless`). `tsgo` then failed to start (ENOEXEC) and the type, schema and inspect tests failed. `brctl download <file>` restored them.
- Once seen: `casekit stop` said "stopped" while the old server hung in `App.close()` after closing its browser, with two viewers connected; it needed `kill -9`. A fresh server stopped in 0.3 s. Cause unknown; `stop` doesn't report a server that outlives its 5 s wait.
- Release: Bun's own ad hoc signature on a compiled macOS binary fails `codesign -v` (it still ran), so `binary()` signs again. darwin-x64 and linux-arm64 binaries are built but were never run. Binaries aren't notarized (npm installs aren't quarantined). musl (Alpine) has no build. `@motus-kit/case-react-native` was packed but not installed into an app.
