// pnpm bench [--ci]: server, CLI and viewer timings against regression guards. docs/bench.md compares them with the plan.
// --ci allows three times the budget, because shared runners are slow and noisy.
import { rmSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { $ } from "bun";
import { Browser } from "../packages/server/src/browser";
import { findBrowser } from "../packages/server/src/install";
import { project, put } from "./tmp";

const slack = process.argv.includes("--ci") ? 3 : 1;
const ROOT = join(import.meta.dir, "..");
const CLI = join(ROOT, "packages/cli/src/main.ts");
const DOCS = 100;
const rows: { name: string; value: number; unit: string; budget?: number }[] = [];

const median = (xs: number[]) => xs.toSorted((a, b) => a - b)[xs.length >> 1] ?? 0;
function add(name: string, value: number, unit = "ms", budget?: number): void {
  if (process.argv.includes("--verbose")) console.error(name, value);
  rows.push({ name, value, unit, ...(budget === undefined ? {} : { budget }) });
}
async function time(n: number, f: (i: number) => Promise<unknown>): Promise<number> {
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const t = performance.now();
    await f(i);
    out.push(performance.now() - t);
  }
  return median(out);
}

const button = (i: number, color: string) =>
  `export const B${i} = (p: { title: string }) => <b style={{ color: "${color}" }}>{p.title}</b>;`;
const root = project({ "case.config.tsx": "export default { prewarm: false };" });
for (let i = 0; i < DOCS; i++) {
  put(root, `B${i}.tsx`, button(i, "red"));
  put(
    root,
    `B${i}.doc.tsx`,
    `import { doc } from "@motus-kit/case"; import { B${i} } from "./B${i}";
     export default doc(B${i}, { props: { title: "${i}" } });`,
  );
}
symlinkSync(join(ROOT, "examples/web/node_modules"), join(root, "node_modules"));

const cli = (...args: string[]) => $`bun ${CLI} ${args}`.cwd(root).quiet();
const found = findBrowser("pinned");
if (!found) throw new Error("no pinned browser; run casekit doctor --install");

// CLI and server, as a person meets them.
add(
  "status, starting the server",
  await time(5, async (i) => {
    if (i) await cli("stop");
    return cli("status");
  }),
  "ms",
  250,
);
add("status, server running", await time(15, () => cli("status")), "ms", 40);
add("inspect, first call", await time(1, () => cli("inspect", "B0")), "ms", 1500);
add("inspect, warm", await time(15, () => cli("inspect", "B0")), "ms", 45);
add("first shot (browser launch)", await time(1, () => cli("shot", "B0")), "ms", 1000);
add("shot, cached", await time(15, () => cli("shot", "B0")), "ms", 40);
add(
  "save to shot",
  await time(10, async (i) => {
    put(root, "B0.tsx", button(0, `rgb(${i}, 1, 0)`));
    return cli("shot", "B0");
  }),
  "ms",
  150,
);
add(
  `${DOCS} shots, cold cache`,
  await time(1, async () => {
    await cli("shot", "--all");
  }),
  "ms",
  2500,
);
add(`${DOCS} shots, cached`, await time(5, () => cli("shot", "--all")), "ms", 100);

// The viewer, in a browser with a warm cache.
const { pid, url } = (await cli("status", "--json")).json() as { pid: number; url: string };
const browser = new Browser(found, join(root, "profile"));
const { session } = await browser.open(url);
const evaluate = async (expression: string) => {
  const r = await browser.send(
    "Runtime.evaluate",
    { expression, returnByValue: true, awaitPromise: true },
    session,
  );
  return (r.result as { value?: unknown }).value;
};
const FRAME = `document.querySelector("iframe").contentDocument.body.innerText`;
// Polls inside the page, so the wait itself costs a few ms at most.
async function until(what: string): Promise<void> {
  const f = `if (${what}) return done(1)`;
  const ok = await evaluate(`new Promise((done) => { const end = Date.now() + 10000;
    const f = () => { try { ${f} } catch {} if (Date.now() > end) done(0); else setTimeout(f, 2) }; f() })`);
  if (ok) return;
  const text = await evaluate(FRAME).catch(() => "");
  const logs = await cli("logs", "--limit", "20").text();
  throw new Error(`never: ${what}\nframe: ${text}\n${logs}`);
}
await until(`document.querySelector("main iframe") && !document.querySelector("iframe[data-wait]")`).catch(
  () => {},
);

