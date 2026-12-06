// ⌘K: one box to jump to any component, variant, page or heading, or to change the theme.
import { type KeyboardEvent, useEffect, useMemo, useRef, useState } from "react";
import { setMode } from "./mode";
import { type Item, isToggle, items, search, step } from "./search";
import { useStore } from "./state";

const MAC = /Mac|iP/.test(navigator.platform);

/** Opens the page; a heading scrolls into view once that page has rendered, within a moment. */
function go(href: string, anchor?: string): void {
  const scroll = (tries = 30) => {
    const el = anchor ? document.getElementById(anchor) : undefined;
    if (el) el.scrollIntoView();
    else if (anchor && tries) setTimeout(scroll, 20, tries - 1);
  };
  if (location.hash === href) {
    scroll();
    return;
  }
  addEventListener("hashchange", () => setTimeout(scroll), { once: true });
  location.hash = href;
}

function Dialog({ close }: { close(): void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { docs = [], pages = [], manifest } = useStore();
  const all = useMemo(() => items(docs, pages, manifest?.home), [docs, pages, manifest?.home]);
  const [query, setQuery] = useState("");
  const [at, setAt] = useState(0);
  const groups = search(query, all);
  const flat = groups.flatMap((g) => g.items);
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    const d = ref.current;
    d?.showModal();
    return () => {
      d?.close();
      back?.focus();
    };
  }, []);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the active option moved
  useEffect(() => {
    document.getElementById(`cmdk-${at}`)?.scrollIntoView({ block: "nearest" });
  }, [at, query]);
  const pick = (item: Item | undefined) => {
    if (!item) return;
    close();
    if (item.mode) setMode(item.mode);
    else if (item.href) go(item.href, item.anchor);
  };
  const key = (e: KeyboardEvent) => {
    if (e.key === "Enter") pick(flat[at]);
    else {
      const next = step(e.key, at, flat.length);
      if (next === undefined) return;
      setAt(next);
    }
    e.preventDefault();
  };
  return (
    // Esc and a click on the backdrop (which lands on the dialog itself) close it.
    // biome-ignore lint/a11y/useKeyWithClickEvents: Esc is the keyboard's way out
    <dialog
      ref={ref}
      className="sheet cmdk"
      aria-label="Search"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => e.target === e.currentTarget && close()}
    >
      <input
        className="cmdk-q"
        role="combobox"
        aria-expanded="true"
        aria-controls="cmdk-list"
        aria-autocomplete="list"
        aria-activedescendant={flat.length ? `cmdk-${at}` : undefined}
        placeholder="Search components, variants, pages"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setAt(0);
        }}
        onKeyDown={key}
      />
      <div id="cmdk-list" role="listbox" aria-label="Results">
        {groups.map((g) => (
          // biome-ignore lint/a11y/useSemanticElements: a listbox groups its options with role="group"
          <div key={g.kind} role="group" aria-labelledby={`cmdk-${g.kind}`}>
            <p id={`cmdk-${g.kind}`}>{g.kind}</p>
            {g.items.map((item) => {
              const i = flat.indexOf(item);
              return (
                // biome-ignore lint/a11y/useKeyWithClickEvents: the box moves through options with the arrows
                <div
                  key={`${item.href}${item.anchor ?? item.mode ?? ""}`}
                  id={`cmdk-${i}`}
                  role="option"
                  tabIndex={-1}
                  aria-selected={i === at}
                  onMouseMove={() => i !== at && setAt(i)}
                  onClick={() => pick(item)}
                >
                  {item.label}
                  {item.hint && <span>{item.hint}</span>}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      {!flat.length && <p className="muted">No matches</p>}
    </dialog>
  );
}

/** The header's Search button; ⌘K or Ctrl+K anywhere opens and closes the same box. */
export function Palette() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const on = (e: globalThis.KeyboardEvent) => {
      if (!isToggle(e)) return;
      e.preventDefault();
      setOpen((o) => !o);
    };
    addEventListener("keydown", on);
    return () => removeEventListener("keydown", on);
  }, []);
  return (
    <>
      {/* The hint is drawn by CSS, so the page's text is the same on every platform. */}
      <button
        type="button"
        className="input find"
        aria-haspopup="dialog"
        aria-keyshortcuts={MAC ? "Meta+K" : "Control+K"}
        onClick={() => setOpen(true)}
      >
        Search
        <kbd data-key={MAC ? "⌘" : "Ctrl"} />
        <kbd data-key="K" />
      </button>
      {open && <Dialog close={() => setOpen(false)} />}
    </>
  );
}
