// pnpm readme: takes the README's pictures from the real viewer and CLI, on examples/web.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { $ } from "bun";
import { Browser } from "../packages/server/src/browser";
import { findBrowser } from "../packages/server/src/install";
import { project } from "./tmp";

const ROOT = join(import.meta.dir, "..");
const IMAGES = join(ROOT, "docs/images");
const cli = (...args: string[]) =>
  $`bun ${join(ROOT, "packages/cli/src/main.ts")} ${args}`.cwd(join(ROOT, "examples/web")).quiet();
const found = findBrowser("pinned");
if (!found) throw new Error("no pinned browser; run casekit doctor --install");

const { url } = (await cli("status", "--json")).json() as { url: string };
const browser = new Browser(found, project());
const { session } = await browser.open(url);
const send = (method: string, params: object) => browser.send(method, params, session);
const run = async (expression: string) => {
  const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  return (r.result as { value?: unknown }).value;
};
/** Until every frame in view has drawn. */
async function ready(): Promise<void> {
  const done = `(f => f.length > 0 && f.every((x) => !x.matches("[data-wait]")))(
    [...document.querySelectorAll("iframe")].filter((x) => x.getBoundingClientRect().top < innerHeight))`;
  const end = Date.now() + 10_000;
  while (!(await run(done))) {
    if (Date.now() > end) throw new Error("the viewer never drew its previews");
    await Bun.sleep(20);
  }
  await Bun.sleep(200);
}
async function shot(file: string, jpeg = false): Promise<string> {
  const how = jpeg ? { format: "jpeg", quality: 88 } : { format: "png" };
  const { data } = (await send("Page.captureScreenshot", how)) as { data: string };
  if (file) writeFileSync(join(IMAGES, file), Buffer.from(data, "base64"));
  return `data:image/png;base64,${data}`;
}

await ready();
const pages: Record<string, string> = {};
for (const mode of ["light", "dark"]) {
  await run(`localStorage["case.mode"] = "${mode}"`);
  for (const [name, hash] of [
    ["overview", "#/"],
    ["component", "#/c/Button"],
  ] as const) {
    await send("Page.navigate", { url: `${url}/?${Math.random()}${hash}` });
    await Bun.sleep(300);
    await ready();
    pages[name] = await shot(`${name}-${mode}.png`);
  }
}

const text = await cli("ls").text();
await browser.viewport(session, 1280, 640);
await send("Page.navigate", { url: `file://${IMAGES}/header.html` });
await Bun.sleep(300);
const cliText = `$ casekit ls
${text}`;
await run(`(async () => {
  for (const [id, src] of Object.entries(${JSON.stringify(pages)})) {
    const img = document.getElementById(id);
    img.src = src;
    await img.decode();
  }
  document.getElementById("cli").textContent = ${JSON.stringify(cliText)};
})()`);
await shot("header.jpg", true);
await browser.close();
await cli("stop");
