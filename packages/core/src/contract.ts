// The one JSON-RPC contract. CLI, agents, clients and codegen all read it from here.
import { Appearance, Config, Diff, DocPage, LogLevel, LogLine, Rect, Timing } from "./schemas";
import { type Infer, type InferShape, type Schema, type Shape, t } from "./t";

export { Appearance, Config, Diff, DocPage, LogLevel, LogLine, Rect, Timing };

export const Target = t.enum("web", "react-native", "ios", "android");
export const DocRef = t.object({ id: t.string, variant: t.opt(t.string) });
export const Props = t.record(t.json);
/** Source files a client has run, and a hash of the text it ran. */
export const Files = t.record(t.string);

export const ErrorInfo = t.object({
  code: t.int,
  message: t.string,
  at: t.opt(t.string),
  stack: t.opt(t.string),
  componentStack: t.opt(t.string),
});
export const RenderError = t.object({
  message: t.string,
  stack: t.opt(t.string),
  componentStack: t.opt(t.string),
});

export const PropInfo = t.object({
  name: t.string,
  type: t.string,
  optional: t.bool,
  kind: t.enum("value", "action", "slot"),
  accepts: t.opt(t.array(t.string)),
  /** Source text, from the component. */
  default: t.opt(t.string),
  /** What the doc gives it. */
  value: t.opt(t.json),
  description: t.opt(t.string),
  deprecated: t.opt(t.string),
});

export const DocInterface = t.object({
  id: t.string,
  platforms: t.array(Target),
  sources: t.array(t.string),
  description: t.opt(t.string),
  props: t.array(PropInfo),
  inherited: t.opt(t.array(t.string)),
  variants: t.record(Props),
  /** Where the platforms' interfaces differ. */
  parity: t.opt(t.array(t.string)),
  width: t.opt(t.number),
  shots: t.array(t.object({ ref: t.string, target: Target, path: t.string, time: t.opt(t.string) })),
  error: t.opt(t.string),
});

export const DocInfo = t.object({
  id: t.string,
  path: t.string,
  platforms: t.array(Target),
  description: t.opt(t.string),
  status: t.opt(t.string),
  accessibility: t.opt(t.string),
  /** Labelled links; `Source` is the doc on GitHub or GitLab, found from the git remote. */
  links: t.opt(t.record(t.string)),
  meta: t.opt(t.record(t.string)),
  /** The Markdown under the front matter of the doc's `.doc.md`. */
  guide: t.opt(t.string),
  variants: t.array(t.string),
  slots: t.opt(t.array(t.string)),
  /** Each slot's fills in order, with the JSX they return where it could be read from the doc. */
  fills: t.opt(t.record(t.array(t.object({ name: t.string, code: t.opt(t.string) })))),
  width: t.opt(t.number),
  align: t.opt(t.enum("start")), // where the viewer puts it, when not centred
  folder: t.opt(t.string), // where the viewer lists it; unset, under Components
  props: t.opt(Props),
  types: t.opt(t.array(PropInfo)),
  variantProps: t.opt(t.record(Props)),
  overrides: t.opt(t.record(Props)),
  error: t.opt(t.string),
});

export const ClientInfo = t.object({
  id: t.string,
  target: Target,
  device: t.opt(t.string),
  rev: t.string,
  role: t.enum("capture", "viewer"),
});

export const Status = t.object({
  version: t.string,
  pid: t.int,
  url: t.string,
  root: t.string,
  uptime: t.int,
  docs: t.int,
  rev: t.string,
  browser: t.string,
  queue: t.int,
  clients: t.array(ClientInfo),
  stale: t.opt(t.array(DocRef)),
});

export const Shot = t.object({
  ref: t.string,
  target: Target,
  status: t.enum("shot", "same", "cached", "skip", "error"),
  client: t.opt(t.string),
  /** Set when more than one device shot this target. */
  device: t.opt(t.string),
  /** The session it was shot in, with that session's props. */
  session: t.opt(t.string),
  /** Set when it was shot light or dark on purpose. */
  appearance: t.opt(Appearance),
  /** The environment whose own baselines it is held against (`--add-env`). */
  env: t.opt(t.string),
  path: t.opt(t.string),
  size: t.opt(t.array(t.int)),
  sha: t.opt(t.string),
  rev: t.opt(t.string),
  overrides: t.opt(t.bool),
  time: t.opt(t.string),
  ms: t.opt(t.int),
  timing: t.opt(Timing),
  reason: t.opt(t.string),
  error: t.opt(ErrorInfo),
  /** The committed picture this one is held against. */
  baseline: t.opt(t.string),
  /** Set when it differs from its baseline: how much, where, and pictures of it. */
  diff: t.opt(Diff),
  /** What rendered as text, one line per thing seen or used, and the lines changed from its baseline. */
  tree: t.opt(t.object({ path: t.string, changes: t.opt(t.array(t.string)) })),
});

export const Batch = t.object({ req: t.string, ms: t.int, shots: t.array(Shot) });

/** What a web page needs to load docs. Served at /manifest.json, not over RPC. */
export const Manifest = t.object({
  rev: t.string,
  main: t.string,
  css: t.opt(t.string),
  assets: t.opt(t.string),
  error: t.opt(t.string),
  static: t.opt(t.bool),
  /** Components puts one tile a row. */
  rows: t.opt(t.bool),
  /** The page the site opens on: a Markdown page's path, or a component doc's name. */
  home: t.opt(t.string),
  /** The header's GitHub link. */
  github: t.opt(t.string),
  /** The case version that serves or built it. */
  version: t.opt(t.string),
  docs: t.record(
    t.object({
      rev: t.string,
      js: t.opt(t.string),
      css: t.opt(t.string),
      error: t.opt(t.string),
      /** Which of boot's providers wraps it; 0 when left out. */
      provider: t.opt(t.int),
    }),
  ),
});

