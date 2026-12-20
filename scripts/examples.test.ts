// Every example project builds, and every variant in it can be shot.
import { describe, expect, setDefaultTimeout, test } from "bun:test";
import { cpSync, existsSync, readdirSync, readFileSync } from "node:fs";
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
/** Under --e2e and pnpm release open, a missing browser fails instead of skipping. */
const browser = Boolean(findBrowser("pinned")) || process.env.REQUIRE_BROWSER === "1";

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

  // The release gate: every variant shoots, has a committed baseline, and looks as it did.
  test.skipIf(!browser)("matches its baselines", async () => {
    const root = copy(name);
    const bases = [
      ...new Bun.Glob("**/.case/baseline").scanSync({
        cwd: join(EXAMPLES, name),
        dot: true,
        onlyFiles: false,
      }),
    ];
    for (const b of bases)
      if (!b.includes("node_modules")) cpSync(join(EXAMPLES, name, b), join(root, b), { recursive: true });
    // Fonts differ between systems: elsewhere, only the trees' roles and text must match.
    const same = bases.every((b) => {
      const env = join(EXAMPLES, name, b, "env.json");
      return !existsSync(env) || JSON.parse(readFileSync(env, "utf8")).web?.os === process.platform;
    });
    const run = await serve(await loadConfig(root), new Log());
    try {
      await run.app.start();
      const refs = run.app.docs.everyRef().map((r) => (r.variant ? `${r.id}:${r.variant}` : r.id));
      const b = await run.app.handlers["shot.capture"]?.({ refs, newEnv: !same }, { req: "" });
      const shots = b?.shots ?? [];
      expect(shots.length).toBe(refs.length);
      expect(shots.filter((s) => s.status === "error").map((s) => s.ref)).toEqual(
        BROKEN.filter((r) => refs.includes(r)),
      );
      const bad = shots.flatMap((s) => {
        if (s.status === "error") return [];
        const tree = s.tree?.path ?? "";
        const base = tree.replace(/(^|\/)\.case\/shots\//, "$1.case/baseline/");
        if (s.status === "skip" || !existsSync(join(EXAMPLES, name, base)))
          return [`${s.ref}: ${s.reason ?? "no committed baseline"}`];
        if (same) return s.diff || s.tree?.changes ? [`${s.ref}: changed`] : [];
        const bare = (f: string) => readFileSync(f, "utf8").replace(/ -?\d+,-?\d+ \d+x\d+/g, "");
        return bare(join(EXAMPLES, name, base)) === bare(join(root, tree)) ? [] : [`${s.ref}: tree changed`];
      });
      expect(bad).toEqual([]);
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
  expect(all.every((e) => e.platforms.join() === "react-native,web")).toBe(true);
  docs.close();
});

// Laid out like an app repo: the app's config reads docs from a design-system package beside it.
test("the complex-react-native example's docs load across its packages", async () => {
  const root = copy("complex-react-native");
  const docs = new Docs(await loadConfig(join(root, "apps/mobile")));
  await docs.scan();
  const all = docs.all();
  expect(all.map((e) => e.id)).toEqual(["Avatar", "RunCard", "StatTile", "Toggle"]);
  expect(all.flatMap((e) => e.error ?? [])).toEqual([]);
  docs.close();
});
