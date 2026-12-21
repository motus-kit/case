# case: plan

Config-driven component showcase: one Bun server, a first-class CLI, and thin clients for React (web), React Native, Swift and Kotlin. The server never renders. Clients render, and the server captures and stores screenshots. Why and principles: [VISION.md](../../VISION.md).

## Decisions

| Area               | Choice                                                                                                                  | Why                                                                                                                     |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Runtime            | Bun for server + CLI, shipped as a prebuilt `bun build --compile` binary                                                | Native TSX, `Bun.serve`, `Bun.Glob`, `Bun.build`, zlib. Users don't need Bun at all                                     |
| Host OS            | macOS (arm64, x64) and Linux (x64, arm64). Windows later                                                                | Unix socket, `simctl`. Linux covers CI                                                                                  |
| Repo tooling       | pnpm workspaces (`pnpm-workspace.yaml`, `workspace:*` links); Bun runs, tests and compiles                              | Strict, non-hoisted `node_modules` catch undeclared deps in each package, which is what lets "minimal deps" be enforced |
| Interface          | JSON-RPC 2.0, one contract typed in TS, generated for Swift/Kotlin                                                      | One obvious surface for CLI, clients and agents                                                                         |
| Doc files          | `.doc.tsx` (React/RN), `.doc.swift`, `.doc.kt`, matched by a user regex                                                 | Idiomatic per platform                                                                                                  |
| Native doc parsing | Hand-written scanner over a constrained literal shape                                                                   | No Swift/Kotlin toolchain at runtime                                                                                    |
| Prop types         | tsgo (`@typescript/native-preview`, optional peer), with the user's `typescript` as fallback. Lazy, in a worker, cached | Only a type checker resolves imported `Props`. Kept off the hot path                                                    |
| Bundling           | User's toolchain. case builds only the web client                                                                       | No Metro/Xcode/Gradle ownership                                                                                         |
| Capture            | Server side, direct: CDP (web), `simctl` (iOS), `adb` (Android). Client-side `snapshot` is in the contract as an option | Persistent connections, no vendored CLIs                                                                                |
| Web runner         | Pinned `chrome-headless-shell` (Chrome for Testing), our own ~150-line CDP client. No Playwright or Puppeteer           | Lean, the same pixels on every machine                                                                                  |
| Hot reload         | Code + TSX docs through host HMR. Native doc props pushed live by the server                                            | No rebuild for a Swift/Kotlin props edit                                                                                |
| Android            | Compose only                                                                                                            |                                                                                                                         |
| Code               | Less code, plain code, checked by scripts: lint, types, tests and size budgets in one `pnpm check`                      | Small code is easier to get right, and fast checks find a failure in seconds                                            |
| Interactions       | Out of v1. A later round adds them as actions                                                                           |                                                                                                                         |

## Files

`case.config.tsx` (or `.ts`), at the project root. Every field has a default, so `defineConfig({})` works.

```tsx
import { defineConfig } from "@motus-kit/case";
export default defineConfig({
  components: "**/*.doc.{tsx,swift,kt}", // globs from this folder; a list is fine: ["src/**/*.doc.tsx", "../../packages/ui/**/*.doc.tsx"]
  docs: "docs/**/*.md", // Markdown pages in the viewer's sidebar; default none
  ignore: ["node_modules", ".git", "build", "dist", "Pods", "DerivedData", ".gradle", ".case"], // + .gitignore
  out: ".case",
  web: { provider: ({ children }) => <Theme>{children}</Theme> }, // optional: theme, query client, etc. Or a file path.
  reactNative: { provider: "./src/Providers.tsx" }, // the same, for React Native docs
});
```
The config describes the project only. Server settings (port, idle times, browser) are `casekit start` flags.
There are no `targets` or `viewport` options:

- Clients identify themselves in `client.hello`. iOS sends its simulator UDID (set by the simulator itself, not a case setting), Android its device serial.
- Clients measure the component, and `render` returns its rect and scale.
- A fixed width is a per-doc `canvas: { width }`, which `--width` overrides.
- React Native passes its provider in code: `<CaseHost provider={...} />`.

`Button.doc.tsx`

```tsx
import { doc, action } from "@motus-kit/case";
import { Button } from "./Button";
import { longTitle } from "./fixtures";
export default doc(Button, {
  props: { title: "Save", variant: "primary", onPress: action("onPress") },
  variants: { disabled: { disabled: true }, long: { title: longTitle } },
  slots: { icon: () => <Icon name="check" /> }, // non-JSON content, rendered by the client
  canvas: { width: 390 }, // optional; default is the component's own size
  // id: "Button", platforms: ["web", "react-native"]  // optional overrides
});
```
`doc<C>()` types `props` and `slots` against `ComponentProps<C>`, so mistakes fail when the doc is written.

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

- **Doc id** is the file stem (`Button.doc.swift` → `Button`), so the same component shares an id across platforms wherever its files live. Two docs with the same stem on the same platform is an error, which names both files and suggests `id:` (TSX) or `static let id` (Swift/Kotlin).
- **Props are data.**
  - The server holds JSON, with markers for the rest: `{ $action }`, `{ $slot }`, `{ $asset }`, `{ $value }` for any other non-JSON value.
  - React clients take the real values from the doc module they imported, and the server sends only overrides (`casekit set`).
  - Native clients receive the full scanned props JSON, so a props edit in a `.doc.swift`/`.doc.kt` shows up without a rebuild.
- **React platforms:** inferred from the doc's nearest `package.json`, so monorepo packages differ (`react-native` → RN, `react-dom` → web, both → both). A doc can override with `platforms`. A web client never receives an RN-only doc unless `react-native-web` is installed.

## Server

1. **Discovery**: `Bun.Glob` over `roots`, minus `ignore` and `.gitignore`, filtered by `match`, then recursive `fs.watch`.
   - The watcher also stamps changes to component source (`.ts/.tsx/.js/.css`, `.swift`, `.kt`) for the freshness barrier.
   - A doc change re-reads that one file and pushes `docs.changed`.
2. **TSX doc eval**: bundle the doc in memory with `Bun.build` (CJS, stub plugin) and evaluate it inside a Worker. Runtime `Bun.plugin` fails the spike, see `docs/design/spikes/compiled-plugin.md`:
   - Relative `.ts/.js/.mjs/.json` load for real, so fixtures work.
   - Relative `.tsx/.jsx` (components), bare packages and assets (`.png`, `.svg`, `.css`, …) are stubbed. The component tree is never loaded, which keeps eval ~1 ms even when a doc imports a design-system barrel.
   - The stub is a callable, self-returning Proxy, with traps for `then` (returns `undefined`, so `await` never hangs), `Symbol.iterator` (empty), `Symbol.toPrimitive` and `toJSON`.
   - Assets become `{ $asset: path }`. Slot functions are never called.
   - There is a 200 ms eval timeout per file. On timeout the doc is listed with an error, not dropped.
3. **Swift/Kotlin scan**: a tokenizer for `Props` fields (literals, enums, optionals, arrays, nested `Codable` structs from the same file), `variants`, `static let id`, and `///` / KDoc comments. Anything else is an error that names the file and line.
4. **Schema check (native)**:
   - `client.hello` carries each compiled doc's id and a hash of its `Props` schema (field names + types, canonical JSON).
   - A mismatch with the scanned source means the app needs a rebuild. It shows in `casekit status`, and `render` on that doc returns error `-32006` with "rebuild the app".
   - Defaults are not compared, because the server pushes them.
