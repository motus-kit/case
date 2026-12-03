// One doc in an iframe, so its styles and the viewer's never meet.

import type { FromFrame, ToFrame } from "@motus-kit/case";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useShown } from "./mode";
import { explain, reportAction, useStore } from "./state";

type Done = Extract<FromFrame, { case: "done" }>;
let calls = 0;
// Any origin: the app's frame is wherever its Expo listens. Replies are checked by their window.
const send = (f: HTMLIFrameElement | null, m: ToFrame) => f?.contentWindow?.postMessage(m, "*");
export type Called = { key: number; name: string; args: string };

type Props = {
  id: string;
  variant: string;
  width?: number | undefined;
  onAction?(a: Called): void;
  /** The component's width, the frame's, and whether it fills the frame. */
  onSize?(width: number, frame: number, fills: boolean): void;
};

/** Live in a frame: web docs in case's own, React Native docs in the app on web, which case starts. */
export function Preview(p: Props) {
  const { docs } = useStore();
  const platforms = docs?.find((d) => d.id === p.id)?.platforms ?? ["web"];
  if (platforms.includes("web")) return <Frame {...p} src="./frame.html" />;
  if (platforms.includes("react-native"))
    return <Frame {...p} src={`./app?viewer=${encodeURIComponent(location.origin)}`} app />;
  return (
    <div className="preview">
      <div className="unrendered">
        <strong>Not rendered on the web</strong>
        <span>
          {p.id} is {platforms.join(", ")} only.
        </span>
      </div>
    </div>
  );
}

/**
 * Frames outlive the page that showed them. Left, a frame waits here; the next page takes it and
 * renders into it, without loading it again. Only where a frame can move without reloading.
 */
type Kept = { el: HTMLIFrameElement; ready: boolean; rev: string | undefined };
const keeps = "moveBefore" in Element.prototype;
const kept = new Map<string, Kept[]>();
const shelf = document.createElement("div");
shelf.hidden = true;
// A move keeps the page in it only between two places in the document; a new frame is just put in.
const move = (to: Element, el: Element) =>
  keeps && el.isConnected
    ? (to as Element & { moveBefore(n: Node, c: null): void }).moveBefore(el, null)
    : to.append(el);

const made = new Set<Kept>();
// A frame may say it's ready while it waits; the next page needs to know.
addEventListener("message", (e: MessageEvent<FromFrame>) => {
  if (e.data?.case !== "ready") return;
  for (const k of made) if (k.el.contentWindow === e.source) k.ready = true;
});

/** A new frame has no page yet: it starts loading once it nears the window (see Frame). */
function take(src: string): Kept {
  const k = kept.get(src)?.pop();
  if (k) return k;
  const el = document.createElement("iframe");
  const k1 = { el, ready: false, rev: undefined };
  made.add(k1);
  return k1;
}
function keep(src: string, k: Kept) {
  const all = kept.get(src) ?? [];
  if (!keeps || all.length >= 24) {
    made.delete(k);
    return k.el.remove();
  }
  if (!shelf.isConnected) document.body.append(shelf);
  k.el.removeAttribute("data-wait");
  move(shelf, k.el);
  all.push(k);
  kept.set(src, all);
}

/**
 * The app's page that loads the app, once. Each preview's page is drawn by it, not loaded
 * (see clients/react-native/src/web.tsx). Drawn and moving, so it is on screen, under the viewer.
 */
