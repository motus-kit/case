import {
  action,
  Code,
  type FromFrame,
  type Infer,
  type Json,
  play,
  type RenderError,
  RpcError,
  type Step,
  stepsOf,
  type ToFrame,
} from "@motus-kit/case";
import { type ComponentRef, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Appearance, Dimensions, PixelRatio, Platform, View } from "react-native";
import { Bar, useColors } from "./Bar";
import { Browse } from "./Browse";
import { connect } from "./connect";
import { Boundary, element, type Failure, load, type Props, registry } from "./docs";
import { explain } from "./errors";
import { images } from "./images";
import { quiet } from "./quiet";
import { ran } from "./ran";
import { Still } from "./Still";
import { settle } from "./settle";
import { bytes, viewShot } from "./snapshot";
import { player } from "./steps";
import { type Host, overflow, tree } from "./tree";

/** `whole`: drawn as the app's whole screen, for a picture of the device's screen. */
type Size = { width?: number; height?: number };
type Shown = Size & { key: number; el: ReactNode; start?: boolean; whole?: boolean; done(): void };
/** Part of the picture, `top` down from its own top: a tall one is taken in tiles. */
type Tile = { cut?: { top: number; height: number }; done(): void };
type Rendered = { rect: Rect; settle: number; error?: Infer<typeof RenderError>; tree?: string };
type Rect = { x: number; y: number; width: number; height: number };
type Render = (id: string, variant?: string, props?: Props, width?: number) => Promise<Rendered>;

const IMAGES_MS = 4000;
const PAD = 8;
/** The tallest a `"content"` canvas grows, in points. */
const TALLEST = 20000;

const frame = () => new Promise((r) => requestAnimationFrame(r));

/** Events can't cross the wire; keep what is data. */
function plain(v: unknown): Json {
  if ((v as { nativeEvent?: unknown } | null)?.nativeEvent) return { $event: "press" };
  try {
    return (JSON.parse(JSON.stringify(v) ?? "null") as Json) ?? null;
  } catch {
    return { $value: String(v) };
  }
}

function viewerOrigin(win: Window): string | undefined {
  if (Platform.OS !== "web" || win.parent === win) return undefined;
  return new URLSearchParams(win.location.search).get("viewer") ?? undefined;
}