5. **Schema / inspect**: builds each doc's interface for `casekit inspect`, `ls --props` and `props.set` validation. It starts lazily and caches in `.case/cache/` by file hash.
   - **TSX:** tsgo resolves the props type of the doc's component. Per prop that gives the name, type (with union literals expanded), whether it's required, the default (from the component's parameter destructuring or the doc's `props`), the JSDoc description and `@deprecated`.
   - **Swift/Kotlin:** the scanner reads field types, defaults, comments, and the cases of enums declared in scanned files.
   - **Per doc:** id, source paths (doc + component + line), platforms present, variants with their props, slots, canvas, and the latest shot per target.
   - **Parity:** when an id has several platforms, it lists props missing, renamed or of a different type between them.
6. **Transport**: `Bun.serve`, JSON-RPC only.
   - CLI: unix socket `.case/rpc.sock`. No port, no TCP overhead, and file permissions act as auth.
   - Clients and agents: TCP on `127.0.0.1:<port>`.
   - `port: "auto"` is `41000 + hash(project root) % 1000`, so it is stable across restarts. A clash is retried on the next port and written to `.case/server.json`.
   - Clients find the server, in order:
     - an explicit `url` passed in code (`<CaseHost url=… />`, `CaseHost(url:)`, `CaseHost(url = …)`)
     - RN: the URL in `.case/registry.ts`, written by the running server, so it always has the real port
     - Swift/Kotlin: the auto port, computed at build time from the root config
   - case reads no environment variables. An app that wants one reads its own and passes it as `url`, e.g. `url={process.env.EXPO_PUBLIC_CASE_URL}`.
   - Clients reconnect with backoff (100 ms → 2 s), so the app can start before the server.
   - Browser requests from another origin are rejected (`Origin` check). Requests with no `Origin` (CLI, curl, agents) are allowed.
   - Android reaches the server via `adb reverse tcp:<port>`, which case sets up when it sees a device.
