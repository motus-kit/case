// The whole web path in a real browser; skipped without the pinned browser, fails under --e2e.
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { existsSync, readFileSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { Code } from "../packages/core/src/errors";
import { Browser } from "../packages/server/src/browser";
import { loadConfig } from "../packages/server/src/config";
import { type Found, findBrowser } from "../packages/server/src/install";
import { Log } from "../packages/server/src/log";
import { type Running, serve } from "../packages/server/src/server";
import { staticBuild } from "../packages/server/src/static";
import { project, put } from "./tmp";

// Only a hang should time out, however slow the machine.
setDefaultTimeout(60_000);

const button = (color: string) =>
  `export const Button = (p: { title: string }) => <b style={{ color: "${color}" }}>{p.title}</b>;`;
const doc = (title: string) =>
  `import { doc } from "@motus-kit/case"; import { Button } from "./Button";
  export default doc(Button, { props: { title: "${title}" }, variants: { big: { title: "BIG" } } });`;
const provider = `import "./app.css"; export default (p: { children: unknown }) => p.children;`;

function make(): string {
  const root = project({
    "case.config.tsx": `export default { web: { provider: "./case.provider.tsx" } };`,
    "case.provider.tsx": provider,
    "public/face.svg": "<svg/>",
    "app.css": "b { font-size: 20px }",
    "Button.tsx": button("red"),
    "Button.doc.tsx": doc("Save"),
    "Throws.doc.tsx": `import { doc } from "@motus-kit/case";
      function Throws(): null { throw new Error("no luck"); }
      export default doc(Throws, {});`,
  });
  symlinkSync(join(import.meta.dir, "../examples/web/node_modules"), join(root, "node_modules"));
  return root;
}

test("static build: every page is a file", async () => {
  const root = make();
  expect((await staticBuild(root, join(root, "out"))).docs).toBe(2);
  for (const f of ["face.svg", "index.html", "frame.html", "manifest.json", "docs.json"])
    expect(existsSync(join(root, "out", f))).toBe(true);
  const m = JSON.parse(readFileSync(join(root, "out/manifest.json"), "utf8"));
  expect(m.static).toBe(true);
  expect(existsSync(join(root, "out", m.docs.Button.js))).toBe(true);
});

test("a malformed url is refused", async () => {
  const run = await serve(await loadConfig(make()), new Log());
  expect((await fetch(`${run.app.url}/%`)).status).toBe(400);
  await run.stop();
});

test("a running server launches the app when asked", async () => {
  const run = await serve(await loadConfig(make()), new Log());
  // It reaches React Native's previews; this project hasn't installed them.
  const launch = run.app.handlers["app.launch"]?.({ platform: "ios" }, { req: "" });
  await expect(launch).rejects.toThrow("cannot find @motus-kit/case-react-native");
  await run.stop();
});

test("a save no watcher reports still reaches an open viewer", async () => {
  const root = make();
  // Outside the project, so no watcher sees it.
  const shared = project({ "label.ts": `export const label = "one";` });
  const doc = `import { label } from "${shared}/label"; import { doc } from "@motus-kit/case";
    export default doc(() => label, {});`;
  put(root, "Label.doc.tsx", doc);
  const run = await serve(await loadConfig(root), new Log());
  await run.app.start();
  run.app.conns.add({ info: { id: "v", target: "web", rev: "0", role: "viewer" } });
  const rev = () => run.app.web.manifest.docs.Label?.rev;
  const before = rev();
  put(shared, "label.ts", `export const label = "two";`);
  while (rev() === before) await Bun.sleep(20);
  await run.stop();
  expect(before).toBeDefined();
});

test("a fix to a file that broke the build is seen, and its error is one line", async () => {
  const root = make();
  put(
    root,
    "Card.doc.tsx",
    `import { doc } from "@motus-kit/case"; import { Button } from "./Button"; export default doc(Button, {});`,
  );
  const lines: string[] = [];
  const log = new Log();
  log.tail((s) => lines.push(s));
  const run = await serve(await loadConfig(root), log);
  await run.app.start();
  const error = () => run.app.web.manifest.docs.Button?.error;
  const until = async (ok: () => boolean) => {
    for (let i = 0; i < 250 && !ok(); i++) await Bun.sleep(20);
  };
  put(root, "Button.tsx", "const = ;");
  await until(() => Boolean(error()));
  const errors = lines.filter((l) => l.includes("[error]") && l.includes("Button.tsx"));
  put(root, "Button.tsx", button("blue"));
  await until(() => !error());
  const fixed = !error();
  await run.stop();
  expect(errors).toHaveLength(1);
  expect(errors[0]).toContain("build Button, Card ");
  expect(fixed).toBe(true);
});

test("a variant with no doc for a target says the doc is missing", async () => {
  const run = await serve(await loadConfig(make()), new Log());
  await run.app.start();
  const b = await run.app.handlers["shot.capture"]?.({ refs: ["Button:big"], targets: ["ios"] }, { req: "" });
  await run.stop();
  expect(b?.shots.map((s) => s.reason)).toEqual(["no ios doc"]);
});

test.skipIf(process.env.REQUIRE_BROWSER !== "1")("the pinned browser is installed", () => {
  expect(findBrowser("pinned")).toBeDefined();
});

test.skipIf(!findBrowser("pinned"))("a page older than its manifest loads again", async () => {
  const root = make();
  const [before, after] = [join(root, "before"), join(root, "after")];
  await staticBuild(root, before);
  put(root, "case.provider.tsx", `${provider} console.log("new");`);
  await staticBuild(root, after);
  let pages = 0;
  const server = Bun.serve({
    port: 0,
    async fetch(req) {
      const path = new URL(req.url).pathname;
      if (path === "/frame.html") return new Response(Bun.file(join(pages++ ? after : before, path)));
      const now = Bun.file(join(after, path));
      return new Response((await now.exists()) ? now : Bun.file(join(before, path)));
    },
  });
  const browser = new Browser(findBrowser("pinned") as Found, project());
  await browser.open(`${server.url}frame.html`);
  const end = Date.now() + 5000;
  while (pages < 2 && Date.now() < end) await Bun.sleep(20);
  await Bun.sleep(300);
  await browser.close();
  await server.stop(true);
  expect(pages).toBe(2);
});

describe.skipIf(!findBrowser("pinned"))("browser", () => {
  let root = "";
  let run: Running;
  const ctx = { req: "" };
  const shot = async (ref: string) => {
    const b = await run.app.handlers["shot.capture"]?.({ refs: [ref] }, ctx);
    const s = b?.shots[0];
    if (!s) throw new Error("no shot");
    return s;
  };
  beforeAll(async () => {
    root = make();
    run = await serve(await loadConfig(root), new Log());
    await run.app.start();
  });
  afterAll(() => run.stop());

  test("shoots, caches, and reports a throw at the user's line", async () => {
    put(root, "Button.tsx", button("purple"));
    expect((await shot("Button")).status).toBe("shot");
    expect((await shot("Button")).status).toBe("cached");
    const bad = await shot("Throws");
    expect([bad.status, bad.error?.message, bad.error?.at?.split(":")[0]]).toEqual([
      "error",
      "Error: no luck",
      "Throws.doc.tsx",
    ]);
  });

  test("--appearance dark is what the page's media and theme see, into its own files", async () => {
    put(
      root,
      "Dark.doc.tsx",
      `import { doc } from "@motus-kit/case";
      const css = "i { color: red } @media (prefers-color-scheme: dark) { i { color: blue } } [data-theme=dark] i { font-size: 30px }";
      function Dark() { return <><style>{css}</style><i>Hi</i></>; }
      export default doc(Dark, {});`,
    );
    const capture = run.app.handlers["shot.capture"];
    const [light, dark] = await Promise.all(
      [undefined, "dark" as const].map(async (appearance) => {
        const b = await capture?.({ refs: ["Dark"], ...(appearance ? { appearance } : {}) }, ctx);
        return b?.shots[0];
      }),
    );
    expect([light?.status, dark?.status, dark?.appearance]).toEqual(["shot", "shot", "dark"]);
    expect(dark?.path).toContain("/web-dark/");
    expect(dark?.size?.[1]).toBeGreaterThan(light?.size?.[1] ?? 0);
  });

  test("canvas height: a screen's own height, or as long as what it scrolls", async () => {
    const body = `<div style={{ height: "100%", overflowY: "auto" }}><div style={{ height: 3000 }} /></div>`;
    for (const [name, height] of Object.entries({ Screen: "screen", Long: "content" }))
      put(
        root,
        `${name}.doc.tsx`,
        `import { doc } from "@motus-kit/case"; export default doc(() => ${body}, { canvas: { width: 300, height: "${height}" } });`,
      );
    const b = await run.app.handlers["shot.capture"]?.({ refs: ["Screen", "Long"] }, ctx);
    const [high = 0, long = 0] = (b?.shots ?? []).map((s) => s.size?.[1] ?? 0);
    expect([high > 500, 3000 > high, long >= 3000]).toEqual([true, true, true]);
  });

  test("steps: a tap and a wait before the shot, and a step that can't run is the shot's error", async () => {
    const tap = `() => { const [n, set] = useState(0); return n ? <div style={{ width: 9, height: 400 }} /> : <button onClick={() => set(1)}>tap me</button>; }`;
    const steps = `{ default: [{ tap: "tap me" }, { wait: 10 }], bad: [{ tap: "nope" }] }`;
    put(
      root,
      "Tap.doc.tsx",
      `import { doc } from "@motus-kit/case"; import { useState } from "react";
      export default doc(${tap}, { variants: { bad: {} }, steps: ${steps} });`,
    );
    const b = await run.app.handlers["shot.capture"]?.({ refs: ["Tap", "Tap:bad"] }, ctx);
    expect(b?.shots[0]?.size?.[1]).toBeGreaterThan(399);
    expect(b?.shots[1]?.error?.message).toContain('step 1: nothing named "nope" to tap');
  });

  test("a caller that goes away drops what hadn't started, and the next run still works", async () => {
    const gone = new AbortController();
    gone.abort();
    const b = await run.app.handlers["shot.capture"]?.(
      { refs: ["Button:big"], fresh: false },
      { ...ctx, signal: gone.signal },
    );
    expect(b?.shots[0]?.error).toMatchObject({ code: Code.cancelled });
    expect((await shot("Button:big")).status).toBe("shot");
  });

  test("maps a viewer's error to the user's line", async () => {
    const js = run.app.web.manifest.docs.Throws?.js ?? "";
    const line =
      (await run.app.web.file(js)?.text())?.split("\n").findIndex((l) => l.includes("no luck")) ?? 0;
    const stack = `Error: no luck\n    at Throws (${run.app.url}/${js}:${line + 1}:9)`;
    const reply = await run.app.handlers["error.explain"]?.({ error: { message: "x", stack } }, ctx);
    expect(reply?.stack).toMatch(/^Error: no luck\n {4}at Throws \(Throws\.doc\.tsx:2:\d+\)$/);
  });

  test("a Suspense boundary shows its data, and one that never loads still shoots", async () => {
    put(
      root,
      "Report.doc.tsx",
      `import { doc } from "@motus-kit/case"; import { Suspense, use } from "react";
      const Body = (p: { data: Promise<string> }) => <b>{use(p.data)}</b>;
      const Report = (p: { data: Promise<string> }) => <Suspense fallback={<i>wait</i>}><Body data={p.data} /></Suspense>;
      export default doc(Report, { props: { data: Promise.resolve("ready") }, variants: { never: { data: new Promise(() => {}) } } });`,
    );
    const tree = async (ref: string) => readFileSync(join(root, (await shot(ref)).tree?.path ?? ""), "utf8");
    expect(await tree("Report")).toContain("ready");
    expect(await tree("Report:never")).toContain("wait");
  });

  test("a shot right after a save is never stale", async () => {
    for (let i = 0; i < 12; i++) {
      put(root, "Button.tsx", button(`rgb(${i * 20}, 0, 0)`));
      const s = await shot("Button");
      expect([i, s.status, s.error?.message]).toEqual([i, "shot", undefined]);
    }
  });

  test("a changed public file is a new shot", async () => {
    for (const r of [1, 2, 3]) {
      put(root, "public/face.svg", `<svg r="${r}"/>`);
      const s = await shot("Button");
      put(root, "public/face.svg", `<svg  r="${r}"/>`);
      expect((await shot("Button")).rev).not.toBe(s.rev);
    }
  });

  test("overrides survive a late report of an old save", async () => {
    for (let i = 0; i < 5; i++) {
      put(root, "Button.doc.tsx", doc(`Save ${i}`));
      if (i % 2) await shot("Button");
      const ref = { id: "Button" };
      await run.app.handlers["props.set"]?.({ ref, props: { title: `Set ${i}` } }, ctx);
      await Bun.sleep(150);
      expect((await shot("Button")).overrides).toBe(true);
    }
  });

  test("a provider that throws or won't build fails with its own error, then recovers", async () => {
    put(root, "case.provider.tsx", `${provider} throw new Error("boom");`);
    expect((await shot("Button")).error?.message).toBe("Error: boom");
    put(root, "case.provider.tsx", "const = ;");
    expect((await shot("Button")).error?.at).toBe("case.provider.tsx:1");
    put(root, "case.provider.tsx", provider);
    expect((await shot("Button")).error?.message).toBeUndefined();
  });
});
