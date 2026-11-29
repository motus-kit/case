# case: plan

Config-driven component showcase. One Bun server, a first-class CLI, thin clients for React (web), React Native, Swift and Kotlin. The server never renders anything itself. Clients render, and the server captures and stores the screenshots.

## Decisions

| Area | Choice | Why |
|---|---|---|
| Runtime | Bun (server + CLI), `bun build --compile` single binary | Native TSX, `Bun.serve` HTTP+WS, `Bun.Glob`, `Bun.build`, zlib built in. ~0 deps |
| Prop types | tsgo (`@typescript/native-preview`), lazy, in a worker, cached by file hash | Only a type checker resolves imported `Props`. Kept off the hot path |
| Doc files | `.doc.tsx` (React/RN), `.doc.swift`, `.doc.kt`; matched by a user regex | Interfaces stay idiomatic per platform |
| Native doc parsing | Hand-written scanner over a constrained literal shape | No Swift/Kotlin toolchain at runtime |
| Bundling | User's toolchain + case client lib | case serves the web bundle. RN uses Metro, native uses Xcode/Gradle |
| Capture | Server side, direct: CDP WebSocket (web), `simctl` (iOS), `adb` (Android) | Persistent connections, no vendored CLIs |
| Hot reload | Props live from `.doc` edits. Component code reloads through host HMR | Re-parse one file, push JSON |

## Files

`case.config.tsx` (every field has a default, so `defineConfig({})` works)
```tsx
import { defineConfig } from "case";
export default defineConfig({
  docs: { roots: ["src"], match: /\.doc\.(tsx|swift|kt)$/ },
  out: ".case",
  port: 4400,
  web: { provider: "./case.provider.tsx" },   // optional: theme, query client, etc.
});
```
No `targets` or `viewport` in the config:

- Clients identify themselves in `client.hello`. iOS sends `SIMULATOR_UDID`, Android its device serial, and case starts the web client itself.
- Launching the app is left to your own toolchain.
- Clients measure the component's own size, and `render` returns its rect and scale. A fixed width is a per-doc `canvas: { width }`, overridable with `--width`.
- React Native passes its provider in code: `<CaseHost provider={...} />`.

`Button.doc.tsx`
```tsx
import { doc, action } from "case";
import { Button } from "./Button";
export default doc(Button, {
  props: { title: "Save", variant: "primary", onPress: action("onPress") },
  variants: { disabled: { disabled: true }, long: { title: "Save all changes now" } },
  canvas: { width: 390 },   // optional; default is the component's own size
});
```
`doc<C>()` types `props` as `Partial<ComponentProps<C>>`, so mistakes fail at author time.

`Button.doc.swift`
```swift
struct ButtonDoc: CaseDoc {
  struct Props: Codable { var title = "Save"; var enabled = true; var style: Style = .primary }
  static let variants: [String: Props] = ["disabled": .init(enabled: false)]
  func body(_ p: Props) -> some View { StrideButton(p.title, style: p.style).disabled(!p.enabled) }
}
```
Kotlin mirrors it: a `data class Props` with literal defaults, a `variants` map and a `@Composable` render.

Rule: props are JSON. Functions become `action()` markers (the client logs them back to the server). Children and nodes become named slots the client fills.

## Server

