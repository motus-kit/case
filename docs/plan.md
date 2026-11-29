# case: plan

Config-driven component showcase: one Bun server, a first-class CLI, and thin clients for React (web), React Native, Swift and Kotlin. The server never renders. Clients render, and the server captures and stores screenshots. Why and principles: [VISION.md](../VISION.md).

## Decisions

| Area | Choice | Why |
|---|---|---|
| Runtime | Bun for server + CLI, shipped as a prebuilt `bun build --compile` binary | Native TSX, `Bun.serve`, `Bun.Glob`, `Bun.build`, zlib. Users don't need Bun at all |
| Repo tooling | pnpm workspaces (`pnpm-workspace.yaml`, `workspace:*` links); Bun runs, tests and compiles | Strict, non-hoisted `node_modules` catch undeclared deps in each package, which is what lets "minimal deps" be enforced. Publishing per package is simple |
| Interface | JSON-RPC 2.0, one contract typed in TS, generated for Swift/Kotlin | One obvious surface for CLI, clients and agents |
| Doc files | `.doc.tsx` (React/RN), `.doc.swift`, `.doc.kt`, matched by a user regex | Idiomatic per platform |
| Native doc parsing | Hand-written scanner over a constrained literal shape | No Swift/Kotlin toolchain at runtime |
| Prop types | tsgo (`@typescript/native-preview`, optional peer), lazy, in a worker, cached | Only a type checker resolves imported `Props`. Kept off the hot path |
| Bundling | User's toolchain. case builds only the web client | No Metro/Xcode/Gradle ownership |
| Capture | Server side, direct: CDP (web), `simctl` (iOS), `adb` (Android) | Persistent connections, no vendored CLIs |
| Web runner | Pinned `chrome-headless-shell` (Chrome for Testing), our own ~150-line CDP client. No Playwright or Puppeteer | Lean, the same pixels on every machine, starts in ~100 ms |
| Hot reload | Props live from `.doc` edits. Component code reloads through host HMR | Re-parse one file, push JSON |
| Android | Compose only | |
| Interactions | Out of v1. A later round adds them as actions | |

## Files

`case.config.tsx` (or `.ts`). Every field has a default, so `defineConfig({})` works.
```tsx
import { defineConfig } from "@motus-kit/case";
export default defineConfig({
  docs: { roots: ["src"], match: /\.doc\.(tsx|swift|kt)$/ },
  out: ".case",
  port: 0,                                    // 0 = free port, written to .case/server.json
  web: { provider: "./case.provider.tsx" },   // optional: theme, query client, etc.
});
```
There are no `targets` or `viewport` options:

- Clients identify themselves in `client.hello`. iOS sends `SIMULATOR_UDID`, Android its device serial.
- Clients measure the component, and `render` returns its rect and scale.
- A fixed width is a per-doc `canvas: { width }`, which `--width` overrides.
- React Native passes its provider in code: `<CaseHost provider={...} />`.

`Button.doc.tsx`
```tsx
import { doc, action } from "@motus-kit/case";
import { Button } from "./Button";
import { longTitle } from "./fixtures";     // relative imports load for real
export default doc(Button, {
  props: { title: "Save", variant: "primary", onPress: action("onPress") },
  variants: { disabled: { disabled: true }, long: { title: longTitle } },
  canvas: { width: 390 },                   // optional; default is the component's own size
});
```
`doc<C>()` types `props` as `Partial<ComponentProps<C>>`, so mistakes fail when the doc is written.

`Button.doc.swift`
```swift
struct ButtonDoc: CaseDoc {
  struct Props: Codable { var title = "Save"; var enabled = true; var style: Style = .primary }
  static let variants: [String: Props] = ["disabled": .init(enabled: false)]
  func body(_ p: Props) -> some View { StrideButton(p.title, style: p.style).disabled(!p.enabled) }
}
```
Kotlin mirrors this: a `@CaseDoc` object with a `data class Props` that has literal defaults, a `variants` map and a `@Composable` render.

Rules:

- Props are JSON. Functions become `action()` markers, which the client sends back as `client.action`. Nodes and children become named slots that the client fills.
- The doc id is the path minus `.doc.<ext>`, so `components/Button` is shared across platforms. `case shot components/Button --target all` therefore gives the same component on every platform.

## Server

