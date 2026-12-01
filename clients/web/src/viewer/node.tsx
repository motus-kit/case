// Node props (ReactNode, slots): shown as the JSX that fills them, edited in a dialog.
import type { Json } from "@motus-kit/case";
import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import type { Info } from "./state";

export type Fills = NonNullable<Info["fills"]>[string];
const isObject = (v: Json | undefined): v is Record<string, Json> =>
  v !== null && typeof v === "object" && !Array.isArray(v);

/** The fill a value picks: none for typed JSX, text or None. */
export function fillOf(fills: Fills, v: Json | undefined): string | undefined {
  if (v === undefined) return fills[0]?.name;
  return isObject(v) && typeof v.$slot === "string" ? v.$slot : undefined;
}

/** The JSX a value stands for, as a person would write it; "" for none. */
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

/** Tab indents, Shift Tab outdents, Enter keeps the line's indent. */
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

/** A plain code editor: monospace, indents like one, grows with its text. */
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

/** What Apply sends: a fill by name, text, nothing, or JSX for the server to compile. */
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
};

function JsxDialog(p: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const [fill, setFill] = useState(fillOf(p.fills, p.value));
  const [text, setText] = useState(jsxOf(p.fills, p.value));
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    // showModal focuses the first control; the code is what was opened.
    d?.querySelector<HTMLElement>(".editor")?.focus();
    return () => d?.close();
  }, []);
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
      p.close();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const unread = fill !== undefined && !p.fills.find((f) => f.name === fill)?.code;
  const typed = fill === undefined && text.trim() !== "";
  return (
    <dialog ref={ref} className="sheet" aria-label={`Edit ${p.name}`} onClose={p.close}>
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
        <button type="button" className="button" onClick={p.close}>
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

/** Looks like a field and shows the JSX on one line; opens the editor. */
export function NodeField(p: Omit<DialogProps, "close">) {
  const [open, setOpen] = useState(false);
  const code = jsxOf(p.fills, p.value).replace(/\s*\n\s*/g, " ");
  const shown = code || fillOf(p.fills, p.value);
  return (
    <>
      <button
        type="button"
        className="input node"
        aria-label={`${p.name}: ${shown ?? "none"}. Edit`}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        {shown ? <code className="node-code">{shown}</code> : <span className="muted">None</span>}
      </button>
      {open && <JsxDialog {...p} close={() => setOpen(false)} />}
    </>
  );
}
