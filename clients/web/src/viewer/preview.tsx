// One doc in an iframe, so its styles and the viewer's never meet.
import { useEffect, useRef, useState } from "react";
import type { FromFrame, ToFrame } from "../frame";
import { useShown } from "./mode";
import { explain, reportAction, useStore } from "./state";

type Done = Extract<FromFrame, { case: "done" }>;
let calls = 0;
const send = (f: HTMLIFrameElement | null, m: ToFrame) => f?.contentWindow?.postMessage(m, location.origin);
export type Called = { key: number; name: string; args: string };

export function Preview(p: {
  id: string;
  variant: string;
  width?: number | undefined;
  onAction?(a: Called): void;
  /** The component's width, the frame's, and whether it fills the frame. */
  onSize?(width: number, frame: number, fills: boolean): void;
}) {
  const { id, variant, width } = p;
  const { docs, manifest } = useStore();
  const ref = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(0);
  const [done, setDone] = useState<Done>();
  const [height, setHeight] = useState(240);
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

  // loading="lazy" starts frames far below the window, and each one is a whole React.
  useEffect(() => {
    const o = new IntersectionObserver(
      (es) => {
        if (!es.some((e) => e.isIntersecting)) return;
        setNear(true);
        o.disconnect();
      },
      { rootMargin: "300px" },
    );
    if (ref.current) o.observe(ref.current);
    return () => o.disconnect();
  }, []);

  const seen = useRef(rev);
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

  return (
    <div className="preview" ref={box}>
      {width && (
        <div className="ruler" style={{ width: width * zoom }}>
          <span>
            {width} px{zoom < 1 && ` at ${Math.round(zoom * 100)}%`}
          </span>
        </div>
      )}
      <iframe
        ref={ref}
        src={near ? "./frame.html" : undefined}
        title={`${id} ${variant}`}
        data-wait={done ? undefined : ""}
        data-sized={width ? "" : undefined}
        style={{ width: width ?? "100%", height, colorScheme: mode, zoom }}
      />
      {near && !done && <span className="spinner" role="status" aria-label={`Loading ${id}`} />}
      {done?.error && (
        <details className="failed">
          <summary>{done.error.message.split("\n")[0]}</summary>
          <pre>{[done.error.stack, done.error.componentStack].filter(Boolean).join("\n")}</pre>
        </details>
      )}
    </div>
  );
}
