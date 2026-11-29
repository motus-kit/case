// `case build`: the viewer and every web doc as plain files. No server.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { loadConfig } from "./config";
import { Docs } from "./docs";
import { page, Web } from "./web";

export async function staticBuild(cwd: string, out: string): Promise<{ docs: number; files: number }> {
  const config = await loadConfig(cwd);
  const dir = join(cwd, out);
  const docs = new Docs(config);
  const web = new Web(config, true);
  await docs.scan();
  docs.close();
  const list = docs.list({ target: "web", props: true });
  const entries = docs.all().filter((e) => e.platforms.includes("web") && !e.error);
  await web.build(entries);
  if (web.manifest.error) throw new Error(web.manifest.error);
  const viewer = await web.viewer();
  const { main, css } = web.manifest;
  mkdirSync(dir, { recursive: true });
  const text: Record<string, string> = {
    "index.html": page("case", viewer.js, viewer.css),
    "frame.html": page("case frame", main, css),
    "manifest.json": JSON.stringify({ ...web.manifest, static: true }),
    "docs.json": JSON.stringify(list),
  };
  const files = [...web.files()].filter(([n]) => !n.endsWith(".map"));
  await Promise.all([
    ...Object.entries(text).map(([n, t]) => Bun.write(join(dir, n), t)),
    ...files.map(([n, b]) => Bun.write(join(dir, n), b)),
  ]);
  return { docs: list.length, files: files.length + 4 };
}
