// What the palette finds, and how: each word in a name, by substring or initials. No library.
import { blocks, plain } from "./markdown";
import type { Mode } from "./mode";
import { docHref, type Info, type Page, pageHref } from "./state";

/** Groups in this order when their best results tie. */
export const KINDS = ["Components", "Pages", "Headings", "Variants", "Actions"] as const;
export type Item = {
  kind: (typeof KINDS)[number];
  label: string;
  hint?: string | undefined;
  href?: string;
  /** A heading's id, scrolled to once the page is open. */
  anchor?: string;
  mode?: Mode;
};

/** Everything the viewer already knows, as one list. The home component is Home. */
export function items(docs: Info[], pages: Page[], home?: string): Item[] {
  const out: Item[] = [];
  const seen = new Set(home ? [home] : []);
  for (const d of docs) {
    if (seen.has(d.id)) continue;
    seen.add(d.id);
    out.push({ kind: "Components", label: d.id, hint: d.folder, href: docHref(d.id) });
    for (const v of d.variants)
      if (v !== "default") out.push({ kind: "Variants", label: `${d.id}:${v}`, href: docHref(d.id, v) });
  }
  for (const p of pages) {
    const href = pageHref(p.path);
    out.push({ kind: "Pages", label: p.title, hint: p.folder, href });
    for (const b of blocks(p.body))
      if (b.kind === "h" && (b.level === 2 || b.level === 3))
        out.push({ kind: "Headings", label: plain(b.text), hint: p.title, href, anchor: b.id });
  }
  if (home) out.push({ kind: "Actions", label: "Home", href: "#/" });
  out.push({ kind: "Actions", label: "All components", href: home ? "#/components" : "#/" });
  for (const m of ["system", "light", "dark"] as const)
    out.push({ kind: "Actions", label: `Theme: ${m}`, mode: m });
  return out;
}

/** "DatePicker" and "date-picker" are both "dp". */
const initials = (s: string) =>
  s
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .split(/[^a-zA-Z0-9]+/)
    .map((w) => w[0] ?? "")
    .join("")
    .toLowerCase();

/** 0 is no match. Every word must hit the name, or the folder or page it sits in. */
export function score(query: string, item: Item): number {
  const label = item.label.toLowerCase();
  const q = query.trim().toLowerCase();
  let n = label === q ? 10 : 1;
  for (const w of q.split(/\s+/).filter(Boolean)) {
    if (label.startsWith(w)) n += 3;
    else if (label.includes(w)) n += 2;
    else if (initials(item.label).startsWith(w)) n += 2;
    else if (item.hint?.toLowerCase().includes(w)) n += 1;
    else return 0;
  }
  return n;
}

/** Best group first, best result first in each, `cap` each. No query: no variants or headings. */
export function search(query: string, all: Item[], cap = 6): { kind: Item["kind"]; items: Item[] }[] {
  const empty = !query.trim();
  const scored = all
    .filter((i) => !empty || (i.kind !== "Variants" && i.kind !== "Headings"))
    .map((item) => ({ item, s: score(query, item) }))
    .filter((x) => x.s > 0);
  return KINDS.map((kind) => {
    const hits = scored
      .filter((x) => x.item.kind === kind)
      .sort((a, b) => b.s - a.s || a.item.label.length - b.item.label.length);
    return { kind, best: hits[0]?.s ?? 0, items: hits.slice(0, cap).map((x) => x.item) };
  })
    .filter((g) => g.items.length)
    .sort((a, b) => b.best - a.best)
    .map(({ kind, items }) => ({ kind, items }));
}

/** The option a key moves to, wrapping; undefined for keys the list leaves alone. */
export function step(key: string, at: number, n: number): number | undefined {
  if (!n) return undefined;
  if (key === "ArrowDown") return (at + 1) % n;
  if (key === "ArrowUp") return (at - 1 + n) % n;
  return undefined;
}

/** ⌘K, or Ctrl+K off macOS; either works everywhere. */
export const isToggle = (e: { key: string; metaKey: boolean; ctrlKey: boolean; altKey?: boolean }) =>
  (e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === "k";
