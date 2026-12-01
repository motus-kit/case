// casekit read [<id>]: the docs as Markdown, for an agent to browse without opening the code.
import type { DocInfo, DocInterface, Infer } from "@motus-kit/case";
import { type Args, Usage } from "./args";
import { short } from "./format";
import type { Io } from "./main";

type Info = Infer<typeof DocInfo>;
type Face = Infer<typeof DocInterface>;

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
const first = (s?: string) => s?.split(/\n\s*\n/)[0]?.replace(/\s*\n\s*/g, " ") ?? "";

/** One line per doc: id, status, platforms and the first paragraph of its description. */
export function index(docs: Info[]): string {
  const lines = docs.map((d) => {
    const status = d.status ? ` (${d.status})` : "";
    const about = first(d.description);
    return `- **${d.id}**${status} · ${d.platforms.join(", ")}${about ? ` — ${about}` : ""}`;
  });
  return [`# Components`, "", ...lines, "", "casekit read <id> for one."].join("\n");
}

/** A doc's whole page: what the viewer shows, as Markdown. */
export function page(info: Info | undefined, d: Face): string {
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

export async function read(a: Args, io: Io): Promise<number> {
  const id = a._[0];
  const docs = await io.client.call("docs.list", {});
  if (!id) {
    if (!io.data(docs, a)) io.out(index(docs));
    return 0;
  }
  const info = docs.find((d) => d.id === id);
  if (!info) throw new Usage(`no doc "${id}"; casekit read lists them`);
  const face = await io.client.call("docs.inspect", { id });
  if (!io.data({ ...info, ...face }, a)) io.out(page(info, face));
  return 0;
}
