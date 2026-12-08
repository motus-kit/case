// Every page as plain Markdown, for agents: the CLI's `inspect --md`, and the `.md` files the server and static build serve.
import type { DocInfo, DocInterface, DocPage } from "./contract";
import type { Infer, Json } from "./t";

type Info = Infer<typeof DocInfo>;
type Face = Infer<typeof DocInterface>;
type Page = Infer<typeof DocPage>;

/** A value in one line, cut at 80 characters. */
export const short = (v: Json | undefined): string => {
  const s = typeof v === "string" ? JSON.stringify(v) : (JSON.stringify(v) ?? "");
  return s.length > 80 ? `${s.slice(0, 79)}…` : s;
};

const cell = (s: string) => s.replace(/\|/g, "\\|").replace(/\s*\n\s*/g, " ");
/** Headings one level down, outside code, so a doc's `#` sits under the page's `##`. */
const nest = (md: string) => {
  let code = false;
  return md
    .split("\n")
    .map((l) => {
      if (/^\s*(```|~~~)/.test(l)) code = !code;
      return !code && /^#{1,5}\s/.test(l) ? `#${l}` : l;
    })
    .join("\n");
};

/** A component's page: its facts, guide, API table, variants and slots. */
export function docMarkdown(info: Info | undefined, d: Face): string {
  const out = [`# ${d.id}`, ""];
  const facts = [
    info?.status && `Status: ${info.status}`,
    `Platforms: ${d.platforms.join(", ")}`,
    ...Object.entries(info?.meta ?? {}).map(([k, v]) => `${k}: ${v}`),
  ].filter(Boolean);
  out.push(...facts.map((f) => `- ${f}`), "");
  const links = Object.entries(info?.links ?? {});
  if (links.length) out.push(links.map(([k, v]) => `[${k}](${v})`).join(" · "), "");
  const description = info?.description ?? d.description;
  if (description) out.push(description, "");
  if (info?.guide) out.push("## Guide", "", nest(info.guide), "");
  if (info?.accessibility) out.push("## Accessibility", "", nest(info.accessibility), "");
  if (d.props.length) {
    out.push("## API", "", "| Prop | Type | Default | Description |", "| --- | --- | --- | --- |");
    for (const p of d.props) {
      const name = `\`${p.name}${p.optional ? "?" : ""}\``;
      const value = p.default ?? (p.value === undefined ? "" : short(p.value));
      const note = [
        p.deprecated !== undefined && `Deprecated${p.deprecated ? `: ${p.deprecated}` : "."}`,
        p.description,
      ]
        .filter(Boolean)
        .join(" ");
      out.push(`| ${name} | \`${cell(p.type)}\` | ${value ? `\`${cell(value)}\`` : ""} | ${cell(note)} |`);
    }
    if (d.inherited?.length)
      out.push("", `And ${d.inherited.length} more from React, like ${d.inherited.slice(0, 3).join(", ")}.`);
    out.push("");
  }
  const variants = Object.entries(d.variants);
  if (variants.length) {
    out.push("## Variants", "");
    for (const [name, props] of variants) out.push(`- **${name}** \`${short(props)}\``);
    out.push("");
  }
  const fills = Object.entries(info?.fills ?? {});
  if (fills.length) {
    out.push("## Slots", "");
    for (const [slot, list] of fills) out.push(`- **${slot}**: ${list.map((f) => f.name).join(", ")}`);
    out.push("");
  }
  if (d.parity?.length) out.push("## Parity", "", ...d.parity.map((p) => `- ${p}`), "");
  if (d.shots.length) out.push("## Shots", "", ...d.shots.map((s) => `- ${s.target}: ${s.path}`), "");
  out.push(`Files: ${d.sources.join(", ")}`);
  if (d.error) out.push("", `Types: ${d.error.split("\n")[0]}`);
  return out.join("\n");
}

/** The interface as far as a listed doc knows it, for where `docs.inspect` can't be asked. */
export const faceOf = (info: Info): Face => ({
  id: info.id,
  platforms: info.platforms,
  sources: [info.path],
  ...(info.description === undefined ? {} : { description: info.description }),
  props: info.types ?? [],
  variants: Object.fromEntries(info.variants.map((v) => [v, info.variantProps?.[v] ?? {}])),
  shots: [],
});

/** A Markdown page, its title back on top. */
export const pageMarkdown = (p: Page): string => `# ${p.title}\n\n${p.body.trim()}\n`;

/** Every page as plain Markdown, for agents: `d/<path>`, `c/<id>.md`, and `llms.txt` listing them. */
export function markdownFiles(pages: Page[], docs: Info[], description?: string): Record<string, string> {
  const out: Record<string, string> = {};
  const lines = ["# case", "", ...(description ? [`> ${description}`, ""] : [])];
  lines.push(
    "For agents: every page on this site as plain Markdown. Fetch any link below; on the site, a page's address with `.md` on the end is the same text.",
    "",
    "## Pages",
    "",
  );
  for (const p of pages) {
    out[`d/${p.path}`] = pageMarkdown(p);
    lines.push(`- [${p.title}](d/${p.path})`);
  }
  lines.push("", "## Components", "");
  for (const d of docs) {
    out[`c/${d.id}.md`] = `${docMarkdown(d, faceOf(d))}\n`;
    lines.push(`- [${d.id}](c/${encodeURIComponent(d.id)}.md)`);
  }
  out["llms.txt"] = `${lines.join("\n")}\n`;
  return out;
}