function host(src: string): void {
  if (document.getElementsByName("case-host").length) return;
  const el = document.createElement("iframe");
  el.name = "case-host";
  el.src = `${src}&host`;
  el.tabIndex = -1;
  el.ariaHidden = "true";
  Object.assign(el.style, {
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
  document.body.append(el);
}

/** `app`: the frame is the app's own page, served by its Expo. */
function Frame(p: Props & { src: string; app?: boolean }) {
  const { id, variant, width, src } = p;
  const { docs, manifest } = useStore();
  const slot = useRef<HTMLDivElement>(null);
  const ref = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(0);
  const [done, setDone] = useState<Done>();
  const [height, setHeight] = useState(240);
  const [slow, setSlow] = useState(false);
  const [near, setNear] = useState(false);
  // Room in the stage: a set width wider than that is drawn smaller, not cut off.
  const box = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(0);
  useEffect(() => {
    const o = new ResizeObserver(([e]) => setRoom(e?.contentRect.width ?? 0));
    if (box.current) o.observe(box.current);
    return () => o.disconnect();
  }, []);
  const zoom = width && room ? Math.min(1, (room - 48) / width) : 1;
  const mode = useShown();
  const onAction = useRef(p.onAction);
  onAction.current = p.onAction;
  const onSize = useRef(p.onSize);
  onSize.current = p.onSize;
  const overrides = docs?.find((d) => d.id === id)?.overrides?.[variant];
  const rev = manifest?.docs[id]?.rev;
  const seen = useRef(rev);

  // The host comes first, so the frame finds it and draws through it rather than loading the app.
  useLayoutEffect(() => {
    if (p.app) host(src);
  }, [p.app, src]);

  useLayoutEffect(() => {
    const k = take(src);
    ref.current = k.el;
    // A new frame goes in once it starts (below): each one in the page costs a document, even blank.
    if (slot.current && k.el.src) move(slot.current, k.el);
    if (k.ready) {
      seen.current = k.rev;
      setReady((n) => n + 1);
    }
    return () => {
      k.rev = seen.current;
      keep(src, k);
    };
  }, [src]);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.title = `${id} ${variant}`;
    el.toggleAttribute("data-wait", !done);
    el.toggleAttribute("data-sized", !!width);
    Object.assign(el.style, {
      width: width ? `${width}px` : "100%",
      height: `${height}px`,
      colorScheme: mode,
      zoom: String(zoom),
    });
    // Holds the frame's place before it is in the page.
    if (slot.current) slot.current.style.minHeight = `${height * zoom}px`;
  });

  useEffect(() => {
    // Something that fills the frame (an overlay) has no size of its own, so the frame keeps its height.
    const fit = (r: Done["rect"]) => {
      setHeight((h) => (r.y + r.height === h ? h : Math.max(48, Math.ceil(r.y + r.height + 16))));
      const frame = ref.current?.clientWidth ?? 0;
      // Before it has drawn, it has no size to go by.
      if (r.width) onSize.current?.(r.width, frame, r.width >= frame - 40);
    };
    const on = (e: MessageEvent<FromFrame>) => {
      if (!ref.current || e.source !== ref.current.contentWindow) return;
      const m = e.data;
      if (m.case === "ready") setReady((n) => n + 1);
      else if (m.case === "done") {
        setDone(m);
        fit(m.rect);
        // A later render may have replaced it while the server looked.
        if (m.error) explain(m.error).then((error) => setDone((d) => (d === m ? { ...m, error } : d)));
      } else if (m.case === "size") fit(m.rect);
      else if (m.case === "action") {
        reportAction(id, m.name, m.args);
        onAction.current?.({ key: ++calls, name: m.name, args: JSON.stringify(m.args) });
      }
    };
    addEventListener("message", on as (e: Event) => void);
    return () => removeEventListener("message", on as (e: Event) => void);
  }, [id]);

  useEffect(() => {
    if (!ready) return;
    if (seen.current !== rev) send(ref.current, { case: "reload" });
    seen.current = rev;
  }, [ready, rev]);
  useEffect(() => {
    if (!ready) return;
    const props = overrides ? { props: overrides } : {};
    const target = { id, variant, ...props, ...(width ? { width } : {}) };
    send(ref.current, { case: "render", target, mode });
  }, [ready, id, variant, width, overrides, mode]);

  // A frame starts as it nears the window, a screen ahead, so the first screen comes first.
  // Started, it stays: frames never unload.
  useEffect(() => {
    const el = ref.current;
    if (!el || el.getAttribute("src")) return;
    const o = new IntersectionObserver(
      (es) => {
        if (!es.some((e) => e.isIntersecting)) return;
        if (slot.current) move(slot.current, el);
        el.src = src;
        setNear(true);
        o.disconnect();
      },
      { rootMargin: "100% 0px" },
    );
    if (slot.current) o.observe(slot.current);
    return () => o.disconnect();
  }, [src]);

  // Expo's first build of the whole app takes a while; say so.
  useEffect(() => {
    if (!near || ready || !p.app) return;
    const t = setTimeout(() => setSlow(true), 10_000);
    return () => clearTimeout(t);
  }, [near, ready, p.app]);

  return (
    <div className="preview" ref={box}>
      {width && (
        <div className="ruler" style={{ width: width * zoom }}>
          <span>
            {width} px{zoom < 1 && ` at ${Math.round(zoom * 100)}%`}
          </span>
        </div>
      )}
      <div ref={slot} className="slot" />
      {!done && <span className="spinner" role="status" aria-label={`Loading ${id}`} />}
      {slow && !ready && (
        <p className="unrendered">
          <span>Starting the app for web. The first build takes a minute.</span>
        </p>
      )}
      {done?.error && (
        <Failed message={done.error.message} stack={[done.error.stack, done.error.componentStack]} />
      )}
    </div>
  );
}

/** Small and quiet in its box: the first line, and the stack when opened. */
export function Failed({ message, stack = [] }: { message: string; stack?: (string | undefined)[] }) {
  const more = stack.filter(Boolean).join("\n");
  return (
    <details className="unrendered broke">
      <summary>
        <strong>Didn't render</strong>
        <span>{message.split("\n")[0]}</span>
      </summary>
      {more && <pre>{more}</pre>}
    </details>
  );
}
