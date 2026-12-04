// Every example project builds, and every variant in it can be shot.
import { describe, expect, setDefaultTimeout, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { loadConfig } from "../packages/server/src/config";
import { Docs } from "../packages/server/src/docs";
import { findBrowser } from "../packages/server/src/install";
import { Log } from "../packages/server/src/log";
import { serve } from "../packages/server/src/server";
import { staticBuild } from "../packages/server/src/static";
import { copy, EXAMPLES } from "./tmp";

setDefaultTimeout(60_000);
/** Docs that are meant to fail. */
const BROKEN = ["Price:broken"];

const has = (n: string, f: string) => existsSync(join(EXAMPLES, n, f));
// One with its own workspace isn't installed here.
const names = readdirSync(EXAMPLES).filter((n) => has(n, "package.json") && !has(n, "pnpm-workspace.yaml"));

test("there are examples", () => expect(names).toContain("app"));

// Building the app takes Xcode; reading its docs doesn't.
test("example swiftui reads", async () => {
  const docs = new Docs(await loadConfig(join(EXAMPLES, "swiftui")));
  await docs.scan();
  expect(docs.list().map((d) => [d.id, d.platforms, d.error])).toEqual([
    ["Banner", ["ios"], undefined],
    ["PillButton", ["ios"], undefined],
    ["Profile", ["ios"], undefined],
    ["Spinner", ["ios"], undefined],
  ]);
  docs.close();
});

describe.each(names)("example %s", (name) => {
  test("builds", async () => {
    const root = copy(name);
    const { docs } = await staticBuild(root, join(root, "out"));
    expect(docs).toBeGreaterThan(0);
    const m = JSON.parse(readFileSync(join(root, "out/manifest.json"), "utf8"));
    expect(m.error).toBeUndefined();
    expect(Object.values(m.docs as Record<string, { error?: string }>).filter((d) => d.error)).toEqual([]);
  });

  test.skipIf(!findBrowser("pinned"))("shoots", async () => {
    const run = await serve(await loadConfig(copy(name)), new Log());
    try {
      await run.app.start();
      const refs = run.app.docs.everyRef().map((r) => (r.variant ? `${r.id}:${r.variant}` : r.id));
      const b = await run.app.handlers["shot.capture"]?.({ refs }, { req: "" });
      expect(b?.shots.filter((s) => s.status === "error").map((s) => s.ref)).toEqual(
        BROKEN.filter((r) => refs.includes(r)),
      );
      expect(b?.shots.length).toBe(refs.length);
    } finally {
      await run.stop();
    }
  });
});

test.each(["app", "react-router"])("the runnable %s bundles", async (name) => {
  const r = await Bun.build({ entrypoints: [join(EXAMPLES, name, "index.html")] });
  expect(r.success).toBe(true);
});

// Shooting it needs a simulator; see docs/progress.md.
test("the expo example's docs load without its dependencies", async () => {
  const root = copy("expo");
  const docs = new Docs(await loadConfig(root));
  await docs.scan();
  const all = docs.all();
  expect(all.map((e) => e.id)).toEqual(["Button", "Card", "Pulse", "Stat"]);
  expect(all.flatMap((e) => e.error ?? [])).toEqual([]);
  expect(all.every((e) => e.platforms.join() === "react-native")).toBe(true);
  docs.close();
});