/** The screen case shoots, on its own route; on web, the page a doc previews in (`win` when shared, see web.tsx). */
export function CaseHost({ url, background: bg, win }: { url?: string; background?: string; win?: Window }) {
  const [viewer] = useState(() => viewerOrigin(win ?? window));
  // In the viewer, its own background shows through.
  // The appearance a shot asked for: the OS's own when unset.
  const [mode, setMode] = useState<"light" | "dark">();
  const background = bg ?? (viewer ? "transparent" : mode === "dark" ? "#000" : "#fff");
  const [shown, setShown] = useState<Shown>();
  const [tile, setTile] = useState<Tile>();
  // On the device, the docs list until the server asks for a shot.
  const [shooting, setShooting] = useState(false);
  const colors = useColors();
  // Before anything below can warn.
  useState(quiet);
  const box = useRef<ComponentRef<typeof View>>(null);
  const framed = useRef<ComponentRef<typeof View>>(null);
  const failure = useRef<Failure>(undefined);
  const resized = useRef<() => void>(undefined);
  const screen = useRef(false);
  const address = url ?? registry().url;

  useLayoutEffect(() => shown?.done(), [shown]);
  useLayoutEffect(() => tile?.done(), [tile]);
  useEffect(() => {
    if (!shooting) Appearance.setColorScheme?.("unspecified");
  }, [shooting]);

  useEffect(() => {
    if (!address && !viewer) return;
    let mounts = 0;
    let current = "";

    const measure = () =>
      new Promise<Rect>((r) => {
        if (!box.current) r({ x: 0, y: 0, width: 0, height: 0 });
        else box.current.measureInWindow((x, y, width, height) => r({ x, y, width, height }));
      });

    const embed = (page: Window, origin: string, render: Render) => {
      // The page's own post: a message sent from here would come from the host page (web.tsx).
      const { post } = page as { post?: (m: FromFrame, origin: string) => void };
      const send = (m: FromFrame) => (post ? post(m, origin) : page.parent.postMessage(m, origin));
      // Prop callbacks are shared by every page showing the doc: the page last used reports them.
      const report: typeof action.report = (name, args) =>
        send({ case: "action", name, args: args.map(plain) });
      const use = () => {
        action.report = report;
      };
      use();
      for (const e of ["pointerdown", "keydown", "focusin"]) page.addEventListener(e, use, true);
      resized.current = () => measure().then((rect) => send({ case: "size", rect }));
      const on = async (e: MessageEvent<ToFrame>) => {
        if (e.source !== page.parent || e.origin !== origin || e.data?.case !== "render") return;
        // The viewer's scheme, so the page stays see-through and the viewer's backdrop shows.
        page.document.documentElement.style.colorScheme = e.data.mode;
        const { id, variant, props, width } = e.data.target;
        const r = await render(id, variant, props, width).catch(
          async (e: Error): Promise<Rendered> => ({
            rect: await measure(),
            settle: 0,
            error: await explain(e),
          }),
        );
        send({ case: "done", rect: r.rect, settle: r.settle, ...(r.error ? { error: r.error } : {}) });
      };
      page.addEventListener("message", on);
      send({ case: "ready" });
      return () => page.removeEventListener("message", on);
    };

    const once = async (id: string, variant?: string, props?: Props, width?: number): Promise<Rendered> => {
      failure.current = undefined;
      let grow = false;
      let high: number | undefined;
      let steps: Step[] = [];
      try {
        const doc = load(id);
        const el = element(doc, variant, props);
        const wide = width ?? doc.canvas?.width;
        const tall = doc.canvas?.height;
        grow = tall === "content";
        steps = stepsOf(doc, variant);
        high = typeof tall === "number" ? tall : tall ? Dimensions.get("window").height : undefined;
        await new Promise<void>((done) => {
          const start = doc.canvas?.align === "start";
          const size = { ...(wide ? { width: wide } : {}), ...(high ? { height: high } : {}) };
          const whole = screen.current && tall === "screen";
          setShown({ key: ++mounts, el, done, start, whole, ...size });
        });
      } catch (e) {
        failure.current = { e: e as Error };
        setShown(undefined); // The last doc must not stay drawn above this one's error.
      }
      const start = Date.now();
      await frame();
      const late = new Promise<true>((r) => setTimeout(r, IMAGES_MS, true));
      if ((await Promise.race([images(box.current), late])) && !failure.current)
        throw new RpcError(Code.renderTimeout, `images took over ${IMAGES_MS} ms`);
      await settle(box.current, frame);
      let rect = await measure();
      // A native view can take its size after React is done (a SwiftUI host, say): give it a second.
      for (let i = 0; i < 60 && !(rect.width && rect.height); i++) rect = await frame().then(measure);
      if (steps.length && !failure.current) {
        const host = () => box.current as unknown as Host;
        await play(
          steps,
          player(host, () => settle(box.current, frame)),
        ).catch((e: Error) => {
          failure.current = { e };
        });
        rect = await measure();
      }
      // A screen as long as its scroll view: grown until it all shows; a list may draw more as it grows.
      for (let i = 0, more = 0, was = Infinity; grow && high && i < 5 && !failure.current; i++, was = more) {
        more = overflow(box.current as unknown as Host);
        const next = Math.min(TALLEST, Math.ceil(high + more));
        if (next <= high || more >= was) break;
        high = next;
        await new Promise<void>((done) => setShown((s) => s && { ...s, height: next, done }));
        await settle(box.current, frame);
        rect = await measure();
      }
      const f = failure.current as Failure | undefined;
      const error = f && (await explain(f.e, f.componentStack));
      if (error) return { rect, settle: Date.now() - start, error };
      let text: string | undefined;
      try {
        text = tree(box.current as unknown as Host);
      } catch {
        // A host tree we can't read: the shot goes without one.
      }
      return { rect, settle: Date.now() - start, ...(text === undefined ? {} : { tree: text }) };
    };

    const render = async (id: string, variant?: string, props?: Props, width?: number) => {
      for (let again = 0; ; again++) {
        await ran.quiet();
        const r = await once(id, variant, props, width);
        // Code that ran meanwhile may not be on screen yet.
        if (!ran.busy() || again === 5) return r;
      }
    };

    if (viewer) return embed(win ?? window, viewer, render);
    const capture = viewShot();
    return connect(
      () => url ?? registry().url ?? address,
      {
        render: async ({ ref, props, width, appearance, screen: all }) => {
          current = ref.id;
          screen.current = Boolean(all);
          setShooting(true);
          setMode(appearance);
          Appearance.setColorScheme?.(appearance ?? "unspecified");
          const r = await render(ref.id, ref.variant, props, width);
          return { ...r, scale: PixelRatio.get(), rev: "" };
        },
        ...(capture && {
          snapshot: async ({ rect }) => {
            const view = framed.current;
            if (!view) throw new RpcError(Code.capture, "nothing is shown");
            const at = await new Promise<number>((r) => view.measureInWindow((_x, y) => r(y)));
            const all = await measure();
            const top = Math.round(rect.y - at);
            const cut =
              top > 0 || rect.height < all.height + 2 * PAD - 1 ? { top, height: rect.height } : undefined;
            if (cut) await new Promise<void>((done) => setTile({ cut, done })).then(frame);
            try {
              return bytes(await capture(view, { format: "png", result: "base64" }));
            } finally {
              if (cut) await new Promise<void>((done) => setTile({ done }));
            }
          },
        }),
      },
      (peer) => {
        action.report = (name, args) =>
          peer.notify("client.action", { ref: { id: current }, name, args: args.map(plain) });
      },
    );
  }, [address, url, viewer, win]);

  const onError = (f: Failure) => {
    failure.current = f;
  };
  const page = viewer
    ? { padding: shown?.width ? 0 : 16, alignItems: "center" as const }
    : { paddingHorizontal: 16 };
  if (!viewer && !shooting) return <Browse background={bg} />;
  const doc = (
    <Boundary key={shown?.key} onError={onError}>
      {shown?.el}
    </Boundary>
  );
  // The screen's picture shows what the app draws over it too: a sheet, an alert, a menu.
  if (shown?.whole)
    return (
      <View ref={framed} collapsable={false} style={{ flex: 1, backgroundColor: background }}>
        <View ref={box} collapsable={false} style={{ flex: 1 }}>
          {doc}
        </View>
      </View>
    );
  return (
    <View style={{ flex: 1, backgroundColor: background, ...page }}>
      {!viewer && <Still />}
      {!viewer && (
        <View style={{ marginHorizontal: -16, marginBottom: 16 }}>
          <Bar c={colors} back={() => setShooting(false)} />
        </View>
      )}
      <View
        ref={framed}
        collapsable={false}
        style={{
          alignSelf: viewer && !shown?.start ? "center" : "flex-start",
          margin: -PAD,
          padding: PAD,
          backgroundColor: background,
          // A tile: this part of the picture alone, the rest cut off.
          ...(tile?.cut && { height: tile.cut.height, paddingTop: 0, overflow: "hidden" as const }),
        }}
      >
        <View
          ref={box}
          collapsable={false}
          onLayout={() => resized.current?.()}
          style={{
            ...(shown?.width ? { width: shown.width } : { maxWidth: "100%" }),
            ...(shown?.height && { height: shown.height }),
            ...(tile?.cut && { marginTop: PAD - tile.cut.top }),
          }}
        >
          {doc}
        </View>
      </View>
    </View>
  );
}
