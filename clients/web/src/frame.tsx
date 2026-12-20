// The page that renders one doc: a capture page (driven over RPC) or a viewer frame (driven by its parent).
import { action, type FrameTarget, type FromFrame, type Json, type ToFrame } from "@motus-kit/case";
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

/** The page's theme as the viewer sets it, so a doc's dark styles apply. */
function scheme(mode: string | undefined): void {
  const page = document.documentElement;
  if (mode) page.dataset.theme = mode;
  else delete page.dataset.theme;
  page.style.colorScheme = mode ?? "";
}

function capture(host: Host, device: string): void {
  let current = "";
  let ready: Promise<unknown> = Promise.resolve();
  const load = () => host.reload().then(reloaded);
  let reloaded: (rev: string) => void = () => {};
  connect(
    "capture",
    {
      render: async ({ ref, props, width, appearance }) => {
        // A reload that failed, say mid-restart, is tried again rather than failing every render after.
        await ready.catch(() => (ready = load()));
        scheme(appearance);
        current = ref.id;
        const target = { ...ref, ...(props ? { props } : {}), ...(width ? { width } : {}) };
        const r = await host.render(target, true);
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
      scheme(e.data.mode);
    } else return;
    await render();
  });
  document.documentElement.dataset.view = "";
  host.onResize((rect) => send({ case: "size", rect }));
  send({ case: "ready" });
}
