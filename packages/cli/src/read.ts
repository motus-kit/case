import { type DocInfo, docMarkdown, type Infer } from "@motus-kit/case";
import { type Args, Usage } from "./args";
import type { Io } from "./main";

type Info = Infer<typeof DocInfo>;

const first = (s?: string) => s?.split(/\n\s*\n/)[0]?.replace(/\s*\n\s*/g, " ") ?? "";

export function index(docs: Info[]): string {
  const lines = docs.map((d) => {
    const status = d.status ? ` (${d.status})` : "";
    const about = first(d.description);
    return `- **${d.id}**${status} · ${d.platforms.join(", ")}${about ? ` — ${about}` : ""}`;
  });
  return [`# Components`, "", ...lines, "", "casekit inspect <id> --md for one."].join("\n");
}

export { docMarkdown as page };

export async function read(a: Args, io: Io): Promise<number> {
  const id = a._[0];
  const docs = await io.client.call("docs.list", {});
  if (!id) {
    if (!io.data(docs, a)) io.out(index(docs));
    return 0;
  }
  const info = docs.find((d) => d.id === id);
  if (!info) throw new Usage(`no doc "${id}"; casekit inspect --md lists them`);
  const face = await io.client.call("docs.inspect", { id });
  if (!io.data({ ...info, ...face }, a)) io.out(docMarkdown(info, face));
  return 0;
}