1. **Discovery**: `Bun.Glob` over `roots`, filtered by `match`, then `fs.watch` recursive. The doc id is the path minus the suffix (`components/Button`).
2. **TSX doc eval**: `import()` the doc with a Bun plugin that stubs every import except `case`. The component becomes `{ $ref: path#export }`, so `react-native` never loads in Bun. Cost: ~ms per file.
3. **Swift/Kotlin scan**: tokenizer for `Props` fields (literals, enums, optionals, arrays) and `variants`. Anything else is an error that names the line.
4. **Schema**: a tsgo worker resolves prop types for `ls --props` and to validate `set`. It starts lazily and caches in `.case/cache/`.
5. **Transport**: `Bun.serve`, carrying JSON-RPC 2.0 only (see [Interface](#interface-json-rpc-20)).
6. **Capture**:
   - Web: CDP `Page.captureScreenshot` with a clip from `rect`, over one held socket.
   - iOS: `xcrun simctl io <udid> screenshot -` cropped to `rect × scale`.
   - Android: `adb exec-out screencap -p`, cropped the same way.
   - The PNG crop is our own code (`Bun.inflateSync`/`deflateSync`, ~150 lines).
7. **Output**: `.case/shots/<target>/<doc>/<variant>.png` and `.case/shots/index.json` (doc, variant, props hash, target, size, time). Unchanged props hash means the shot is skipped.
8. **Daemon**: `.case/server.json` (pid, port, version). Exactly one server per project.

## Interface (JSON-RPC 2.0)

One contract, one wire format, used everywhere:

- **Clients:** WS `/rpc`, with calls in both directions on the same socket.
- **CLI:** POST `/rpc`, using the same server methods. Every CLI command is one RPC call.
- **Agents:** they can call `/rpc` directly, skipping the CLI.

The contract lives once in `packages/core/contract.ts`. It uses a tiny type builder (`t.string()`, `t.object()`, `t.enum()`, ~100 lines, zero deps). From that one builder come:

- TS types, by inference
- runtime validation on every incoming call
- generated `CaseRPC.swift` (Codable) and `CaseRPC.kt` (@Serializable)

`bun run gen` produces the native files, which are checked in. CI fails if they are stale.

```ts
export const contract = {
  protocol: 1,
  server: {                                   // called by CLI + clients
    "server.status": fn(t.void, Status),
    "server.stop":   fn(t.void, t.void),
    "config.get":    fn(t.void, Config),
    "docs.list":     fn({ target: t.opt(Target), props: t.opt(t.bool) }, t.array(DocInfo)),
    "docs.show":     fn({ ref: DocRef, target: t.opt(Target) }, t.void),
    "props.set":     fn({ ref: DocRef, props: t.record(Json) }, t.void),
    "shot.capture":  fn({ refs: t.array(DocRef), target: Target, changed: t.opt(t.bool) }, t.array(Shot)),
    "client.hello":  fn({ target: Target, platform: Platform, protocol: t.int }, { session: t.string }),
    "client.action": note({ ref: DocRef, name: t.string, args: t.array(Json) }),
    "client.log":    note({ level: LogLevel, msg: t.string }),
  },
  client: {                                   // called by server on a connected client
    "render":        fn({ ref: DocRef, props: t.record(Json) }, { rect: Rect, scale: t.number }),
    "docs.changed":  note({ ids: t.array(t.string) }),
  },
};
```

Notes:

- `render` returns the rect as its result, so there is no separate `rendered` message. A capture is `await client.render()`, then crop. One round trip.
- `note()` is a JSON-RPC notification (no `id`, no reply), used for fire-and-forget events.
- Errors use standard codes plus case codes. For example, `-32001` means no client is connected for the target, and `-32002` means the doc was not found.
- Version check: if the `protocol` in `client.hello` doesn't match, the server rejects the connection with a clear error.
- Each language gets one small typed `Peer` helper of about 80 lines (TS, Swift, Kotlin). It handles id correlation, timeouts, a method table and validation. Nothing more.

## CLI (`case`)

Every command takes `--json` (agent mode, stable shapes). Exit codes are meaningful.

```
case start [--detach]        case stop        case status
case ls [--props] [--target] case config
case show <doc>[:variant] [--target]          # push render to connected clients
case set <doc> key=value…                     # ad-hoc props, not saved
case shot [<doc>[:variant]…|--all] [--target ios|web|android|all] [--changed]
case build [--out dist]                       # static web showcase, no server
case doctor                                   # chrome/simctl/adb/tsgo present?
```

## Clients

- web: case builds the user's `.doc.tsx` files plus `web.provider` with `Bun.build`, serves the page, and opens headless Chrome itself.
  - Static build: `case build [--out dist]` writes a self-contained site with every doc and variant prebuilt and props embedded. It needs no server, so it can be hosted anywhere for review.
  - In static mode the same client runs, with the props panel driven locally instead of over RPC.
- `@case/react-native`: a `<CaseHost />` screen. The server writes `.case/registry.ts` (imports of every `.doc.tsx`) so Metro bundles them.
- `CaseKit` (SwiftPM): `CaseHost()` view. Docs are found through a `CaseDoc` registry, which a build-plugin codegen fills in.
- `case-android` (Gradle): `CaseHost()` composable, with the same registry codegen.
- Every client renders the component on a neutral canvas, measures it, and reports `rect`.

## Packaging

`@motus-kit/case` is the centre and the only required install. It holds the CLI, the server, `core` (`defineConfig`, `doc`, `action`, contract) and the static build. The bin is `case`.

| Install | For |
|---|---|
| `npm i -D @motus-kit/case` | everyone |
| `npm i @motus-kit/case-web` | web docs (peer deps: `react`, `react-dom`) |
| `npm i @motus-kit/case-react-native` | RN host screen (peer dep: `react-native`) |
| SwiftPM `github.com/motus-kit/case` (`CaseKit`) | Swift |
| Gradle `com.motus-kit:case-android` | Kotlin |

- Each client depends only on `@motus-kit/case` (types + Peer) and its own platform peers.
- Clients are versioned in lockstep with the core. A protocol mismatch is caught at `client.hello`.
- The CLI binary is compiled with `bun build --compile` and published as per-platform `optionalDependencies`, so users don't need Bun. The open question below is whether to require Bun instead.

## Layout

```
packages/core     defineConfig, doc(), action(), t builder, contract, TS Peer
packages/server   discovery, eval, scanners, schema worker, RPC handlers, capture
packages/cli      commands → POST /rpc; compiled binary
packages/gen      contract → CaseRPC.swift / CaseRPC.kt
clients/web  clients/react-native  clients/swift  clients/kotlin
examples/         one app per platform, also the e2e fixtures
```

## Phases

1. Scaffold, `core` (`t` builder, contract, Peer), config loader.
2. Server: discovery, TSX eval, watch, RPC over WS + POST. CLI `start/stop/status/ls/config/show/set`.
3. Web client and CDP capture, giving `case shot` end to end. **First usable cut.**
4. RN client, `simctl` capture, PNG crop.
5. `gen` for Swift, then the Swift scanner and CaseKit.
6. Kotlin scanner, case-android, `adb`.
7. tsgo schema worker, `--props`, `set` validation, `doctor`.

## Budgets

- Cold start to listening: < 100 ms (schema is lazy).
- `.doc` save to client re-render: < 20 ms.
- Web shot: < 60 ms. Simulator shot: < 400 ms.
- Idle RSS: < 50 MB.
- Runtime npm deps: 0 (tsgo is an optional peer).

## Open

- CLI runtime for users: ship compiled binaries (no Bun needed) or require Bun (simpler release)?
- Do Android docs need Compose only, or Views too?
- Interaction (tap/scroll before a shot): leave out of v1. An adapter to agent-browser/agent-device can come later.
