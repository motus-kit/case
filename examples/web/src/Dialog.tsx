import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { Button } from "./Button";

export type DialogProps = {
  /** The question, ending in "?" when it asks one. */
  title: string;
  /** What happens next, in a sentence. */
  body?: string | undefined;
  /** Buttons, the main one last. One "Discard" button when left out. */
  actions?: ReactNode;
};

/** Asks before something that can't be undone. Drawn over the page, in a portal. */
export function Dialog({ title, body, actions }: DialogProps) {
  const style = { position: "fixed", inset: "32px 0 auto", margin: "0 auto", width: 260 } as const;
  return createPortal(
    <div role="dialog" aria-label={title} className="panel dialog" style={style}>
      <h3>{title}</h3>
      {body && <p>{body}</p>}
      <div className="row">{actions ?? <Button title="Discard" tone="danger" />}</div>
    </div>,
    document.body,
  );
}