export type Fn<P extends Shape, R> = { params: P; result: Schema<R>; note?: false };
export type Note<P extends Shape> = { params: P; note: true };
const fn = <P extends Shape, R>(params: P, result: Schema<R>): Fn<P, R> => ({ params, result });
const note = <P extends Shape>(params: P): Note<P> => ({ params, note: true });

export const VERSION = "0.4.0";

export const contract = {
  protocol: 1,
  /** Called by CLI, agents and clients. */
  server: {
    "server.status": fn({}, Status),
    "server.stop": fn({}, t.void),
    "config.get": fn({}, Config),
    /** The app on a simulator as the case host: ios. */
    "app.launch": fn({ platform: t.string }, t.void),
    "docs.list": fn(
      { target: t.opt(Target), props: t.opt(t.bool), types: t.opt(t.bool), grep: t.opt(t.string) },
      t.array(DocInfo),
    ),
    "pages.list": fn({}, t.array(DocPage)),
    "docs.inspect": fn({ id: t.string, platform: t.opt(Target) }, DocInterface),
    "docs.show": fn({ ref: DocRef, client: t.opt(t.string) }, t.void),
    "props.set": fn(
      /** dryRun checks the props and says what they would be, changing nothing. */
      {
        ref: DocRef,
        props: t.opt(Props),
        reset: t.opt(t.bool),
        dryRun: t.opt(t.bool),
        /** Props for this session alone, apart from the viewer's and other sessions'. */
        session: t.opt(t.string),
      },
      Props,
    ),
    "shot.capture": fn(
      {
        refs: t.array(t.string),
        all: t.opt(t.bool),
        targets: t.opt(t.array(t.string)),
        width: t.opt(t.number),
        maxEdge: t.opt(t.int),
        fresh: t.opt(t.bool),
        /** Who takes a native picture. Unset, the app where it can. */
        capture: t.opt(t.enum("device", "client")),
        /** Shoots with this session's props, into its own files. */
        session: t.opt(t.string),
        /** Makes this OS (web) or device and OS (native) the baselines'; unset, shots from another are skipped. */
        newEnv: t.opt(t.bool),
        /** Gives this OS or device and OS baselines of its own, beside the others'. */
        addEnv: t.opt(t.bool),
        /** Only the app on this device: its udid or name. */
        device: t.opt(t.string),
        /** Light or dark, as the OS would set it. Unset, the app's own. */
        appearance: t.opt(Appearance),
        /** How long a render may take, and an app may take to run the saved code, in ms. */
        timeout: t.opt(t.int),
      },
      Batch,
    ),
    "shots.list": fn({}, t.array(Shot)),
    /** Makes captures the new baselines. No refs means every changed one. dryRun only lists them. */
    "shots.accept": fn(
      {
        refs: t.array(t.string),
        targets: t.opt(t.array(t.string)),
        devices: t.opt(t.array(t.string)),
        dryRun: t.opt(t.bool),
      },
      t.array(Shot),
    ),
    /** Bundle positions in a client's error, as source positions. */
    "error.explain": fn({ error: RenderError }, ErrorInfo),
    "logs.list": fn(
      {
        limit: t.opt(t.int),
        since: t.opt(t.int),
        level: t.opt(LogLevel),
        grep: t.opt(t.string),
        req: t.opt(t.string),
      },
      t.array(LogLine),
    ),
    "client.hello": fn(
      {
        target: Target,
        role: t.enum("capture", "viewer"),
        device: t.opt(t.string),
        rev: t.string,
        protocol: t.int,
        files: t.opt(Files),
        /** A native app's docs as it compiled them, by path from the root. */
        docs: t.opt(t.record(t.string)),
      },
      t.object({ id: t.string, rev: t.string, overrides: t.record(Props) }),
    ),
    "client.action": note({ ref: DocRef, name: t.string, args: t.array(t.json) }),
    "client.log": note({ level: LogLevel, msg: t.string }),
    "client.reloaded": note({ rev: t.string, files: t.opt(Files) }),
  },
  /** Called by the server on a connected client. */
  client: {
    render: fn(
      {
        ref: DocRef,
        props: t.opt(Props),
        width: t.opt(t.number),
        appearance: t.opt(Appearance),
        /** The picture is the device's whole screen: a `canvas: { height: "screen" }` doc fills it, over the client's own bar. */
        screen: t.opt(t.bool),
      },
      t.object({
        rect: Rect,
        scale: t.number,
        rev: t.string,
        settle: t.int,
        error: t.opt(RenderError),
        /** What rendered as text: `role "name" x,y wxh` a line, indented by nesting. */
        tree: t.opt(t.string),
      }),
    ),
    snapshot: fn({ rect: Rect, maxEdge: t.int }, t.bin),
    reload: note({ rev: t.string }),
    show: note({ ref: DocRef }),
    "docs.changed": note({ ids: t.array(t.string) }),
    "pages.changed": note({ paths: t.array(t.string) }),
    "props.changed": note({ ref: DocRef, props: Props }),
    "shot.done": note({ shot: Shot, req: t.string }),
  },
};

export type Methods = Record<string, Fn<Shape, unknown> | Note<Shape>>;
export type ServerMethods = typeof contract.server;
export type ClientMethods = typeof contract.client;
export type Params<M> = M extends { params: infer P } ? InferShape<P> : never;
export type Result<M> = M extends { result: Schema<infer R> } ? R : Infer<typeof t.void>;