const load = async (hash: string, ready: string) => {
  await browser.send("Page.navigate", { url: `${url}/?${Math.random()}${hash}` }, session);
  await until(ready);
};
add(
  `viewer: index of ${DOCS}, first previews`,
  await time(5, () => load("#/", `document.querySelector("iframe:not([data-wait])")`)),
  "ms",
  500,
);
add(
  "viewer: index, every preview in view",
  await time(5, () =>
    load(
      "#/",
      `(f => f.length && f.every((x) => !x.matches("[data-wait]")))(
    [...document.querySelectorAll("iframe")].filter((x) => x.getBoundingClientRect().top < innerHeight))`,
    ),
  ),
  "ms",
  600,
);
add(
  "viewer: component page",
  await time(5, () =>
    load("#/c/B1", `document.querySelector("h1") && document.querySelector("iframe:not([data-wait])")`),
  ),
  "ms",
  400,
);
add(
  "viewer: to the next component",
  await time(9, async (i) => {
    await evaluate(`location.hash = "#/c/B${i + 2}"`);
    await until(`document.querySelector("iframe:not([data-wait])") && ${FRAME} === "${i + 2}"`);
  }),
  "ms",
  250,
);
add(
  "viewer: prop edit to preview",
  await time(9, async (i) => {
    await evaluate(`document.querySelector("[aria-label=title]").focus(), document.activeElement.select()`);
    await browser.send("Input.insertText", { text: `t${i}` }, session);
    await until(`${FRAME} === "t${i}"`);
  }),
  "ms",
  100,
);
add(
  "viewer: doc save to preview",
  await time(9, async (i) => {
    const doc = (title: string) => `import { doc } from "@motus-kit/case"; import { B10 } from "./B10";
    export default doc(B10, { props: { title: "${title}" } });`;
    put(root, "B10.doc.tsx", doc(`s${i}`));
    await until(`${FRAME} === "s${i}"`);
  }),
  "ms",
  250,
);

const bytes = async (path: string) => (await (await fetch(`${url}/${path}`)).arrayBuffer()).byteLength / 1024;
const html = await (await fetch(url)).text();
for (const m of html.matchAll(/(?:src|href)="\.\/([^"]+\.(js|css))"/g))
  add(`viewer: ${m[2]}`, await bytes(m[1] ?? ""), "KB", m[2] === "js" ? 300 : 20);
await browser.close();

await Bun.sleep(500);
const rss = Number((await $`ps -o rss= -p ${pid}`.text()).trim()) / 1024;
add("server memory after all this", rss, "MB", 300);
add("stop", await time(1, () => cli("stop")), "ms", 500);
add(
  "idle server memory",
  await (async () => {
    const { pid } = (await cli("status", "--json")).json() as { pid: number };
    await Bun.sleep(500);
    const kb = Number((await $`ps -o rss= -p ${pid}`.text()).trim());
    await cli("stop");
    return kb / 1024;
  })(),
  "MB",
  160,
);
rmSync(root, { recursive: true, force: true });

let over = 0;
for (const r of rows) {
  const max = (r.budget ?? Number.POSITIVE_INFINITY) * (r.unit === "ms" ? slack : 1);
  const bad = r.value > max;
  if (bad) over++;
  const value = `${r.value.toFixed(r.value < 20 ? 1 : 0)} ${r.unit}`;
  console.log(`${bad ? "OVER" : "ok  "} ${r.name.padEnd(40)} ${value.padStart(9)}  < ${max} ${r.unit}`);
}
process.exit(over ? 1 : 0);
