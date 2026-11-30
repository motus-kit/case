import { createPortal } from "react-dom";

export function Dialog({ title }: { title: string }) {
  const style = { position: "fixed", top: 40, left: 40, padding: 24, border: "1px solid #999" } as const;
  return createPortal(
    <div role="dialog" aria-label={title} style={style}>
      {title}
    </div>,
    document.body,
  );
}
