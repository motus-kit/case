// Node props (ReactNode, slots): shown as the JSX that fills them, edited in a dialog.
import type { Json } from "@motus-kit/case";
import { type KeyboardEvent, type RefObject, useEffect, useRef, useState } from "react";
import type { Info } from "./state";

export type Fills = NonNullable<Info["fills"]>[string];
const isObject = (v: Json | undefined): v is Record<string, Json> =>
  v !== null && typeof v === "object" && !Array.isArray(v);

export function fillOf(fills: Fills, v: Json | undefined): string | undefined {
  if (v === undefined) return fills[0]?.name;
  return isObject(v) && typeof v.$slot === "string" ? v.$slot : undefined;
}

export function jsxOf(fills: Fills, v: Json | undefined): string {
  const fill = fillOf(fills, v);
  if (fill !== undefined) return fills.find((f) => f.name === fill)?.code ?? "";
  if (v === null || v === undefined) return "";
  if (isObject(v) && typeof v.$jsx === "string") return v.$jsx;
  return JSON.stringify(v);
}

/** Puts `text` in place of what is selected, the way typing does, so undo still works. */
function type(t: HTMLTextAreaElement, from: number, to: number, text: string): void {
  t.setSelectionRange(from, to);
  if (!document.execCommand(text ? "insertText" : "delete", false, text))
    t.setRangeText(text, from, to, "end");
}

function keys(e: KeyboardEvent<HTMLTextAreaElement>): void {
  const t = e.currentTarget;
  const { value, selectionStart: a, selectionEnd: b } = t;
  const line = value.lastIndexOf("\n", a - 1) + 1;
  if (e.key === "Tab" && !e.altKey && !e.metaKey && !e.ctrlKey) {
    e.preventDefault();
    const lead = /^ {1,2}/.exec(value.slice(line))?.[0].length ?? 0;
    if (!e.shiftKey) type(t, a, b, "  ");
    else if (lead) type(t, line, line + lead, "");
  } else if (e.key === "Enter" && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
    e.preventDefault();
    type(t, a, b, `\n${/^ */.exec(value.slice(line))?.[0] ?? ""}`);
  }
}

export function Editor(p: {
  label: string;
  value: string;
  set(text: string): void;
  submit(): void;
  cancel?(): void;
  invalid?: boolean;
  readOnly?: boolean;
  placeholder?: string;
}) {
  return (
    <textarea
      className="editor"
      aria-label={p.label}
      aria-invalid={p.invalid || undefined}
      readOnly={p.readOnly}
      spellCheck={false}
      autoCapitalize="off"
      autoComplete="off"
      // biome-ignore lint/a11y/noAutofocus: opened on purpose, so the reader is already here.
      autoFocus
      placeholder={p.placeholder}
      value={p.value}
      rows={Math.min(20, Math.max(4, p.value.split("\n").length + 1))}
      onChange={(e) => p.set(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) p.submit();
        else if (e.key === "Escape" && p.cancel) p.cancel();
        else if (!p.readOnly) keys(e);
      }}
    />
  );
}

function sent(fill: string | undefined, text: string): Json {
  const t = text.trim();
  if (fill !== undefined) return { $slot: fill };
  if (!t) return null;
  if (/^"(?:[^"\\\n]|\\.)*"$/.test(t)) return JSON.parse(t) as string;
  return { $jsx: t };
}

type DialogProps = {
  name: string;
  type?: string | undefined;
  fills: Fills;
  value: Json | undefined;
  /** Typed JSX runs only in a web preview; elsewhere the doc's fills can still be picked. */
  editable: boolean;
  apply(v: Json): Promise<void>;
  close(): void;
  /** The field it opens from: on a wide screen it drops down from it, else it is a sheet. */
  field: RefObject<HTMLButtonElement | null>;
};

/** Under the field, on its left edge, or its right where the left would run off the screen. */
function place(d: HTMLElement, f: DOMRect): Keyframe {
  const { offsetWidth: w, offsetHeight: h } = d;
  const left = f.left + w > innerWidth - 16 ? Math.max(16, f.right - w) : f.left;
  const top = f.bottom + 4;
  d.style.left = `${left}px`;
  d.style.top = `${top}px`;
  // The field's own box, as a clip of the popover moved up onto the field: where it grows from and shrinks back to.
  const from = [0, left + w - f.right, h - f.height, f.left - left].map((n) => `${Math.max(0, n)}px`);
  return {
    clipPath: `inset(${from.join(" ")} round 6px)`,
    transform: `translateY(${f.top - top}px)`,
    opacity: 0,
  };
}

// Wide enough to keep the shadow; the 58px round leaves the popover's own 10px corners.
const full: Keyframe = { clipPath: "inset(-48px round 58px)", transform: "none", opacity: 1 };
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
/** The field growing into the popover, or with `back` the popover shrinking into the field. */
const grow = (d: HTMLElement, f: HTMLElement, back = false) =>
  d.animate(
    back ? [full, place(d, f.getBoundingClientRect())] : [place(d, f.getBoundingClientRect()), full],
    {
      duration: still() ? 0 : back ? 160 : 240,
      easing: back ? "cubic-bezier(0.4, 0, 1, 1)" : "cubic-bezier(0.2, 0.9, 0.3, 1)",
    },
  );