1. **Discovery**: `Bun.Glob` over `roots`, filtered by `match`, then recursive `fs.watch`. A change re-reads one file and pushes `docs.changed`.
2. **TSX doc eval**: `import()` the doc with a Bun plugin.
   - Bare package imports (`react`, `react-native`, …) become a callable, self-returning Proxy, so module-level `StyleSheet.create()` doesn't throw.
   - Relative imports load for real, so fixtures work. A component's own package imports hit the Proxy.
   - The server keeps only `props`, `variants` and `canvas`. It never needs the component, because clients import the doc file themselves.
   - Cost: ~1 ms per file.
3. **Swift/Kotlin scan**: tokenizer for the `Props` fields (literals, enums, optionals, arrays) and for `variants`. Anything else is an error that names the line.
4. **Drift check**: `client.hello` carries each compiled doc id and a hash of its defaults. A mismatch with the scanned source is a warning (`case status`), which catches an app that hasn't been rebuilt.
5. **Schema / inspect**: builds each doc's interface for `case inspect`, `ls --props` and `props.set` validation. It starts lazily and caches in `.case/cache/` by file hash.
   - **TSX:** tsgo resolves the props type of the doc's component. Per prop that gives the name, type (with union literals expanded), whether it's required, the default (from the component's destructuring or the doc's `props`), the JSDoc description and `@deprecated`.
   - **Swift/Kotlin:** the scanner reads `Props` field types, defaults, `///` / KDoc comments, and the cases of enums declared in the same module.
   - **Per doc:** id, source paths (doc + component + line), platforms present, variants with their props, canvas, and the latest shot path per target.
   - **Parity:** when an id has several platforms, it lists props missing, renamed or of a different type between them.
6. **Transport**: `Bun.serve`, JSON-RPC only.
   - CLI: unix socket `.case/rpc.sock`. No port, no TCP overhead, and file permissions act as auth.
   - Clients: TCP on `127.0.0.1`.
   - Browser requests from any other origin are rejected (`Origin` check), so a web page can't drive `/rpc`.
   - Android reaches the server via `adb reverse`, which case sets up when it sees a device.
