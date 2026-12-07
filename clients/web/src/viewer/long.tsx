// Text too long for its field, or on more than one line, opens in a bigger box that grows out of the field.
import { type RefObject, useLayoutEffect, useRef } from "react";
import { grow, place } from "./grow";

/** Whether a field's text doesn't fit it: more than one line, or wider than the field. */
export const long = (f: HTMLInputElement, text: string) =>
  text.includes("\n") || f.scrollWidth > f.clientWidth;

export function LongText(p: {
  label: string;
  text: string;
  bad: boolean;
  type(text: string): void;
  close(): void;
  field: RefObject<HTMLInputElement | null>;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  // Before paint, so the first frame is already the start of the grow.
  // biome-ignore lint/correctness/useExhaustiveDependencies: opens once, for the field it was opened from
  useLayoutEffect(() => {
    const d = ref.current;
    const f = p.field.current;
    if (!d || !f) return;
    const at = () => place(d, f.getBoundingClientRect());
    d.style.minWidth = `${f.offsetWidth}px`;
    d.showPopover();
    at();
    grow(d, f.getBoundingClientRect());
    // Where the field had it, or at the end.
    d.focus({ preventScroll: true });
    d.setSelectionRange(f.selectionStart ?? d.value.length, f.selectionEnd ?? d.value.length);
    for (const e of ["resize", "scroll"]) addEventListener(e, at, true);
    return () => {
      for (const e of ["resize", "scroll"]) removeEventListener(e, at, true);
    };
  }, []);
  const gone = useRef(false);
  const shut = (back: boolean) => {
    const d = ref.current;
    if (!d || gone.current) return;
    gone.current = true;
    if (back) p.field.current?.focus({ preventScroll: true });
    setTimeout(p.close, grow(d, (p.field.current ?? d).getBoundingClientRect(), true));
  };
  return (
    <textarea
      ref={ref}
      className="input long"
      popover="manual"
      aria-label={p.label}
      aria-invalid={p.bad || undefined}
      value={p.text}
      onChange={(e) => p.type(e.target.value)}
      onKeyDown={(e) => e.key === "Escape" && shut(true)}
      onBlur={() => shut(false)}
    />
  );
}
