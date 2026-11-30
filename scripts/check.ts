// pnpm check [--changed] [--json] [--e2e]: format, lint, own rules, types, tests. Prints failures only, then one summary.
// --e2e fails instead of skipping the browser tests when the pinned browser is missing.
import { existsSync, readFileSync } from "node:fs";
import { $, Glob } from "bun";
import { generated } from "../packages/gen/src/index";
import { env as fixed } from "./env";
import { type Failure, lintFile, lintPackageJson } from "./lint/rules";
import { parseBiome, parseTests, parseTypes } from "./parse";
import { checkSizes } from "./size";
import { testFiles } from "./tests";

const args = new Set(process.argv.slice(2));
const env = { ...fixed, ...(args.has("--e2e") ? { REQUIRE_BROWSER: "1" } : {}) };
const t0 = performance.now();

async function files(): Promise<string[]> {
  if (args.has("--changed")) {
    const out =
      await $`git diff --name-only --diff-filter=d main...HEAD && git diff --name-only --diff-filter=d HEAD`
        .quiet()
        .nothrow()
        .text();
    return [...new Set(out.split("\n").filter((f) => f && existsSync(f)))].sort();
  }
  const all = await Array.fromAsync(
    new Glob("{packages,clients,scripts}/**/*.{ts,tsx,json}").scan({ dot: false }),
  );
  return all.filter((f) => !f.includes("node_modules")).sort();
}

let seed = "";

async function run(name: string, cmd: string[], parse: (out: string) => Failure[]): Promise<Failure[]> {
  const p = Bun.spawn(cmd, { env, stdout: "pipe", stderr: "pipe" });
  const [out, err, code] = await Promise.all([
    new Response(p.stdout).text(),
    new Response(p.stderr).text(),
    p.exited,
  ]);
  const text = `${out}\n${err}`;
  seed ||= /--seed=(\d+)/.exec(text)?.[1] ?? "";
  if (code === 0) return [];
  const parsed = parse(text);
  if (parsed.length) return parsed;
  const tail = text.trim().replace(/\s+/g, " ").slice(-400);
  return [{ file: name, line: 0, rule: name, message: `exit ${code} ${tail}` }];
}

const list = await files();
const own = list.flatMap((f) =>
  f.endsWith("package.json") ? lintPackageJson(f) : /\.tsx?$/.test(f) ? lintFile(f) : [],
);
for (const [file, text] of Object.entries(generated()))
  if (!existsSync(file) || readFileSync(file, "utf8") !== text)
    own.push({ file, line: 1, rule: "gen-fresh", message: "differs from the contract; run pnpm gen" });
const changed = args.has("--changed");
const bin = "node_modules/.bin";
const biome = ["check", "--reporter=github", "--max-diagnostics=200", "--no-errors-on-unmatched"];
const results = await Promise.all([
  checkSizes(),
  run("biome", [`${bin}/biome`, ...biome, ...(changed ? list : ["."])], parseBiome),
  run("types", [`${bin}/tsgo`, "--noEmit", "--pretty", "false", "-p", "tsconfig.json"], parseTypes),
  run("test", ["bun", "test", "--randomize", ...testFiles()], parseTests),
]);
const key = (f: Failure) => `${f.file}\0${String(f.line).padStart(6, "0")}\0${f.rule}\0${f.message}`;
const failures = [...own, ...results.flat()].sort((a, b) => (key(a) < key(b) ? -1 : 1));
const ms = Math.round(performance.now() - t0);

if (args.has("--json")) {
  console.log(
    JSON.stringify({ ok: failures.length === 0, failures, summary: { files: list.length, seed, ms } }),
  );
} else {
  for (const f of failures) console.log(`${f.file}${f.line ? `:${f.line}` : ""} ${f.rule} ${f.message}`);
  console.log(`summary ${failures.length} failures ${list.length} files seed ${seed} ${ms}ms`);
}
process.exit(failures.length ? 1 : 0);
