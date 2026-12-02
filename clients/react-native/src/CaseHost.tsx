import {
  action,
  Code,
  type Doc,
  type Infer,
  type Json,
  type RenderError,
  RpcError,
  revive,
  slotProps,
} from "@motus-kit/case";
import {
  Component,
  type ComponentRef,
  type ComponentType,
  createElement,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { PixelRatio, View } from "react-native";
import { connect } from "./connect";
import { explain } from "./errors";
import { images } from "./images";
import { quiet } from "./quiet";
import { ran } from "./ran";
import { Still } from "./Still";
import { bytes, viewShot } from "./snapshot";
import { type Host, tree } from "./tree";

type Props = Record<string, Json>;
type Shown = { key: number; el: ReactNode; width?: number; done(): void };
type Failure = { e: Error; componentStack?: string };
type Rendered = { rect: Rect; settle: number; error?: Infer<typeof RenderError>; tree?: string };
type Rect = { x: number; y: number; width: number; height: number };

const IMAGES_MS = 4000;
/** What the server puts around the doc in a picture, as the box around it. */
const PAD = 8;

class Boundary extends Component<{ onError(f: Failure): void; children?: ReactNode }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override componentDidCatch(e: Error, info: { componentStack?: string | null }) {
    this.props.onError({ e, componentStack: info.componentStack ?? "" });
  }
  override render() {
    return this.state.failed ? null : this.props.children;
  }
}

const frame = () => new Promise((r) => requestAnimationFrame(r));

function propsOf(doc: Doc, variant?: string, overrides?: Props): Record<string, unknown> {
  const slots = (doc.slots ?? {}) as Record<string, unknown>;
  return {
    ...doc.props,
    ...slotProps(slots),
    ...(variant && variant !== "default" ? doc.variants?.[variant] : {}),
    ...Object.fromEntries(Object.entries(overrides ?? {}).map(([k, v]) => [k, revive(v, slots[k])])),
  };
}

/** Events can't cross the wire; keep what is data. */
function plain(v: unknown): Json {
  if ((v as { nativeEvent?: unknown } | null)?.nativeEvent) return { $event: "press" };
  try {
    return (JSON.parse(JSON.stringify(v) ?? "null") as Json) ?? null;
  } catch {
    return { $value: String(v) };
  }
}

/** Asked for at call time: the registry is written again when docs come and go. */
const registry = () => require("@motus-kit/case/registry") as typeof import("@motus-kit/case/registry");

/** The screen case shoots. Put it on a route of its own, inside the providers your components need. */
export function CaseHost({ url, background = "#fff" }: { url?: string; background?: string }) {
  const [shown, setShown] = useState<Shown>();
  // Before anything below can warn.
  useState(quiet);
  const box = useRef<ComponentRef<typeof View>>(null);
  const framed = useRef<ComponentRef<typeof View>>(null);
  const failure = useRef<Failure>(undefined);
  const address = url ?? registry().url;

  useLayoutEffect(() => shown?.done(), [shown]);

  useEffect(() => {
    if (!address) return;
    let mounts = 0;
    let current = "";

    const once = async (id: string, variant?: string, props?: Props, width?: number): Promise<Rendered> => {
      failure.current = undefined;
      try {
        const load = registry().docs[id];
        if (!load) throw new Error(`no doc ${id} in this app; it may still be reloading`);
        const doc = load().default;
        const el = createElement(doc.component as ComponentType<object>, propsOf(doc, variant, props));
        const wide = width ?? doc.canvas?.width;
        await new Promise<void>((done) => {
          setShown({ key: ++mounts, el, done, ...(wide ? { width: wide } : {}) });
        });
      } catch (e) {
        failure.current = { e: e as Error };
      }
      const start = Date.now();
      await frame();
      const late = new Promise<true>((r) => setTimeout(r, IMAGES_MS, true));
      if ((await Promise.race([images(box.current), late])) && !failure.current)
        throw new RpcError(Code.renderTimeout, `images took over ${IMAGES_MS} ms`);
      await frame();
      const rect = await new Promise<Rect>((r) => {
        if (!box.current) r({ x: 0, y: 0, width: 0, height: 0 });
        else box.current.measureInWindow((x, y, width, height) => r({ x, y, width, height }));
      });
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

    const capture = viewShot();
    return connect(
      address,
      {
        render: async ({ ref, props, width }) => {
          current = ref.id;
          const r = await render(ref.id, ref.variant, props, width);
          return { ...r, scale: PixelRatio.get(), rev: "" };
        },
        ...(capture && {
          snapshot: async () => {
            if (!framed.current) throw new RpcError(Code.capture, "nothing is shown");
            return bytes(await capture(framed.current, { format: "png", result: "base64" }));
          },
        }),
      },
      (peer) => {
        action.report = (name, args) =>
          peer.notify("client.action", { ref: { id: current }, name, args: args.map(plain) });
      },
    );
  }, [address]);

  const onError = (f: Failure) => {
    failure.current = f;
  };
  return (
    <View style={{ flex: 1, backgroundColor: background, paddingTop: 72, paddingHorizontal: 16 }}>
      <Still />
      <View
        ref={framed}
        collapsable={false}
        style={{ alignSelf: "flex-start", margin: -PAD, padding: PAD, backgroundColor: background }}
      >
        <View
          ref={box}
          collapsable={false}
          style={shown?.width ? { width: shown.width } : { maxWidth: "100%" }}
        >
          <Boundary key={shown?.key} onError={onError}>
            {shown?.el}
          </Boundary>
        </View>
      </View>
    </View>
  );
}
