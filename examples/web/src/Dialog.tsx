import { createPortal } from "react-dom";
import { Button } from "./Button";

export function Dialog({ title, body }: { title: string; body?: string }) {
  const style = { position: "fixed", top: 32, left: 32, width: 240 } as const;
  return createPortal(
    <div role="dialog" aria-label={title} className="panel" style={style}>
      <h3>{title}</h3>
      {body && <p>{body}</p>}
      <Button title="Discard" tone="danger" />
    </div>,
    document.body,
  );
}