7. **Capture**:
   - Web: CDP `Page.captureScreenshot` with a clip from `rect`, over the held pipe to the pinned headless shell (see [Web runner](#web-runner)).
   - iOS: `xcrun simctl io <udid> screenshot --type=bmp -`, cropped to `rect × scale`.
   - Android: `adb -s <serial> exec-out screencap` (raw), cropped the same way.
   - The crop and PNG encode are our own code (`Bun.deflateSync`, ~150 lines).
   - The queue is per device: serial per device, parallel across devices, FIFO across callers.
8. **Output**: `.case/shots/<id>/<target>/<variant>.png`, the first of each copied to `.case/baseline/` (committed; a later shot that differs gets a diff until accepted), and `.case/cache/shots.json` (id, variant, props hash, overrides, target, client, rev, size, time, sha). Shots are cached by key, see [Performance](#performance). `.case/` writes its own `.gitignore` that keeps only `baseline/`.
9. **Daemon**:
   - `.case/server.json` holds pid, port, socket and version. One server per project.
   - Any CLI command starts the server if it isn't running.
   - The server shuts down after `--idle-server` with no RPC and no connected client. The browser closes after `--idle-browser` and relaunches in ~150 ms on demand.
   - When the CLI and server versions differ, the CLI restarts the server.
10. **Overrides**: `casekit set` overrides live in server memory per doc + variant until `casekit set <doc> --reset`, a server stop, or a doc file change. Every shot reports `overrides: true|false`.
11. **Logging**: the server logs everything it does, whoever asked (CLI, agent, client, watcher).
    - **Start banner:** plain `key value` lines, the same on a TTY and in a file:

      ```
      case 0.1.0 root ~/app config case.config.tsx
      listen http://127.0.0.1:41377 sock .case/rpc.sock
      docs 42 web 30 react-native 8 ios 4
      browser chrome-headless-shell 131.0 cached
      ready 84ms
      ```
    - **Events, one line each:**
      - docs: added, changed (with which props changed), removed, eval errors with file and line
      - hot reload: source change stamped, `client.reloaded` per client with rev and time since the save, HMR fallback to page reload, schema stale (rebuild needed)
      - clients: connect (target, device, protocol), disconnect, reconnect
      - actions: every RPC call with method, args summary, duration and result or error code, e.g. `shot Button:disabled web 62 ms → .case/shots/Button/web/disabled.png` or `cache hit`
      - `casekit set` / `--reset`, `show`, `stop`
      - capture: browser launch, page crash and recovery, `adb reverse`, device queue waits
      - lifecycle: idle shutdown countdown, version restart, stale `server.json` cleanup
      - client output: `client.log` and `client.action` are printed under the client's tag
    - **Format:** `HH:MM:SS.mmm <verb> <fields…> [r<req>]`, the same line grammar as CLI output (see [Output](#output-agent-first)), so a log line and a CLI line about one shot read the same:

      ```
      12:03:04.101 change src/Button.tsx → web react-native
      12:03:04.139 reload web-1 rev 7 38ms after save
      12:03:04.201 shot web Button:disabled .case/shots/Button/web/disabled.png 128x44 62ms r42
      12:03:05.010 error web Card -32007 TypeError: Cannot read properties of undefined (reading 'title') at src/Card.tsx:14:7 r43
      12:03:09.400 connect ios-1 ios iPhone 17 protocol 1
      ```

      - Repeats within 1 s collapse to one line with `×N`.
      - Colour only on a TTY, never in `.case/server.log`.
      - `--log json` writes NDJSON with the same fields. `--log-level error|warn|info|debug` (default `info`; `debug` adds RPC payloads and per-step timings).
    - **Where:** stdout in the foreground. Detached (or auto-started), the same lines go to `.case/server.log`, capped at 5 MB with one rotation. `casekit logs` reads it from any terminal: the last 50 lines by default, filtered by `--since 5m`, `--level warn`, `--grep text` or `--req r42`, followed with `-f`.
    - **Cost:** lines are buffered and written off the request path, never per frame, so logging never shows up in the budgets.

## Interface (JSON-RPC 2.0)

One contract and one wire format:

- **Clients:** WS `/rpc`, with calls in both directions on the same socket.
- **CLI:** the unix socket. **Agents:** POST `/rpc`. Every CLI command is one RPC call.

The contract lives once in `packages/core/contract.ts`. It uses a tiny type builder (`t.string()`, `t.object()`, `t.enum()`, ~100 lines, zero deps). From it come:

- TS types, by inference
- runtime validation of every incoming call
- generated `CaseRPC.swift` (Codable) and `CaseRPC.kt` (@Serializable)

The native files are checked in. CI fails if they are stale.

```ts
export const contract = {
  protocol: 1,
  server: {
    // called by CLI + agents + clients
    "server.status": fn(t.void, Status), // clients, schema warnings, version, queue
    "server.stop": fn(t.void, t.void),
    "config.get": fn(t.void, Config),
    "docs.list": fn({ target: t.opt(Target), props: t.opt(t.bool), grep: t.opt(t.string) }, t.array(DocInfo)),
    "docs.inspect": fn({ id: t.string, platform: t.opt(Platform) }, DocInterface),
    "docs.tree": fn({ ref: DocRef, client: t.opt(ClientSel), depth: t.opt(t.int) }, ElementNode), // later
    "docs.show": fn({ ref: DocRef, client: t.opt(ClientSel) }, t.void),
    "props.set": fn({ ref: DocRef, props: t.opt(t.record(Json)), reset: t.opt(t.bool) }, t.void),
    "shot.capture": fn(
      {
        refs: t.array(DocRef),
        clients: t.array(ClientSel),
        width: t.opt(t.number),
        maxEdge: t.opt(t.number),
        fresh: t.opt(t.bool),
      },
      t.array(Shot),
    ),
    "client.hello": fn(
      { target: Target, device: t.opt(t.string), rev: t.string, docs: t.array(DocStamp), protocol: t.int },
      { id: t.string },
    ),
    "client.action": note({ ref: DocRef, name: t.string, args: t.array(Json) }),
    "client.log": note({ level: LogLevel, msg: t.string }),
    "client.reloaded": note({ rev: t.string }), // code applied (HMR / Fast Refresh)
  },
  client: {
    // called by server on a connected client
    render: fn(
      { ref: DocRef, props: t.opt(t.record(Json)), width: t.opt(t.number) },
      { rect: Rect, scale: t.number, rev: t.string, error: t.opt(RenderError) },
    ),
    snapshot: fn({ rect: Rect, maxEdge: t.number }, Bin), // only if native capture goes client-side
    tree: fn({ depth: t.opt(t.int) }, ElementNode), // later
    "docs.changed": note({ ids: t.array(t.string), props: t.opt(t.record(Json)) }),
  },
};
```

Notes:

- **Types:**
  - `Target` is `web | react-native | ios | android`.
  - `DocRef` is `{ id, variant? }`, written `Button:disabled` on the CLI.
  - `ClientSel` is a target, a client id, or `all`. A target picks every connected client of that target (for example two simulators).
- **`render` settles before it resolves:**
  - web: two rAF + `document.fonts.ready` + image decode
  - native: two frames after layout + pending image loads
  - The timeout is 5 s, giving `-32003`.
  - The viewer previews in `./frame.html` iframes over postMessage; capture pages load the same file as `?capture=<page>` over WS `/rpc`.
- **Binary:** a result typed `Bin` arrives as one binary WS frame: a 4-byte request id, then the payload. The JSON result is `{ $bin: <id> }`, so there is no base64.
- **`note()`** is a JSON-RPC notification, with no `id` and no reply.
- **Error codes:**
  - `-32001`: no client for the target
  - `-32002`: doc not found
  - `-32003`: render timeout
  - `-32004`: protocol mismatch (rejected at hello)
  - `-32005`: client not fresh (code changed, reload not seen)
  - `-32006`: native schema stale, rebuild the app
  - `-32007`: render threw (detail in `error`)
  - `-32008`: ambiguous doc name, more than one matches
  - `-32009`: capture failed (browser exited, screenshot failed)
  - `-32010`: cancelled, the caller went away; shots not started are dropped
- **Batch results:** `shot.capture` returns a result per (ref × client). One failing ref doesn't fail the batch: the shot carries its own `error`.
- **Peer:** each language gets one ~80-line `Peer` for id correlation, timeouts, a method table, validation and binary frames.

## CLI (`case`)

Every command takes `--json`. The same binary is the server. Output rules: [Output](#output-agent-first).

```
casekit skill [claude github opencode]                # adds or updates skills/case/SKILL.md in .claude, .github, .opencode
casekit init [--provider]    # config stub, .gitignore entry, provider stub; never prompts
casekit start [--detach] [--port n|auto] [--config path] [--out dir]
           [--idle-server 30m] [--idle-browser 5m] [--browser pinned|system|<path>]
           [--log text|json] [--log-level info]
casekit logs [-f] [--json] [--since 5m] [--level l] [--grep text] [--req id]  # server log
casekit stop        casekit status
casekit ls [--props] [--target] [--grep <text>]       # find docs by id, prop name or description
casekit config
casekit inspect [<id>] [--md] [--platform web|react-native|ios|android]  # interface, defaults, variants, sources, parity; --md as Markdown
case tree <id>[:variant] [--target] [--depth n]    # later: rendered element tree
casekit set <id>[:variant] key=value… | --reset       # ad-hoc props, in memory only
casekit shot [<id>[:variant]…|--all] [--target ios|web|android|react-native|all] [--width n]
          [--max-edge n] [--capture device|client] [--no-fresh] [--verbose] [--fields path,size]
casekit open [<id>[:variant]]                         # show it in the open viewer, else open your browser
casekit build [--out dist]                            # static web showcase, no server; web docs only for now
casekit --help --json                                 # every command, flag, output and exit code
casekit doctor [--install]                            # browser/simctl/adb/tsgo, fonts; --install fetches the browser
```

**Settings:** flag > `case.config` > default. No environment variables. Every `casekit start` flag maps to a config field, so a one-off run needs no config edit, and a script or CI job states everything on one line. Other commands find the server by walking up from the cwd to `.case/server.json`, or take `--config path`. An auto-start uses the config and defaults only; pass flags by running `casekit start` yourself.

**Exit codes:**

| Code | Meaning                            |
| ---- | ---------------------------------- |
| 0    | ok                                 |
| 1    | internal error                     |
| 2    | usage                              |
| 3    | no client for any requested target |
| 4    | at least one render error          |
| 5    | not fresh or schema stale          |

A partial `--target all` (some targets connected) still exits 0. The missing targets appear in the JSON as `skipped`.

### Output (agent first)

An agent reads every byte case prints, and pays for it in tokens and in turns. The output should answer the question in one read and say what to do next when something is wrong.

**Rules (CLI output and server log alike):**

1. **stdout is the answer, stderr is everything else.** Progress (browser download, waiting for a client or HMR) and warnings go to stderr. Spinners and progress bars only on a TTY. Piped or captured output never has ANSI codes; `--no-color` forces it off on a TTY.
2. **One line per item, verb first.** Each line starts with a fixed word from a small set, so an agent can grep or split on spaces:
   `ready running stopped` · `shot same cached skip error` · `set reset show` · `doc change reload connect disconnect stale` · `warn`
3. **Units are fixed.** Paths are relative to the project root. Sizes are `WxH`. Durations are `ms`. Times in text are local `HH:MM:SS`; in JSON, ISO 8601.
4. **Errors are self-contained.** `error <target> <ref> <code> <message> at <first user frame>`, then one `hint:` line with the exact next command. The user frame skips `node_modules` and case's own frames. The full stack is in `--json` and in the log under the request id.
5. **Every result names its request** (`r42`). `casekit logs --req r42` gives the detail, so a terse first answer is never a dead end.
6. **`--json` is the RPC result, unchanged.** No separate CLI shape. One compact document per command (lists are arrays). Keys are stable and documented by the contract; empty and default-valued fields are omitted.
7. **Deterministic order:** id, then variant, then target. Two identical runs print identical text (except durations).
8. **Idempotent and quiet.** Repeating a command is never an error: `start` on a running server prints `running`, `stop` on a stopped one prints `stopped` (exit 0). No banners on commands other than `start`, no tips, no update nags, no telemetry.
9. **Short values.** Text output elides values over 80 chars with `…`. `--json` is always complete.
10. **Help is short.** `casekit help` fits in 30 lines. `casekit help <cmd>` gives flags and one example. `casekit skill` installs the agent skill, kept in `packages/cli/skills/case/SKILL.md`: one copy per tool the repo uses, text outside its marks kept.
11. **Batches print what changed.** A batch prints only `shot`, `error` and `skip` lines, then one summary: `summary 3 shot 0 error 97 cached 1.2s r50`. Nothing changed across 100 docs is one line. `--verbose` lists every result.
12. **Pick the fields.** `--fields path` (or `id,path,size`) prints just those, space separated, one result per line, for piping. It works in text and `--json`.
13. **Results stream.** In text mode each line prints as its shot finishes, so an agent or a person sees the first result at first-shot latency, not batch latency. `--json` prints once at the end, as one document.

### CLI design

The CLI is the product's main surface, so it follows the server's rules: tiny, fast and dependency-free.

- **Zero runtime deps.**
  - Our own arg parser (~80 lines): `--flag value`, `--flag=value`, `--no-flag`, repeated flags, `--` end of flags. Unknown flags fail with exit 2 and one line: `error unknown flag --taget  hint: --target`.
  - Colour from a handful of ANSI constants, used only on a TTY. No chalk, ora, commander, yargs, inquirer.
  - It's the same compiled binary as the server, so there's nothing to install or resolve at run time.
- **Never interactive.** No prompts, no "are you sure", no pagers. Everything is a flag, and `casekit init` takes `--provider` instead of asking. Agents can't answer prompts, and people can re-run a line.
- **Thin and lazy.** The entry parses argv, reads `.case/server.json`, sends one RPC over the unix socket and prints. Each command's formatter is a lazy import, and server modules load only for `casekit start`. The CLI never loads the config or user code itself: the server already has them.
- **One process, many refs.** `casekit shot Button Card Toast`, globs (`casekit shot 'Button*'`, `casekit shot 'forms/*'` by path) and `casekit shot -` (refs from stdin, one per line) all go in one RPC, so an agent never spawns a process per doc.
- **Refs are short.** `Button:disabled`, globs, or `--all`. A unique prefix works for ids (`But` → `Button`). An ambiguous one is exit 2 with the candidates in one line.
- **Formats, by cost:**

  | Format                               | When                                          | Cost                                          |
  | ------------------------------------ | --------------------------------------------- | --------------------------------------------- |
  | text (default)                       | agents and people                             | one short line per result, batches summarised |
  | `--fields …`                         | piping, scripts, the cheapest read for agents | just the values asked for                     |
  | `--json`                             | parsing, full detail                          | one compact document, defaults omitted        |
  | `--log json` / `casekit logs --json` | log tooling                                   | NDJSON                                        |

  The default is already the cheapest useful read. JSON is for when the agent needs a field the text leaves out.
- **Budgets for output size** (checked by the golden tests):
  - `casekit shot --all` on 100 docs with nothing changed: 1 line.
  - `casekit shot X`: 1 line, < 120 chars on success.
  - `casekit inspect X`: about one line per prop, plus 4.
  - Any error: at most 2 lines in text mode.

**What each command prints (text mode):**

```
$ casekit start --detach
ready http://127.0.0.1:41377 docs 42 84ms
$ casekit start --detach
running http://127.0.0.1:41377 pid 4812 up 12m

$ casekit status
case 0.1.0 http://127.0.0.1:41377 up 12m
client web-1..4 web
client rn-1 react-native iPhone 17 Pro rev 12
client ios-1 ios iPhone 17 rev a3f
stale ios Button  hint: rebuild the iOS app

$ casekit ls
Button web react-native ios variants default disabled long
Card web variants default
$ casekit ls --grep onPress
Button onPress?: () => void
IconButton onPress: () => void

$ casekit shot Button --target all
shot web Button .case/shots/Button/web/default.png 128x44 62ms r42
same react-native Button .case/shots/Button/react-native/default.png 132x48 210ms r42
skip ios Button no client
$ casekit shot Card
error web Card -32007 TypeError: Cannot read properties of undefined (reading 'title') at src/Card.tsx:14:7 r43
hint: fix src/Card.tsx, then casekit shot Card; full stack: casekit logs --req r43
$ casekit shot Button:disabled
error web Button:disabled -32005 not fresh: src/Button.tsx saved 2.0s ago, no reload from web-1 r44
hint: check the dev server log (casekit logs --since 1m), or casekit shot --no-fresh

$ casekit set Button title="Delete all"
set Button title="Delete all"
$ casekit set Button --reset
reset Button
$ casekit stop
stopped pid 4812 up 12m
```

- `shot` means a new image that differs from the last one, `same` means it was captured again and matched, `cached` means no capture was needed. In a batch only `shot`, `error` and `skip` lines print, then a summary line; `--verbose` prints every line. A single ref always prints its line.
- `casekit inspect` keeps its own compact block below, the one multi-line text output.

### Inspect

`casekit inspect` lets an agent learn a component's interface without opening its source.

By default it prints a compact, TS-like summary, which costs few tokens:

```
Button  web · react-native · ios
  src/components/Button.tsx:12   src/components/Button.doc.tsx   ios/CaseDocs/Button.doc.swift
  title: string                            = "Save"     Label text
  variant?: "primary" | "ghost" | "danger" = "primary"
  disabled?: boolean                       = false
  onPress?: () => void                     action
  icon?: ReactNode                         slot
  @deprecated size?: "s" | "m"                          Use density
  variants: disabled { disabled: true } · long { title: "Save all…" }
  parity: ios missing `variant: "danger"`; ios `enabled` ↔ web `disabled`
  shots: .case/shots/Button/web/default.png (2m ago)
```

- `--json` gives the full `DocInterface` shape.
- `ls --grep` searches ids, prop names and descriptions. For example, `casekit ls --grep onPress` finds every pressable.
- **Later:** `case tree` asks a connected client for the rendered tree, giving per node the component/element name, props in effect, layout rect, accessibility role/label, and text. Clients get it from:
  - web: the React fiber tree and the DOM
  - RN: the fiber tree and `measure`
  - SwiftUI: the accessibility tree
  - Compose: the semantics tree

## Clients

- **web** (`@motus-kit/case-web`):
  - **Capture mode:** headless pages show just the component, with no UI chrome.
  - **Viewer mode** (`casekit open`): a minimal human UI with the doc list, a variant grid and a props JSON editor that calls `props.set`. It's the same bundle with a different route. No status, stats or log pages: those belong to the CLI.
  - **Theme:** every case client's own UI has light, dark and system modes (system by default), remembered per client. The preview follows the same mode.
  - **Static build** (`casekit build`): the viewer, prebuilt with every doc and variant and no server. Props editing is local.
  - **Later:** alias `react-native` → `react-native-web`, when installed, so RN docs appear on web.
- **React Native** (`@motus-kit/case-react-native`):
  - `<CaseHost />` is a screen the user mounts, for example an Expo Router `app/case.tsx` in dev builds only.
  - `withCase(metroConfig)` adds the case registry to `watchFolders` and resolves `@motus-kit/case/registry`. This works in monorepos where `.case/` sits outside the Metro root.
  - The server writes `.case/registry.ts` (`id → () => require(...)`, plus the server URL).
- **Swift** (`CaseKit`, SwiftPM):
  - `CaseHost()` is a SwiftUI view.
  - A build-tool plugin (`XcodeProjectPlugin` for app targets) generates the registry and URL from the `.doc.swift` files in the target.
  - Expo/CNG apps: put the docs in a local Swift package or an Expo module, because `ios/` is regenerated.
- **Kotlin** (`case-android`, Gradle): a `CaseHost()` composable. A KSP processor builds the registry from `@CaseDoc`.
- **Every client** renders on a neutral canvas with motion off, settles, measures, and returns `rect`. It reconnects with backoff.
- **Finding the server URL:** the RN registry, the Swift plugin and the KSP processor all walk up from their sources to the nearest `case.config.*`. They compute the same auto port from that root, so no URL is configured by hand. To use another port, pass it to `casekit start --port` and give the app the same `url` in code. Where that value comes from (a constant, the app's own env, a build setting) is the app's choice.

## Example flows

Three flows, from simplest to most spread out. Nothing here launches or builds an app for the user: case serves, the user runs their own apps.

### 1. Web only

A React web app with `Button.doc.tsx` next to `Button.tsx`.

```sh
npm i -D @motus-kit/case && npm i @motus-kit/case-web
casekit init                      # case.config.tsx (--provider adds one inline), .case/ in .gitignore
casekit shot Button --json        # no start step needed
```

1. `casekit shot` finds no `.case/server.json`, so it starts the server detached and waits for it to listen (< 100 ms).
2. The server scans the docs and builds. The first shot launches the browser: it downloads the pinned headless shell on first use (once per machine) and loads 4 capture pages.
3. Each page says `client.hello { target: "web" }`. The server sends `render` for `Button`, crops and encodes the shot.
4. The CLI prints the JSON and exits. Without `--json` it is one line: `shot web Button .case/shots/Button/web/default.png 128x44 62ms r1`.
```json
[
  {
    "ref": "Button",
    "target": "web",
    "client": "web-1",
    "path": ".case/shots/Button/web/default.png",
    "size": [128, 44],
    "changed": true,
    "req": "r1",
    "timing": { "wait": 0, "render": 9, "settle": 18, "capture": 21, "crop": 1, "encode": 3 }
  }
]
```
Then the loop:

```sh
casekit inspect Button                # props, defaults, variants
# edit Button.tsx
casekit shot Button:disabled          # waits for HMR (client.reloaded), then shoots
casekit set Button title="Delete all" && casekit shot Button
casekit open                          # viewer in your own browser, live props editor
```
The server stops by itself after `--idle-server` with no calls and no clients.

### 2. One project, all three clients

One repo holding a web app, an Expo app and a SwiftUI app, with one `case.config.tsx` at the root:

```
case.config.tsx
web/src/Button.tsx        web/src/Button.doc.tsx
mobile/src/Button.tsx     mobile/src/Button.doc.tsx
ios/CaseDocs/Button.doc.swift
```
```sh
casekit start                         # foreground, logs in this terminal; web clients come up headless
cd mobile && npx expo run:ios      # dev build; open the app's /case route → CaseHost connects
open ios/App.xcodeproj             # run the app in a second simulator; CaseHost() connects
casekit status
```
```
case 0.1.0 http://127.0.0.1:41377 up 3m
client web-1..4 web
client rn-1 react-native iPhone 17 Pro rev 12
client ios-1 ios iPhone 17 rev a3f
```
```sh
casekit shot Button --target all      # web, RN and iOS in parallel, one result each
casekit inspect Button                # parity across the three
```

- A Swift `Props` edit in `Button.doc.swift` shows in the next iOS shot with no rebuild. A new `Props` field gives `-32006`: rebuild the app.
- A `.swift` source change blocks only iOS shots until the app is rebuilt. Web and RN still shoot.
- Two `Button.doc.tsx` files share the stem on the same platforms. Here one is web-only and one is RN-only (inferred from each folder's `package.json`), so the id is shared, not a collision.

### 3. Headless server, clients started separately

The server runs alone, in the background or on CI. Each client is started on its own, in a different terminal, package or machine-local process, and all of them join the one server.

```sh
casekit start --detach --port 41377 --idle-server off   # returns once listening; writes .case/server.json
```

- **Web:** nothing to start. The server's headless pages are the web client. `casekit open` adds a visible viewer, which is just another web client.
- **React Native:** in `mobile/`, `npx expo start` and open the dev build. The registry carries the server URL. If the app starts first it retries with backoff and connects once the server is up.
- **SwiftUI:** run the app from Xcode. The plugin baked the URL in at build time, from the root config.
- **Android (same flow):** start the emulator. The server sees the device and runs `adb reverse tcp:<port>`, so the app reaches `127.0.0.1:<port>`.

Each client can come and go. `casekit status` lists what's connected now, and `casekit shot --target all` shoots on whichever are there: missing targets are `skipped` and the exit code stays 0. If nothing for a requested target is connected, it exits 3.

A part outside the config's root (another repo) joins by passing the server's URL to its `CaseHost` (`url="http://127.0.0.1:41377"`, taken from `casekit status`). Its docs aren't scanned by this server, so it can only render docs the server knows by id.

Stop with `casekit stop`, which ends the server and browser, closes client sockets (clients go back to retrying) and removes `.case/rpc.sock` and `server.json`. A stale `server.json` whose pid is dead is cleaned up by the next command.

## Packaging

`@motus-kit/case` is the centre and the one required install: CLI + server binary, `core` (`defineConfig`, `doc`, `action`, contract, Peer), the static build and the pinned browser manifest. The bin is `case`.

| Install                                         | For                                    |
| ----------------------------------------------- | -------------------------------------- |
| `npm i -D @motus-kit/case`                      | everyone                               |
| `npm i @motus-kit/case-web`                     | web docs (peers: `react`, `react-dom`) |
| `npm i @motus-kit/case-react-native`            | RN host (peer: `react-native`)         |
| SwiftPM `github.com/motus-kit/case` (`CaseKit`) | Swift                                  |
| Gradle `com.motus-kit:case-android`             | Kotlin                                 |

- The binary comes from `bun build --compile` and is published as per-platform `optionalDependencies` (`@motus-kit/case-darwin-arm64`, …), the esbuild pattern.
  - It embeds its own Bun, so the user's Bun version (or none) doesn't matter.
  - The JS entry `@motus-kit/case` resolves and execs the right binary.
- Clients depend only on `@motus-kit/case` and their platform peers. Versions move in lockstep, and a protocol mismatch fails at `client.hello`.

## Layout

pnpm monorepo:

- The root holds `pnpm-workspace.yaml` (`packages/*`, `clients/*`, `examples/*`), a shared `tsconfig.base.json`, and the scripts `pnpm -r build`, `pnpm -r test`, `pnpm gen`, `pnpm bench` and `pnpm e2e`.
- The Swift and Kotlin clients live in the same repo but outside pnpm. The root `Package.swift` points SwiftPM at `clients/swift`.

```
packages/core     defineConfig, doc(), action(), t builder, contract, TS Peer
packages/server   discovery, eval worker, scanners, schema worker, RPC handlers, capture, png
packages/cli      commands → RPC; compiled binary; thin entry
packages/gen      contract → CaseRPC.swift / CaseRPC.kt
clients/web  clients/react-native  clients/swift  clients/kotlin
fixtures/rpc      golden JSON-RPC messages every Peer must round-trip
examples/         web, expo, swiftui, compose apps; also the e2e + bench fixtures
```

## Phases

Each phase ends with its exit check green in CI. Later phases don't start on a red earlier one.

The web client comes first, alone. Phase 0 sets up the checks. Phases 1–4 build server, CLI, web and inspect. Phase 5 is a review gate with the user. React Native, Swift and Kotlin (phases 6–9) start only after the gate passes, and they build on whatever it changes.

### 0. Guardrails

Before any feature code: the checks that keep the code small and catch failures fast. Everything after is built inside them.

- **Code rules:**
  - Plain functions and data. A class only for something with a lifecycle (Peer, browser, worker). No DI, no plugin system, no abstraction before its second use.
  - Small files: ≤ 300 lines each, one job per file.
  - Delete before adding. A change that adds code says what it couldn't reuse.
  - Strict TS: `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, no `any`, no non-null `!` outside tests.
  - Errors are values at the edges (RPC errors, CLI exit codes). Inside, throw and let one handler per boundary catch.
- **Size budgets** (`scripts/size.ts`, source lines without blanks or comments, CI fails over):

  | Package    | Budget |
  | ---------- | ------ |
  | `core`     | 900    |
  | `server`   | 3,500  |
  | `cli`      | 900    |
  | `gen`      | 500    |
  | `case-web` | 1,200  |

  Raising a budget is a deliberate commit with a reason.
- **Lint:**
  - Biome for format + lint: one fast binary, a dev dep only, one config.
  - `tsgo --noEmit` for types across the workspace (`typescript` as fallback).
  - Our own rules in `scripts/lint/` (plain scripts over the file list, ~30 lines each):
    - `no-runtime-deps`: published packages have no `dependencies` beyond `workspace:*` and declared peers.
    - `boundaries`: clients import only `core`; `server` never imports clients; `cli` imports only `core` and its own formatters.
    - `no-env`: no `process.env` / `Bun.env` outside tests and scripts. This keeps the no-env decision true.
    - `no-console`: output goes through the logger or the CLI printer, so the agent-first formats can't be bypassed.
    - `file-size`: the 300-line cap.
    - `gen-fresh`: `CaseRPC.swift` / `CaseRPC.kt` match the contract.
  - Every rule reports `file:line rule message`, one line per failure, like case's own output.
- **Tests:**
  - `bun test`, colocated `*.test.ts`, no test framework deps.
  - Unit tests for every parser and pure function: `t` builder, arg parser, config loader, Swift/Kotlin scanners, PNG encoder, cache key.
  - Golden tests (`*.golden`, updated with `pnpm test -u`): RPC fixtures, CLI text and `--json`, log lines, `inspect` output.
  - Integration: a real server in a temp dir per test file, driven through the CLI binary.
  - e2e on `examples/` and `pnpm bench` come with their phases.
  - Write the test with the code. Parsers and scanners start from a failing test.
- **One command:** `pnpm check` = format check, lint, own rules, types, sizes and unit + golden tests, in parallel.
  - Budget: < 10 s on a laptop for the whole repo. `pnpm check --changed` checks only files changed since `main`, < 3 s.
  - It prints only failures, then one summary line, so an agent can run it after every edit.
  - `pnpm test --watch` for the inner loop.
- **Deterministic and scripted.** An agent runs the same script and gets the same result, every time, on every machine.
  - **Few entry points, no flags needed:** `pnpm check` (everything), `pnpm fix` (format + autofixable lint, then check), `pnpm test -u` (update goldens), `pnpm bench`, `pnpm e2e`. Each is one script in `scripts/`, never a chain in `package.json`.
  - **Pinned tools:** exact versions for every dev dep, a committed `pnpm-lock.yaml`, installs with `--frozen-lockfile`, `packageManager` pins pnpm, `.bun-version` pins Bun, and CI reads the same files. The browser comes from the pinned manifest.
  - **Fixed inputs:** the scripts set `TZ=UTC`, `LC_ALL=C` and a fixed `COLUMNS` for every child process. Tests get time through an injected clock and randomness through a seeded source. No test touches the network: browser downloads are faked in unit tests and cached in CI.
  - **Stable output:** files are walked in sorted order, failures print sorted by file then line, and nothing but the summary line carries a duration. Two runs of `pnpm check` on the same tree print the same bytes before the summary.
  - **No flakes allowed:** no test retries. Tests run with `--randomize` and the seed is printed, so a failing order can be replayed. A test that fails once in CI is a bug to fix, not to re-run.
  - **Isolated:** each integration test gets its own temp dir and an OS-assigned port, and cleans up its server and browser. Tests run in parallel without sharing state.
  - **Idempotent:** `pnpm fix` twice gives no diff the second time. `pnpm gen` twice gives no diff.
  - **Machine output:** `pnpm check --json` gives `{ ok, failures: [{ file, line, rule, message }], summary }`, for agents that prefer to parse.
- **Hooks and CI:**
  - `.githooks/pre-commit` runs `pnpm check --changed`, set up by `git config core.hooksPath .githooks` in `pnpm install`'s `prepare`. No husky.
  - GitHub Actions on macOS and Linux: `pnpm check`, integration tests, then e2e and bench as phases add them. Cached pnpm store and browser.
- **Exit check:**
  - An empty workspace passes `pnpm check` in < 5 s.
  - A deliberately broken file trips each own-lint rule, with a one-line failure.
  - `pnpm check` run twice prints identical output before the summary. `pnpm fix` and `pnpm gen` run twice leave no diff.
  - The test suite passes 20 runs in a row with random seeds.
  - CI is green on both OSes.

### 1. Foundations

- **Scope:**
  - pnpm workspace, `tsconfig.base.json`, package skeletons inside the Phase 0 checks.
  - `core`: the `t` builder (types, validate, a JSON-schema-ish dump for gen), `contract.ts` v1, `Peer` (WS + unix socket + POST, binary frames, timeouts), `defineConfig` + loader (`.ts`/`.tsx`, defaults, path resolution).
  - `fixtures/rpc` golden messages.
- **Spikes (half a day each, with decision notes in `docs/design/spikes/`):**
  - Does `bun build --compile` load user `.tsx` and run `Bun.plugin` at runtime?
  - Can `Bun.spawn` open extra fds for `--remote-debugging-pipe`?
  - Does the tsgo API resolve `ComponentProps` from a TS program?
- **Exit check:**
  - `bun test` covers `t` validation and a Peer round-trip of every fixture.
  - The config loader handles an empty config and the full example.

### 2. Server core + CLI

- **Scope:**
  - Discovery (glob, ignore, `.gitignore`) and the watcher with debounce and change stamps.
  - The TSX eval Worker: stub plugin, Proxy traps, timeout, recycling.
  - Doc ids, collisions, React platform inference.
  - The RPC server on the socket and TCP, with the Origin check.
  - `server.json`, the auto port, the daemon (detach, auto-start, version restart, idle shutdown).
  - Overrides.
  - The CLI's thin entry and commands `init/start/stop/status/ls/config/show/set`, with `--json` and exit codes.
- **Exit check:**
  - On `examples/web`: `casekit ls --json` lists every doc with props. Editing a doc updates `ls` within 20 ms.
  - Cold `casekit status` takes < 25 ms when the server is up, and < 150 ms including auto-start.
  - Golden snapshots of every command's text and `--json` output, and of the server log lines, pass, within the output-size budgets. Piped output has no ANSI.
  - No runtime deps in `packages/cli` (`pnpm ls --prod` is empty). Bad flags and ambiguous refs exit 2 in one line.
  - A doc that imports a 500-file barrel evals in < 5 ms.

### 3. Web client + capture: **first usable cut**

- **Scope:**
  - `case-web`: capture mode, viewer mode, provider, motion kill switch, settle, error boundary.
  - `Bun.build` rebuild on change + `client.reloaded`. The build's metafile says whether a changed file is in the module graph.
  - Browser manager: pinned manifest, global cache download + sha check, pipe CDP, flags, page pool, crash recovery, idle close.
  - `shot.capture`: freshness barrier, pipelining, cache key, `changed` flag, batch summary, timings, index.
  - `casekit open`, `casekit build`, `casekit doctor --install`.
- **Exit check:**
  - Warm web shot < 80 ms. 100 shots < 2 s. Save → HMR → shot < 150 ms.
  - A component that throws returns exit 4 with the stack.
  - Two runs on macOS and Linux give a pixel-identical sha with the pinned browser and web fonts.
  - `pnpm bench` is wired into CI.

### 4. Inspect (TSX)

- **Scope:**
  - The schema worker with tsgo, falling back to `typescript`, held warm and cached by hash.
  - Defaults from destructuring, JSDoc and `@deprecated`, slots and actions.
  - `casekit inspect`, `ls --props/--grep`, and `props.set` validation (with a useful error naming the prop and the expected type).
- **Exit check:**
  - On `examples/web`, `inspect` matches a golden summary.
  - Warm < 30 ms. First call < 1.5 s on the example.

### 5. Review gate (web)

- **Scope:**
  - The user tries case on a real web project: the CLI, `casekit shot`, `casekit inspect`, `casekit open`, `casekit build`.
  - Review the doc file shape, config, CLI output (text + `--json`), viewer style and features, and the budgets measured by `pnpm bench`.
  - Agent dry run: an agent fixes a UI bug using only `case` commands, and we note friction.
  - Fold the changes back into `contract.ts`, the doc API and this plan before any native client is written, so the contract is settled while only one client depends on it.
- **Exit check:** the user signs off. Open changes are listed in the review log, and the contract version bumps if the wire format changed.

### 6. React Native

- **Scope:**
  - `case-react-native`: `CaseHost`, `withCase`, the registry writer (add/remove only), Fast Refresh → `client.reloaded`, Reanimated ReduceMotion, settle, error boundary, reconnect.
  - `simctl` capture: bmp, crop, encode.
  - Device discovery from hello (`SIMULATOR_UDID`).
  - The Expo Router example.
- **Exit check:**
  - On `examples/expo` in a dev build: `casekit shot --target react-native --all` works.
  - Editing a component waits for Fast Refresh, then shoots. The shot is < 450 ms.
  - Two simulators shoot in parallel.

### 7. Swift

- **Scope:**
  - `gen` → `CaseRPC.swift`.
  - The Swift scanner (Props, nested structs, enums, variants, id, comments).
  - Schema-hash check.
  - `CaseKit`: Peer, `CaseHost`, registry plugin (SwiftPM + Xcode), motion off, settle, error capture.
  - Props push without rebuild.
- **Exit check:**
  - On `examples/swiftui`, a props edit in `.doc.swift` appears in the next shot with no rebuild.
  - A `Props` field change returns `-32006`.
  - Every Peer passes `fixtures/rpc`.
  - Swift parity shows up in `inspect`.

### 8. Kotlin / Compose

- **Scope:**
  - `gen` → `CaseRPC.kt` and the Kotlin scanner.
  - `case-android`: Peer, `CaseHost`, KSP registry, animation scale 0, settle.
  - `adb` capture (raw, crop), automatic `adb reverse`, device discovery by serial.
- **Exit check:** same as Swift, on `examples/compose` in an emulator.

### 9. Native capture decision

- **Scope:**
  - Benchmark `simctl`/`adb` against client-side `snapshot` on the examples. Check for overlay artifacts (dev menu, keyboard, banners).
  - Pick the default and keep the other as `--capture device|client`.
- **Exit check:** the numbers are in `docs/design/spikes/native-capture.md`, and the default is set.

### 10. Release

- **Scope:**
  - Per-platform binaries in CI.
  - npm publish (core + platform binaries + clients) with provenance.
  - SwiftPM tag, Maven Central.
  - README quickstart per platform. (The agent skill is done: `casekit skill`.)
- **Exit check:**
  - A fresh project goes from install to its first web shot in < 60 s, with no Bun installed.

### Later

- `case tree` in each client.
- Actions/interactions (tap, scroll, type).
- `react-native-web` aliasing.
- Windows.

## Performance

The agent loop is: edit → `casekit shot` → read PNG → edit. Every saved millisecond counts many times over, and so does every avoided wrong or stale shot, because a bad shot costs a whole extra loop.

### Correctness that saves loops

1. **Freshness barrier.**
   - The server stamps every source change, per platform: `.ts/.tsx/.css` → web + RN, `.swift` → iOS, `.kt` → Android.
   - `shot` waits until each target client reports a rev newer than the stamp, or times out with `-32005`.
   - Native code changes need a rebuild, so the error says "rebuild".
   - `--no-fresh` skips the wait.
   - This matters most: without it, agents add `sleep 2` or get a shot of old code.
2. **Errors in the result.** Each client wraps the render in an error boundary or catch. `render` returns `error {message, stack, componentStack}`, and the shot JSON carries it. The agent sees the crash without a second call to fetch logs.
3. **No motion.** In capture mode, animations and transitions are off:
   - web: a CSS kill switch plus `prefers-reduced-motion`
   - iOS: `UIView.setAnimationsEnabled(false)` and `.transaction { $0.disablesAnimations = true }`
   - Compose: animation scale 0
   - RN: Reanimated `ReduceMotion`
     Shots come out deterministic and settle in two frames instead of waiting out a 300 ms tween.
4. **Changed flag.** Each shot returns `changed: true|false` (the PNG sha against the previous shot). An agent only looks at images that changed, and batch output drops the unchanged ones unless `--verbose`.

### Server

5. **Cached shots by key.** The key is `(id, variant, propsHash, overridesHash, client, rev, width, maxEdge)`. A hit returns the existing path in about 1 ms. It's correct because `rev` changes with code. It also makes `casekit shot --all` cheap in a loop.
6. **Listen first, scan after.** Glob and eval run after `listen`. The index persists in `.case/cache/index.json`, keyed by mtime, so a warm start does no eval. `docs.list` waits for the first scan only if it hasn't finished.
7. **Doc eval in a Worker.** It runs the bundled doc as a function, so nothing enters the module registry and memory stays flat. The worker is there for the timeout and to keep the main thread free. Stubbing `.tsx` imports keeps each eval tiny.
8. **Watch debounce at 5 ms**, coalescing an editor's atomic save (write tmp, rename) into one event.
9. **Schema worker held warm.** One persistent tsgo process, incremental, started on the first `inspect`/`--props` and never on the shot path.
10. **Pipelined batches.** While the server crops and encodes shot N, the client renders N+1. Each device is serial, all devices run in parallel, and web runs on a pool of K pages (default 4).
11. **No permessage-deflate on WS.** It's local, so compression only burns CPU. Images travel as binary frames.

### Capture

12. **Never navigate on web.** One long-lived page per pool slot. `render` swaps the component in React state.
13. **CDP fast path:** `Page.captureScreenshot { clip, optimizeForSpeed: true, captureBeyondViewport: false }`.
14. **Prewarm** after `listen`, in the background: cache the pinned browser, launch it, load the page pool, and run `adb reverse`. The first shot isn't a cold start (~500 ms saved).
15. **Raw native frames, then crop, then encode the small crop.** `simctl --type=bmp` and raw `screencap` skip decoding a ~3 MP PNG (~30 ms).
16. **Fast PNG encode:** deflate level 1–3, 3–5× faster than the default.
17. **Cap the width by default** (`maxEdge: 1568`, overridable; tall shots keep it, up to 16384 px high). Vision models downscale beyond that anyway. Fewer pixels means faster capture, crop, encode and agent read, and fewer image tokens.

### Web runner

The goal is one lean browser with the same version and the same flags on every machine, kept alive while used and hot-reloaded, never relaunched per shot.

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
  - There's no postinstall script. The download happens on the first shot, or ahead of time with `casekit doctor --install` (CI images).
  - `browser: "system"` is an escape hatch, with a warning that pixels may differ.
- **Transport:** CDP over `--remote-debugging-pipe` (fd 3/4). That means no port, no handshake, and no other local process can attach. WS is the fallback if the phase 1 spike fails.
- **Fixed flags for deterministic, unthrottled pages:**
  - `--force-device-scale-factor`, `--force-color-profile=srgb`, `--font-render-hinting=none`
  - `--disable-lcd-text`, `--hide-scrollbars`, `--mute-audio`
  - `--disable-background-timer-throttling`, `--disable-renderer-backgrounding`, `--disable-backgrounding-occluded-windows`
  - `--no-first-run`, `--disable-extensions`, `--disable-sync`
- **Warm profile:** `--user-data-dir=.case/browser-profile` persists across restarts, keeping the HTTP, font and shader caches warm.
- **Process lifecycle:**
  - One browser per server, with a pool of K pages.
  - A crashed page is recreated in the background. A crashed browser is relaunched and the in-flight shot retried once.
  - The browser closes after `--idle-browser`.
- **Hot reload in the runner:**
  - HMR swaps modules in place, and the page reports `client.reloaded{rev}`.
  - If HMR can't apply a change, the page reloads (~100 ms) and says hello again with the new rev.
- **Fonts:** Mac and Linux CI have different system fonts. Load web fonts through `web.provider`. `casekit doctor` warns when a doc falls back to a system font.

### Client

18. **Web: rebuild and swap.** `Bun.build` with splitting (a lazy `import()` per doc) runs on each source change, and pages import the new entry and re-render in place. The server owns the build, so it knows the exact module graph and rev: no grace window. Dynamic HTML imports (Bun's dev server) can't load user files from a compiled binary without generated config, and HMR doesn't say whether a change applied.
19. **RN registry with lazy requires.** Metro evaluates a doc only when it's rendered. The registry is rewritten only when a doc is added or removed, never on edits.
20. **Native registry is codegen, not reflection.** Lookup is O(1), with no scan at app start.
21. **Props update in place.** Overrides and native props pushes re-render the mounted component, with no remount.

### CLI

22. **Thin entry.** Read `.case/server.json`, one request over the unix socket, print. Server modules load only in `casekit start`. Target: < 25 ms from process start to output for a cache hit.
23. **Auto-start.** Any command starts the server if needed, so an agent never needs a separate start step.
24. **Timings in JSON.** Every shot reports `timing {wait, render, settle, capture, crop, encode}`.
25. **Bench in CI.** `pnpm bench` runs the examples against the budgets and fails the build on a regression.

## Budgets

Warm and end to end, from `casekit shot X` to the JSON on stdout:

| Path                                 | Budget                    |
| ------------------------------------ | ------------------------- |
| Cache hit                            | < 20 ms                   |
| `casekit inspect`, warm              | < 30 ms                   |
| `casekit inspect`, first TSX call    | < 1.5 s on a mid-size app |
| Web, single shot                     | < 80 ms                   |
| Web, 100 shots (4 pages)             | < 2 s                     |
| File save → HMR applied → shot (web) | < 150 ms                  |
| Native, client-side snapshot         | < 100 ms                  |
| Native, `simctl` / `adb`             | < 450 ms                  |

- Cold start to listening: < 100 ms. Prewarm continues in the background.
- `.doc` save → client re-render: < 20 ms.
- Idle RSS: < 50 MB server, excluding the browser.
- Runtime npm deps: 0 (tsgo is an optional peer).

## Review log

Pass 1, against [VISION.md](../../VISION.md):

- **The component never reaches the server.** Clients import doc files themselves.
- **Cache keyed by client rev**, so a code change never serves a stale shot.
- **`render` waits for settle** (fonts, images, frames) with a timeout.
- **Local-only + Origin check** on `/rpc`. Android connects via `adb reverse`.
- **Several clients per target.**
- **`case.config.ts` accepted.**

Pass 2, holes found:

- **Doc ids:** "path minus suffix" never matched across platforms, because `src/…/Button.doc.tsx` and `ios/…/Button.doc.swift` are different paths. Ids are now the file stem, with collision errors and an `id` override.
- **Default roots `["src"]`** missed `ios/` and `android/` docs. Now the root, minus an ignore list and `.gitignore`.
- **`port: 0`** left native apps unable to find the server. Now a stable hashed port, a URL in the generated registries, an explicit `url` in code, and reconnect with backoff. case reads no env vars: settings come from `casekit start` flags or the config.
- **TSX eval:**
  - Loading relative component files for real would have pulled whole design systems into Bun (slow) and crashed on assets.
  - Now only `.ts/.json` load. Components and assets are stubbed.
  - The Proxy got traps for `then` (a self-returning Proxy is a thenable, so `await` hung forever), iterators and primitives. There's an eval timeout.
- **Props flow:**
  - React clients use their own doc module values, and the server sends only overrides, so functions, assets and slots never cross the wire.
  - Native gets the full scanned props, which is what makes no-rebuild props edits real.
  - The drift check now compares schemas, not defaults.
- **Web vs RN:** an RN-only `.doc.tsx` would break the web bundle. Platforms are inferred from `package.json`, with a per-doc `platforms` override.
- **Freshness barrier:**
  - It's scoped per platform: a `.swift` edit no longer blocks web shots.
  - HMR never fires for files outside the module graph, so the phase 3 spike decides between graph-aware and a grace window.
- **Monorepos / Expo:**
  - `withCase()` for Metro `watchFolders`.
  - Swift docs go in a package, because CNG regenerates `ios/`.
- **JSON-RPC has no binary type:** a binary-frame convention was defined.
- **Batch semantics, partial `--target all`, exit codes:** now defined.
- **`casekit set` lifetime:** now defined, with `--reset`.
- **Idle shutdown** for auto-started servers and the browser.
- **CLI/server version skew:** the CLI restarts the server.
- **A human viewer** (`casekit open`) was implied by the static build but never specified. Added.
- **Testing:**
  - golden RPC fixtures shared by every Peer
  - phase exit checks
  - e2e on four example apps
  - bench in CI
- **Phases:**
  - Inspect (TSX) moved before RN, because it's server-only and high value for agents.
  - The native capture decision is now a measured phase, not an opinion.
  - Spikes up front for the three assumptions that could change the design: compiled-binary plugins, the CDP pipe fds, the tsgo API.

Pass 3, settings:

- **No env vars.** case reads none. Everything is a `casekit start` flag or a config field (flag wins), and clients take `url` in code. Apps that want env-driven settings read their own env and pass the value in. This keeps one place to look and makes every run reproducible from its command line.

Pass 4, output for agents:

- CLI text and log lines share one grammar: verb first, fixed units, root-relative paths, request ids.
- `--json` is the RPC result itself, so there's one shape to document and test.
- Errors carry the first user frame and a `hint:` with the next command, which saves the agent a turn.
- Progress to stderr, no ANSI when piped, idempotent `start`/`stop`, no banners or tips outside `start`.
- `same` vs `shot` vs `cached` tells the agent which images are worth reading.
- Golden tests: phase 2 adds snapshot tests of every command's text and JSON output, so the format can't drift.

Pass 5, code size and checks:

- Phase 0 sets up guardrails before any feature code: code rules, size budgets per package, Biome + tsgo, our own lint scripts (no runtime deps, import boundaries, no env, no console, file size, gen freshness), Bun tests with goldens, one `pnpm check` under 10 s, a pre-commit hook and CI.
- Checks are deterministic: pinned tools and lockfile, fixed TZ/locale, injected clock and seeds, no network, sorted output, no retries, one script per task. Agents get the same answer from the same tree.
- The decisions that are easy to erode (zero deps, no env vars, agent-first output, layer boundaries) are now enforced by scripts, not by review.

Pass 6, phase 1 spikes (`docs/design/spikes/`):

- Doc eval uses `Bun.build` + `new Function`, not runtime plugins.
- CDP over the pipe works. The tsgo async API works under Bun, the sync one doesn't.
- The web client rebuilds with `Bun.build` and swaps the entry, instead of Bun's dev server HMR.
- The config loader lives in `server`, because `core` is imported by browsers.

## Open

- Native capture default. Decided in phase 9: client-side `snapshot`, with `--capture device` for docs that need system UI ([numbers](spikes/native-capture.md)).
