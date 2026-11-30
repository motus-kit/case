// One doc in an iframe, so its styles and the viewer's never meet.
import { useEffect, useRef, useState } from "react";
import type { FromFrame, ToFrame } from "../frame";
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
}) {
  const { id, variant, width } = p;
  const { docs, manifest } = useStore();
  const ref = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(0);
  const [done, setDone] = useState<Done>();
  const onAction = useRef(p.onAction);
  onAction.current = p.onAction;
  const overrides = docs?.find((d) => d.id === id)?.overrides?.[variant];
  const rev = manifest?.docs[id]?.rev;

  useEffect(() => {
    const on = (e: MessageEvent<FromFrame>) => {
      if (!ref.current || e.source !== ref.current.contentWindow) return;
      const m = e.data;
      if (m.case === "ready") setReady((n) => n + 1);
      else if (m.case === "done") {
        setDone(m);
        // A later render may have replaced it while the server looked.
        if (m.error) explain(m.error).then((error) => setDone((d) => (d === m ? { ...m, error } : d)));
      } else if (m.case === "action") {
        reportAction(id, m.name, m.args);
        onAction.current?.({ key: ++calls, name: m.name, args: JSON.stringify(m.args) });
      }
    };
    addEventListener("message", on as (e: Event) => void);
    return () => removeEventListener("message", on as (e: Event) => void);
  }, [id]);

  const seen = useRef(rev);
  useEffect(() => {
    if (!ready) return;
    if (seen.current !== rev) send(ref.current, { case: "reload" });
    seen.current = rev;
  }, [ready, rev]);
  useEffect(() => {
    if (!ready) return;
    const props = overrides ? { props: overrides } : {};
    send(ref.current, { case: "render", target: { id, variant, ...props, ...(width ? { width } : {}) } });
  }, [ready, id, variant, width, overrides]);

  const height = Math.max(48, Math.ceil((done?.rect.y ?? 0) + (done?.rect.height ?? 0) + 16));
  return (
    <div className="preview">
      <iframe
        ref={ref}
        src="./frame.html"
        loading="lazy"
        title={`${id} ${variant}`}
        style={{ width: width ?? "100%", height, border: "1px solid #ccc" }}
      />
      {done?.error && (
        <details open>
          <summary className="error">{done.error.message.split("\n")[0]}</summary>
          <pre>{[done.error.stack, done.error.componentStack].filter(Boolean).join("\n")}</pre>
        </details>
      )}
    </div>
  );
}
