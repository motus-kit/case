// Every example project builds, and every variant in it can be shot.
import { describe, expect, setDefaultTimeout, test } from "bun:test";
import { cpSync, existsSync, readdirSync, readFileSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { loadConfig } from "../packages/server/src/config";
import { findBrowser } from "../packages/server/src/install";
import { Log } from "../packages/server/src/log";
import { serve } from "../packages/server/src/server";
import { staticBuild } from "../packages/server/src/static";
import { project } from "./tmp";

setDefaultTimeout(60_000);
const EXAMPLES = join(import.meta.dir, "../examples");
/** Docs that are meant to fail. */
const BROKEN = ["Price:broken"];

/** A copy, so a run leaves nothing behind and never meets a server already up there. */
function copy(name: string): string {
  const root = project();
  const from = join(EXAMPLES, name);
  for (const f of readdirSync(from))
    if (f === "node_modules") symlinkSync(join(from, f), join(root, f));
    else if (f !== ".case" && f !== "dist") cpSync(join(from, f), join(root, f), { recursive: true });
  return root;
}

const names = readdirSync(EXAMPLES).filter((n) => existsSync(join(EXAMPLES, n, "package.json")));

test("there are examples", () => expect(names).toContain("app"));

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

test("the runnable app bundles", async () => {
  const r = await Bun.build({ entrypoints: [join(EXAMPLES, "app/index.html")] });
  expect(r.success).toBe(true);
});