function JsxDialog(p: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const [fill, setFill] = useState(fillOf(p.fills, p.value));
  const [text, setText] = useState(jsxOf(p.fills, p.value));
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [wide] = useState(() => matchMedia("(min-width: 761px)").matches);
  // biome-ignore lint/correctness/useExhaustiveDependencies: shut only reads refs and props that last as long as it is open
  useEffect(() => {
    const d = ref.current;
    const f = p.field.current;
    if (!d || !f) return;
    const at = () => wide && place(d, f.getBoundingClientRect());
    if (wide) {
      // Manual, so a click outside or Esc can shrink it back before it goes; the field is its source for a11y.
      (d.showPopover as (o: { source: Element }) => void).call(d, { source: f });
      grow(d, f);
    } else d.showModal();
    // Both focus the first control; the code is what was opened.
    d.querySelector<HTMLElement>(".editor")?.focus();
    // Outside it, the field too: pressing the field again closes it.
    const out = (e: Event) => wide && !d.contains(e.target as Node) && shut();
    for (const e of ["resize", "scroll"]) addEventListener(e, at, true);
    addEventListener("pointerdown", out, true);
    return () => {
      for (const e of ["resize", "scroll"]) removeEventListener(e, at, true);
      removeEventListener("pointerdown", out, true);
    };
  }, [wide, p.field]);
  const pick = (name: string) => {
    const f = p.fills.find((x) => x.name === name);
    setFill(f?.name);
    setText(f?.code ?? "");
    setError(undefined);
  };
  const apply = async () => {
    setBusy(true);
    try {
      await p.apply(sent(fill, text));
      shut();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  // A popover shrinks back into its field before it goes; once is enough.
  const shutting = useRef(false);
  function shut() {
    const d = ref.current;
    const f = p.field.current;
    if (!wide || !d || !f) return p.close();
    if (shutting.current) return;
    shutting.current = true;
    grow(d, f, true).finished.then(p.close, p.close);
  }
  const unread = fill !== undefined && !p.fills.find((f) => f.name === fill)?.code;
  const typed = fill === undefined && text.trim() !== "";
  return (
    // A tap on the backdrop (which lands on the dialog itself) closes it, like a click outside the popover.
    <dialog
      ref={ref}
      className="sheet"
      popover={wide ? "manual" : undefined}
      aria-label={`Edit ${p.name}`}
      onClose={p.close}
      onKeyDown={(e) => {
        if (wide && e.key === "Escape") shut();
      }}
      onClick={(e) => e.target === e.currentTarget && p.close()}
    >
      <header className="sheet-head">
        <h3 className="sheet-title">{p.name}</h3>
        {p.type && <code className="sheet-type muted">{p.type}</code>}
        <select
          className="input sheet-pick"
          aria-label="Start from"
          value={fill ?? (typed ? "$typed" : "$none")}
          onChange={(e) => pick(e.target.value)}
        >
          {p.fills.map((f) => (
            <option key={f.name} value={f.name}>
              {f.name === "default" ? "From the doc" : f.name}
            </option>
          ))}
          {typed && (
            <option value="$typed" disabled>
              Edited
            </option>
          )}
          <option value="$none">None</option>
        </select>
      </header>
      <Editor
        label={`${p.name} JSX`}
        value={text}
        readOnly={!p.editable}
        invalid={Boolean(error)}
        placeholder={
          unread ? "This fill is a function body, so its code isn't shown." : 'JSX, "text", or empty for none'
        }
        set={(t) => {
          setText(t);
          setFill(undefined);
          setError(undefined);
        }}
        submit={() => void apply()}
      />
      <footer className="sheet-foot">
        {error ? (
          <span className="sheet-note bad" role="alert">
            {error}
          </span>
        ) : (
          <span className="sheet-note muted">
            {p.editable
              ? "Uses what the doc imports. Tab indents, ⌘ Enter applies."
              : "Typed JSX renders on web only. Pick one of the doc's fills."}
          </span>
        )}
        <button type="button" className="button" onClick={shut}>
          Cancel
        </button>
        <button type="button" className="button primary" disabled={busy} onClick={() => void apply()}>
          {busy && <span className="spinner" aria-hidden />}
          Apply
        </button>
      </footer>
    </dialog>
  );
}

export function NodeField(p: Omit<DialogProps, "close" | "field">) {
  const [open, setOpen] = useState(false);
  const field = useRef<HTMLButtonElement>(null);
  // Back to the field, unless a click outside already put focus somewhere else.
  const close = () => {
    const at = document.activeElement;
    setOpen(false);
    if (!at || at === document.body || at.closest(".sheet")) field.current?.focus();
  };
  const code = jsxOf(p.fills, p.value).replace(/\s*\n\s*/g, " ");
  const shown = code || fillOf(p.fills, p.value);
  return (
    <>
      <button
        ref={field}
        type="button"
        className="input node"
        aria-label={`${p.name}: ${shown ?? "none"}. Edit`}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        {shown ? <code className="node-code">{shown}</code> : <span className="muted">None</span>}
      </button>
      {open && <JsxDialog {...p} field={field} close={close} />}
    </>
  );
}
