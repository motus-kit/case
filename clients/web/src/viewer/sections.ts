// How a `.doc.md` lays out the page. Text before the first `##` sits under the title. Each `## Heading`
// is a section of the page, in the order written. A heading named after one of the page's own parts
// (Playground, Variants, API, Screenshots) puts that part there, with the text above it. Parts not
// named keep their place: Playground and Variants first, API and Screenshots last.

export const BUILT_IN = ["playground", "variants", "api", "screenshots"] as const;
export type BuiltIn = (typeof BUILT_IN)[number];

/** One section of the page: the doc's own text, one of the page's parts, or both. */
export type Part = { id: string; title: string; text: string; part?: BuiltIn };

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "section";

/** Splits at `## ` headings outside code fences. */
function split(md: string): { intro: string; parts: { title: string; text: string }[] } {
  const parts: { title: string; text: string }[] = [];
  const intro: string[] = [];
  let fence = "";
  for (const line of md.replace(/\r\n?/g, "\n").split("\n")) {
    const f = /^\s*(```|~~~)/.exec(line)?.[1];
    if (f && (!fence || fence === f)) fence = fence ? "" : f;
    const h = fence ? null : /^##\s+(.*?)\s*#*\s*$/.exec(line);
    const last = parts.at(-1);
    if (h) parts.push({ title: h[1] ?? "", text: "" });
    else if (last) last.text += `${line}\n`;
    else intro.push(line);
  }
  return { intro: intro.join("\n").trim(), parts: parts.map((p) => ({ ...p, text: p.text.trim() })) };
}

export function layout(guide = "", accessibility = ""): { intro: string; parts: Part[] } {
  const { intro, parts } = split(guide);
  const named = (t: string) => BUILT_IN.find((b) => b === t.trim().toLowerCase());
  if (accessibility && !parts.some((p) => p.title.trim().toLowerCase() === "accessibility"))
    parts.push({ title: "Accessibility", text: accessibility });
  const placed = new Set(parts.map((p) => named(p.title)).filter((b) => b));
  const seen = new Set<string>(BUILT_IN);
  const own: Part[] = parts.map(({ title, text }) => {
    const part = named(title);
    if (part) return { id: part, title, text, part };
    let id = slug(title);
    for (let n = 2; seen.has(id); n++) id = `${slug(title)}-${n}`;
    seen.add(id);
    return { id, title, text };
  });
  const builtIn = (b: BuiltIn): Part[] => (placed.has(b) ? [] : [{ id: b, title: "", text: "", part: b }]);
  return {
    intro,
    parts: [
      ...builtIn("playground"),
      ...builtIn("variants"),
      ...own,
      ...builtIn("api"),
      ...builtIn("screenshots"),
    ],
  };
}
