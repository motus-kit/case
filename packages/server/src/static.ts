// `casekit build`: the viewer and every web doc as plain files. No server.
import { cpSync, existsSync, mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { type DocInfo, type DocPage, docMarkdown, faceOf, type Infer, pageMarkdown } from "@motus-kit/case";
import { loadConfig } from "./config";
import { Docs } from "./docs";
import { Inspect } from "./inspect";
import { Pages } from "./pages";
import { Shots } from "./shots";
import { page, Web } from "./web";

export async function staticBuild(cwd: string, out: string): Promise<{ docs: number; files: number }> {
  const config = await loadConfig(cwd);
  const dir = resolve(cwd, out);
  const docs = new Docs(config);
  const web = new Web(config, true);
  const pages = new Pages(config);
  await Promise.all([docs.scan(), pages.scan()]);
  docs.close();
  // With types, so the page has its descriptions and API table.
  const inspect = new Inspect(config, docs, new Shots(config.root, config.out));
  const list = await inspect.list({ target: "web", props: true, types: true }).finally(() => inspect.close());
  const entries = docs.all().filter((e) => e.platforms.includes("web") && !e.error);
  await web.build(entries);
  if (web.manifest.error) throw new Error(web.manifest.error);
  const viewer = await web.viewer();
  const { main, css } = web.manifest;
  mkdirSync(dir, { recursive: true });
  const assets = join(config.root, "public");
  if (existsSync(assets)) cpSync(assets, dir, { recursive: true });
  const text: Record<string, string> = {
    "index.html": page("case", viewer.js, viewer.css, config.description),
    "frame.html": page("case frame", main, css),
    "manifest.json": JSON.stringify({ ...web.manifest, static: true }),
    "docs.json": JSON.stringify(list),
    "pages.json": JSON.stringify(pages.list()),
    ...markdown(pages.list(), list, config.description),
  };
  const files = [...web.files()].filter(([n]) => !n.endsWith(".map"));
  await Promise.all([
    ...Object.entries(text).map(([n, t]) => Bun.write(join(dir, n), t)),
    ...files.map(([n, b]) => Bun.write(join(dir, n), b)),
  ]);
  return { docs: list.length, files: files.length + Object.keys(text).length };
}

/** Every page as plain Markdown, for agents: `d/<path>`, `c/<id>.md`, and `llms.txt` listing them. */
export function markdown(
  pages: Infer<typeof DocPage>[],
  docs: Infer<typeof DocInfo>[],
  description?: string,
): Record<string, string> {
  const out: Record<string, string> = {};
  const lines = ["# case", "", ...(description ? [`> ${description}`, ""] : [])];
  lines.push(
    "Every page as plain Markdown. In the viewer, add `.md` to a page's address.",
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
