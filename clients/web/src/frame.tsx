// The page that renders one doc: a capture page (driven over RPC) or a viewer frame (driven by its parent).
import {
  action,
  type FrameOutcome,
  type FrameTarget,
  type FromFrame,
  type Json,
  type ToFrame,
} from "@motus-kit/case";
import { createElement } from "react";
import { Host, type Provider } from "./host";
import { connect } from "./socket";
import { tree } from "./tree";

/** Events and elements can't cross the wire; keep what is data. */
function plain(v: unknown): Json {
  if (v instanceof Event) return { $event: v.type };
  if (v instanceof Node) return { $node: v.nodeName };
  const e = v as { nativeEvent?: Event } | null;
  if (e?.nativeEvent instanceof Event) return { $event: e.nativeEvent.type };
  try {
    return (JSON.parse(JSON.stringify(v) ?? "null") as Json) ?? null;
  } catch {
    return { $value: String(v) };
  }
}

let booted = false;
// A provider that throws as it loads never calls boot. Start anyway, so every render can say why.
window.addEventListener("error", (e) => {
  if (!booted) boot(undefined, e.error as Error);
});

/** One provider around another: a repo's root config, then a project's. */
export const compose = (outer?: Provider, inner?: Provider): Provider | undefined =>
  outer && inner
    ? ({ children }) => createElement(outer, null, createElement(inner, null, children))
    : (outer ?? inner);

/** One provider for every doc, or a list a doc picks from by the manifest's `provider`. */
export function boot(provider?: Provider | (Provider | undefined)[], failed?: Error): void {
  booted = true;
  const page = new URLSearchParams(location.search).get("capture");
  if (page) capture(new Host(provider, true, failed), page);
  else embedded(new Host(provider, false, failed));
}

function capture(host: Host, device: string): void {
  let current = "";
  let ready: Promise<unknown> = Promise.resolve();
  const reactNativeWeb = new ReactNativeWeb();
  const load = () => host.reload().then(reloaded);
  let reloaded: (rev: string) => void = () => {};
  connect(
    "capture",
    {
      render: async ({ ref, props, width, reactNativeWeb: useReactNativeWeb }) => {
        // A reload that failed, say mid-restart, is tried again rather than failing every render after.
        await ready.catch(() => (ready = load()));
        current = ref.id;
        const target = { ...ref, ...(props ? { props } : {}), ...(width ? { width } : {}) };
        const r = useReactNativeWeb ? await reactNativeWeb.render(target) : await host.render(target, true);
        return {
          ...r,
          scale: devicePixelRatio,
          rev: await host.rev(),
          ...(r.error ? {} : { tree: tree(r.rect) }),
        };
      },
      reload: () => {
        ready = load();
      },
    },
    {
      rev: () => host.rev(),
      open(peer) {
        reloaded = (rev) => peer.notify("client.reloaded", { rev });
        action.report = (name, args) =>
          peer.notify("client.action", { ref: { id: current }, name, args: args.map(plain) });
        const log = (level: "error" | "warn", msg: string) => peer.notify("client.log", { level, msg });
        window.addEventListener("error", (e) => log("error", e.message));
        window.addEventListener("unhandledrejection", (e) => log("error", String(e.reason)));
      },
    },
    device,
  );
}

class ReactNativeWeb {
  #frame?: HTMLIFrameElement;
  #ready?: Promise<void>;
  #resolveReady?: () => void;
  #done: ((result: FrameOutcome) => void) | undefined = undefined;

  async render(target: FrameTarget): Promise<FrameOutcome> {
    this.#start();
    await this.#ready;
    const frame = this.#frame;
    if (!frame) throw new Error("React Native Web frame did not start");
    frame.style.width = `${target.width ?? 1280}px`;
    return new Promise((resolve) => {
      this.#done = resolve;
      frame.contentWindow?.postMessage({ case: "render", target, mode: "light" } satisfies ToFrame, "*");
    });
  }

  #start(): void {
    if (this.#ready) return;
    const frame = document.createElement("iframe");
    this.#frame = frame;
    this.#ready = new Promise((resolve) => {
      this.#resolveReady = resolve;
    });
    Object.assign(frame.style, {
      position: "fixed",
      left: "0",
      top: "0",
      width: "1280px",
      height: "800px",
      border: "0",
      zIndex: "1",
      pointerEvents: "none",
    });
    frame.title = "React Native Web capture";
    addEventListener("message", this.#message);
    const url = new URL("./preview/react-native", location.href);
    url.searchParams.set("viewer", location.origin);
    const host = document.createElement("iframe");
    host.name = "case-host";
    host.src = `${url.href}&host`;
    host.tabIndex = -1;
    host.ariaHidden = "true";
    Object.assign(host.style, {
      position: "fixed",
      left: "0",
      top: "0",
      width: "390px",
      height: "844px",
      border: "0",
      opacity: "0",
      pointerEvents: "none",
      zIndex: "-1",
    });
    document.body.append(host);
    frame.src = url.href;
    document.body.append(frame);
  }

  #message = (event: MessageEvent<FromFrame>) => {
    const frame = this.#frame;
    if (!frame || event.source !== frame.contentWindow) return;
    if (event.data.case === "ready") {
      this.#resolveReady?.();
      return;
    }
    if (event.data.case !== "done" || !this.#done) return;
    const bounds = frame.getBoundingClientRect();
    this.#done({
      ...event.data,
      rect: {
        ...event.data.rect,
        x: bounds.x + event.data.rect.x,
        y: bounds.y + event.data.rect.y,
      },
    });
    this.#done = undefined;
  };
}

function embedded(host: Host): void {
  const send = (m: FromFrame) => parent.postMessage(m, location.origin);
  let target: FrameTarget | undefined;
  const render = async () => {
    if (target) send({ case: "done", ...(await host.render(target, false)) });
  };
  action.report = (name, args) => send({ case: "action", name, args: args.map(plain) });
  addEventListener("message", async (e: MessageEvent<ToFrame>) => {
    if (e.source !== parent) return;
    if (e.data.case === "reload") await host.reload();
    else if (e.data.case === "render") {
      target = e.data.target;
      // Matches the iframe's own scheme, or the browser paints it opaque.
      const page = document.documentElement;
      page.dataset.theme = e.data.mode;
      page.style.colorScheme = e.data.mode;
    } else return;
    await render();
  });
  document.documentElement.dataset.view = "";
  host.onResize((rect) => send({ case: "size", rect }));
  send({ case: "ready" });
}