7. **Capture**:
   - Web: CDP `Page.captureScreenshot` with a clip from `rect`, over the held pipe to the pinned headless shell (see [Web runner](#web-runner)).
   - iOS: `xcrun simctl io <udid> screenshot -`, cropped to `rect × scale`.
   - Android: `adb -s <serial> exec-out screencap -p`, cropped the same way.
   - The PNG crop is our own code (`Bun.inflateSync`/`deflateSync`, ~150 lines).
   - Shots are serial per device and parallel across devices.
8. **Output**: `.case/shots/<target>/<doc>/<variant>.png` and `.case/shots/index.json` (doc, variant, props, target, rev, size, time, sha of the PNG). Shots are cached by key, see [Performance](#performance).
9. **Daemon**: `.case/server.json` (pid, port, socket, version). One server per project. Any CLI command starts the server if it isn't running.

## Interface (JSON-RPC 2.0)

One contract and one wire format:

- **Clients:** WS `/rpc`, with calls in both directions on the same socket.
- **CLI:** POST `/rpc`. Every CLI command is one RPC call.
- **Agents:** can call `/rpc` directly.

The contract lives once in `packages/core/contract.ts`. It uses a tiny type builder (`t.string()`, `t.object()`, `t.enum()`, ~100 lines, zero deps). From it come:

- TS types, by inference
- runtime validation of every incoming call
- generated `CaseRPC.swift` (Codable) and `CaseRPC.kt` (@Serializable)

The native files are checked in. CI fails if they are stale.

```ts
export const contract = {
  protocol: 1,
  server: {                                   // called by CLI + clients
    "server.status": fn(t.void, Status),      // clients, drift warnings, version
    "server.stop":   fn(t.void, t.void),
    "config.get":    fn(t.void, Config),
    "docs.list":     fn({ target: t.opt(Target), props: t.opt(t.bool) }, t.array(DocInfo)),
    "docs.inspect":  fn({ ref: DocRef, platform: t.opt(Platform) }, DocInterface),
    "docs.tree":     fn({ ref: DocRef, client: t.opt(ClientSel), depth: t.opt(t.int) }, ElementNode), // later
    "docs.show":     fn({ ref: DocRef, client: t.opt(ClientSel) }, t.void),
    "props.set":     fn({ ref: DocRef, props: t.record(Json) }, t.void),
    "shot.capture":  fn({ refs: t.array(DocRef), client: ClientSel, width: t.opt(t.number) }, t.array(Shot)),
    "client.hello":  fn({ target: Target, device: t.opt(t.string), docs: t.array(DocStamp), protocol: t.int }, { id: t.string }),
    "client.action": note({ ref: DocRef, name: t.string, args: t.array(Json) }),
    "client.log":    note({ level: LogLevel, msg: t.string }),
    "client.reloaded": note({ rev: t.string }),  // code applied (HMR / Fast Refresh / rebuild)
  },
  client: {                                   // called by server on a connected client
    "render":        fn({ ref: DocRef, props: t.record(Json), width: t.opt(t.number) },
                        { rect: Rect, scale: t.number, rev: t.string, error: t.opt(RenderError) }),
    "tree":          fn({ depth: t.opt(t.int) }, ElementNode),  // later: rendered element tree
    "snapshot":      fn({ rect: Rect, maxEdge: t.number }, Bin),  // only if native capture goes client-side
    "docs.changed":  note({ ids: t.array(t.string) }),
  },
};
```

Notes:

- `Target` is `web | react-native | ios | android`.
- `ClientSel` is a target, or a client id when several are connected (two simulators). By default it picks the first client of that target.
- `render` resolves only once the component has settled:
  - web: `document.fonts.ready` and image decode
  - native: two frames after layout, plus pending image loads
  - a timeout gives error `-32003`
  - This keeps shots from being flaky.
- `note()` is a JSON-RPC notification, with no `id` and no reply.
- Error codes:
  - `-32001`: no client for the target
  - `-32002`: doc not found
  - `-32003`: render timeout
  - `-32004`: protocol mismatch (rejected at hello)
- Each language gets one ~80-line `Peer`: id correlation, timeouts, a method table, validation.

## CLI (`case`)

Every command takes `--json`, with stable shapes and meaningful exit codes. The same binary is the server.

```
case start [--detach]        case stop        case status
case ls [--props] [--target] [--grep <text>]      # find docs by id, prop name or description
case config
case inspect <doc> [--platform web|react-native|ios|android]  # interface, defaults, variants, sources, parity
case tree <doc>[:variant] [--target] [--depth n]   # later: rendered element tree
case show <doc>[:variant] [--target|--client]      # push render to clients
case set <doc> key=value…                          # ad-hoc props, not saved
case shot [<doc>[:variant]…|--all] [--target ios|web|android|react-native|all] [--width n]
case build [--out dist]                            # static web showcase, no server
case doctor                                        # chrome/simctl/adb/tsgo present?
```

### Inspect

`case inspect` lets an agent learn a component's interface without opening its source.

By default it prints a compact, TS-like summary, which costs few tokens:
```
components/Button  web · react-native · ios
  src/components/Button.tsx:12   Button.doc.tsx   ios/Case/Button.doc.swift
  title: string                         = "Save"     Label text
  variant?: "primary" | "ghost" | "danger" = "primary"
  disabled?: boolean                    = false
  onPress?: () => void                  action
  @deprecated size?: "s" | "m"                       Use density
  variants: disabled { disabled: true } · long { title: "Save all…" }
  parity: ios missing `variant: "danger"`; ios `enabled` ↔ web `disabled`
  shots: .case/shots/web/components/Button/default.png (2m ago)
```
- `--json` gives the full `DocInterface` shape.
- `ls --grep` searches ids, prop names and descriptions. For example, `case ls --grep onPress` finds every pressable.
- **Later:** `case tree` asks a connected client for the rendered tree, giving per node the component/element name, props in effect, layout rect, accessibility role/label, and text. It answers "why is this cut off" questions without a screenshot. Clients get it from:
  - web: the React fiber tree and the DOM
  - RN: the fiber tree and `measure`
  - SwiftUI: the accessibility tree
  - Compose: the semantics tree

## Clients

- **web** (`@motus-kit/case-web`): case builds the user's `.doc.tsx` files plus `web.provider` with `Bun.build`, serves the page, and launches headless Chrome itself.
  - **Static build**: `case build` writes a self-contained site with every doc and variant prebuilt and props embedded. It needs no server and can be hosted anywhere.
  - Static mode is the same client, with the props panel local instead of over RPC.
  - Later: alias `react-native` → `react-native-web`, when installed, so RN docs also appear on web.
- **React Native** (`@motus-kit/case-react-native`): a `<CaseHost />` screen. The server writes `.case/registry.ts`, which imports every `.doc.tsx`, so Metro bundles them and Fast Refresh covers code edits.
- **Swift** (`CaseKit`, SwiftPM): a `CaseHost()` view. A SwiftPM build-tool plugin generates the registry from the `.doc.swift` files in the target.
- **Kotlin** (`case-android`, Gradle): a `CaseHost()` composable. A KSP processor builds the registry from `@CaseDoc`.
- Every client renders on a neutral canvas, measures, and returns `rect` once settled.

## Packaging

`@motus-kit/case` is the centre and the one required install: CLI + server binary, `core` (`defineConfig`, `doc`, `action`, contract, Peer), and the static build. The bin is `case`.

| Install | For |
|---|---|
| `npm i -D @motus-kit/case` | everyone |
| `npm i @motus-kit/case-web` | web docs (peers: `react`, `react-dom`) |
| `npm i @motus-kit/case-react-native` | RN host (peer: `react-native`) |
| SwiftPM `github.com/motus-kit/case` (`CaseKit`) | Swift |
| Gradle `com.motus-kit:case-android` | Kotlin |

- The binary comes from `bun build --compile`, published as per-platform `optionalDependencies` (`@motus-kit/case-darwin-arm64`, …), the esbuild pattern. It embeds its own Bun, so the user's Bun version (or none) doesn't matter.
- Clients depend only on `@motus-kit/case` and their platform peers. Versions move in lockstep, and a protocol mismatch fails at `client.hello`.

## Layout

pnpm monorepo. The root holds `pnpm-workspace.yaml` (`packages/*`, `clients/*`, `examples/*`), a shared `tsconfig.base.json`, and scripts such as `pnpm -r build`, `pnpm -r test` and `pnpm gen`. The Swift and Kotlin clients live in the same repo but outside pnpm. The root `Package.swift` points SwiftPM at `clients/swift`.

```
packages/core     defineConfig, doc(), action(), t builder, contract, TS Peer
packages/server   discovery, eval, scanners, schema worker, RPC handlers, capture
packages/cli      commands → POST /rpc; compiled binary
packages/gen      contract → CaseRPC.swift / CaseRPC.kt
clients/web  clients/react-native  clients/swift  clients/kotlin
examples/         one app per platform, also the e2e fixtures
```

## Phases

1. Scaffold the pnpm workspace, `core` (`t` builder, contract, Peer), config loader.
2. Server: discovery, TSX eval, watch, RPC over WS + POST. CLI `start/stop/status/ls/config/show/set`.
3. Web client, CDP capture, `case shot`, then `case build`. **First usable cut.**
4. RN client, `simctl` capture, PNG crop.
5. `gen` for Swift, then the Swift scanner, drift check, CaseKit.
6. `gen` for Kotlin, then the Kotlin scanner, case-android, `adb`.
7. tsgo schema worker, `case inspect` (TSX + native + parity), `ls --props/--grep`, `set` validation, `doctor`.
8. Later: `case tree` in each client.
9. Release: per-platform binaries, npm publish, SwiftPM tag, Maven.

## Performance

The agent loop is: edit → `case shot` → read PNG → edit. Every saved millisecond counts many times over, and so does every avoided wrong or stale shot, because a bad shot costs a whole extra loop.

### Correctness that saves loops

1. **Freshness barrier.** The server stamps every watched file change. `shot` waits until each target client has reported a `client.reloaded` rev newer than the last change, with a timeout and error `-32005`. This matters most: without it, agents add `sleep 2` or get a shot of old code.
2. **Errors in the result.** Each client wraps the render in an error boundary or catch. `render` returns `error {message, stack, componentStack}`, and the shot JSON carries it. The agent sees the crash without a second call to fetch logs.
3. **No motion.** In capture mode, animations and transitions are off:
   - web: a CSS kill switch plus `prefers-reduced-motion`
   - iOS: `UIView.setAnimationsEnabled(false)` and `.transaction { $0.disablesAnimations = true }`
   - Compose: animation scale 0
   - RN: Reanimated `ReduceMotion`
   Shots come out deterministic and settle in two frames instead of waiting out a 300 ms tween.
4. **Changed flag.** Each shot returns `changed: true|false` (the PNG sha against the previous shot). An agent only looks at images that changed, which saves image tokens and read time.

### Server

5. **Cached shots by key.** The key is `(doc, variant, propsHash, client rev, width, maxEdge)`. A hit returns the existing path in about 1 ms. This is correct now because `rev` changes with code. It also makes `case shot --all` cheap in a loop.
6. **Listen first, scan after.** Glob and eval run after `listen`. The index persists in `.case/cache/index.json`, keyed by mtime, so a warm start does no eval. `docs.list` waits for the first scan only if it hasn't finished.
7. **Doc eval in a Worker, recycled.** Re-`import()`ing a changed file with a cache-bust query leaks modules in a long-lived process. A worker per eval batch, recycled after N files, keeps memory flat and the main thread free.
8. **Watch debounce at 5 ms**, coalescing an editor's atomic save (write tmp, rename) into one event.
9. **tsgo held warm.** One persistent process in API mode, incremental, started on the first `--props` and never on the shot path.
10. **Pipelined batches.** In `shot.capture`, while the server crops and encodes shot N, the client is already rendering N+1. Each device is serial, all devices run in parallel, and web runs on a pool of K pages (default 4) in parallel.
11. **No permessage-deflate on WS.** It's local, so compression only burns CPU. Images travel as binary WS frames, never base64 in JSON (base64 is 33% bigger and costs a parse).

### Capture

12. **Never navigate on web.** One long-lived page per pool slot. `render` swaps the component in React state, then two `requestAnimationFrame`s plus `document.fonts.ready` (instant once loaded) mark it settled.
13. **CDP fast path:** `Page.captureScreenshot { clip, optimizeForSpeed: true, captureBeyondViewport: false }`.
14. **Prewarm** after `listen`: make sure the pinned headless shell is cached, launch it, load the client into the page pool, and set up `adb reverse`, all in the background, so the first shot isn't a cold start (~500 ms saved).
15. **Raw native frames, then crop, then encode the small crop.**
   - `simctl io screenshot --type=bmp` and `adb exec-out screencap` (no `-p`) return uncompressed pixels.
   - That skips decoding a ~3 MP full-screen PNG (~30 ms) before cropping.
   - Only the cropped component is PNG-encoded.
16. **Fast PNG encode:** deflate level 1–3. Files are a little bigger and encoding is 3–5× faster. Agents don't care about bytes on disk.
17. **Cap the long edge by default** (`maxEdge: 1568`, overridable). Vision models downscale beyond that anyway. Fewer pixels means faster capture, crop, encode and agent read, and fewer image tokens.

### Web runner

The goal is one lean browser with the same version and the same flags on every machine, kept alive for the life of the server and hot-reloaded, never relaunched.

- **Binary: `chrome-headless-shell`**, the standalone headless build from Chrome for Testing.
  - It has no browser UI, sync, extensions or updater: about a quarter of the size of full Chrome or a Playwright Chromium, and it starts faster.
  - Its version is pinned in `@motus-kit/case` (`browser.json`: version + sha256 per platform), so shots match across machines and CI.
  - Bumping the pin is a deliberate commit.
- **Why not the others:**
  - Playwright and Puppeteer: heavy installs, a browser per library version, a driver layer we don't need.
  - System Chrome: its version drifts, so pixels drift.
  - Lightpanda and similar: no real rendering or screenshots.
  - WebKit: no lean standalone build.
- **Install and cache:**
  - The browser is downloaded once into a global cache (`~/.cache/case/browsers/<version>/`), shared by every project and checksum-verified.
  - There's no postinstall script: pnpm blocks those by default and they slow installs. The download happens on the first `case start`, in the background during prewarm, or ahead of time with `case doctor --install` (for CI images).
  - `browser: "system"` in the config is an escape hatch, with a warning that pixels may differ.
- **Transport:** CDP over `--remote-debugging-pipe` (fd 3/4 via `Bun.spawn`). That means no port, no WS handshake, and no other local process can attach. WS is the fallback.
- **Fixed flags for deterministic, unthrottled pages:**
  - `--force-device-scale-factor`, `--force-color-profile=srgb`, `--font-render-hinting=none`
  - `--disable-lcd-text`, `--hide-scrollbars`, `--mute-audio`
  - `--disable-background-timer-throttling`, `--disable-renderer-backgrounding`, `--disable-backgrounding-occluded-windows`: without these, idle pool pages get throttled and the first render is slow.
  - `--no-first-run`, `--disable-extensions`, `--disable-sync`
- **Warm profile:** `--user-data-dir=.case/browser-profile` persists across restarts, keeping the HTTP, font and shader caches warm.
- **Process lifecycle:**
  - One browser process per server, with a pool of K pages (default 4).
  - Pages load the client once and never navigate after that.
  - A crashed page is recreated in the background. A crashed browser is relaunched and the in-flight shot retried once.
- **Hot reload in the runner:**
  - The page subscribes to Bun's dev-server HMR, so a code edit swaps modules in place and the page reports `client.reloaded{rev}`.
  - Props arrive over RPC and re-render in place.
  - If HMR can't apply a change, the page does a full reload (~100 ms), says `client.hello` again with the new rev, and the freshness barrier still holds.
- **Fonts:** Mac and Linux CI have different system fonts. The docs recommend loading web fonts through `web.provider`, and `case doctor` warns when a doc falls back to a system font.

### Client

18. **Web: Bun's dev server with HMR** (HTML routes, `development: { hmr: true }`), so case never runs a full `Bun.build` per change. Docs are lazy `import()` per doc, so a large repo loads instantly. `case build` alone does the full production build.
19. **RN registry with lazy requires.** `.case/registry.ts` maps id → `() => require(...)`, so Metro evaluates a doc only when it's rendered. The file is rewritten only when a doc is added or removed, never on edits, which avoids full reloads. Fast Refresh covers the rest.
20. **Native registry is codegen, not reflection.** Lookup is O(1) and nothing is scanned at app start.
21. **Props update in place.** A props-only change re-renders the mounted component, with no remount when the doc id is the same.

### CLI

22. **Thin entry.** The CLI path reads `.case/server.json`, sends one request over the unix socket and prints. Server modules load only in `case start`. Target is < 15 ms from process start to request sent.
23. **Auto-start.** If no server is running, `case shot` starts one and waits for it, so an agent never needs a separate start step.
24. **Timings in JSON.** Every shot reports `timing {wait, render, settle, capture, crop, encode}`, so slow stages show up and agents can report them.
25. **Bench in CI.** `pnpm bench` runs the example docs against the budgets below and fails the build on a regression.

## Budgets

Warm and end to end, from `case shot X` to the JSON on stdout:

| Path | Budget |
|---|---|
| Cache hit | < 20 ms |
| `case inspect`, warm (cached by hash) | < 30 ms |
| `case inspect`, first TSX call (tsgo loads the project) | < 1.5 s on a mid-size app |
| Web, single shot | < 80 ms |
| Web, 100 shots (4 pages) | < 2 s |
| Native, client-side snapshot | < 100 ms |
| Native, `simctl` / `adb` | < 450 ms |
| File save → HMR applied → shot (web) | < 150 ms |

- Cold start to listening: < 100 ms. Prewarm continues in the background.
- `.doc` props save → client re-render: < 20 ms.
- Idle RSS: < 50 MB server, excluding Chrome.
- Runtime npm deps: 0 (tsgo is an optional peer).

## Review log

Changes from the critical pass against [VISION.md](../VISION.md):

- **The component never reaches the server.** The old `$ref` was dropped: clients import doc files themselves. Only package imports are stubbed now, so fixtures and helpers in docs work.
- **Shared doc ids across platforms**, so one id gives every platform's version of a component.
- **Cache keyed by client rev.** A cache on props alone would serve stale shots after a code change. The key now includes the client's code rev.
- **`render` waits for settle** (fonts, images, frames) with a timeout. Shots captured mid-load were the main flakiness risk.
- **Free port by default** (`port: 0` + `.case/server.json`). Two projects no longer clash on 4400.
- **Local-only + Origin check** on `/rpc`. Otherwise any web page could drive the server. Android connects via `adb reverse`.
- **Several clients per target** are addressed with `--client <id>` (for example two simulators).
- **Drift check** between scanned native docs and the compiled app, because a native doc lives in two places (source and binary).
- **Accept `case.config.ts`** too: the config no longer needs JSX.

## Open

- Native capture, the biggest perf lever left. Recommendation: server-side for web, client-side `snapshot` for native, with `simctl`/`adb` as a fallback for docs that need system chrome. `simctl`/`adb` grab the whole screen. That includes the dev menu, toasts, the keyboard and notification banners, and costs ~300 ms per shot. Client-side snapshots (`ImageRenderer`, `drawToBitmap`, RN view-shot) would be exact and ~10× faster, but they change the server-side capture decision.
