// pnpm pack:npm [--all]: what npm gets, one folder per package in dist/npm. --all builds every platform's binary,
// else only this machine's. Publishes nothing.
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Glob } from "bun";
import { VERSION } from "../packages/core/src/index";
import { binary } from "./binary";

const ROOT = join(import.meta.dir, "..");
export const OUT = join(ROOT, "dist/npm");
export const PLATFORMS = ["darwin-arm64", "darwin-x64", "linux-arm64", "linux-x64"];
export const HERE = `${process.platform}-${process.arch}`;
const SOURCES = ["packages/core", "clients/web", "clients/react-native"];
const META = {
  version: VERSION,
  license: "MIT",
  homepage: "https://github.com/motus-kit/case",
  repository: { type: "git", url: "git+https://github.com/motus-kit/case.git" },
  publishConfig: { access: "public" },
};

type Package = {
  name: string;
  exports: Record<string, string>;
  dependencies?: Record<string, string>;
  [key: string]: unknown;
};
const json = (file: string, data: object) => writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);

/** Node and `moduleResolution: nodenext` want extensions, which tsc doesn't add. */
export const extensions = (code: string): string =>
  code.replace(/((?:from|import)\s*\(?\s*)"(\.\.?\/[^"]+)"/g, (all, head: string, path: string) =>
    /\.(js|css)$/.test(path) ? all : `${head}"${path}.js"`,
  );

/** package.json as published: built files, real versions. */
export function manifest(p: Package): object {
  const { private: _, devDependencies: _d, main: _m, exports, dependencies, ...rest } = p;
  const built = Object.entries(exports).map(([k, v]) => {
    const f = v.replace(/^\.\/src\/(.*)\.tsx?$/, "./dist/$1");
    return [k, f === v ? v : { types: `${f}.d.ts`, default: `${f}.js` }];
  });
  const main = p.name === "@motus-kit/case-react-native" ? { main: "./dist/index.js" } : {};
  const deps = Object.keys(dependencies ?? {}).map((d) => [d, VERSION]);
  const core = p.name === "@motus-kit/case";
  return {
    ...rest,
    ...META,
    ...main,
    exports: Object.fromEntries(built),
    ...(deps.length ? { dependencies: Object.fromEntries(deps) } : {}),
    ...(core ? { bin: { casekit: "bin/casekit.cjs" } } : {}),
    ...(core
      ? { optionalDependencies: Object.fromEntries(PLATFORMS.map((n) => [`@motus-kit/case-${n}`, VERSION])) }
      : {}),
  };
}

async function compile(to: string): Promise<void> {
  const config = join(OUT, "tsconfig.json");
  json(config, {
    extends: "../../tsconfig.base.json",
    compilerOptions: { noEmit: false, declaration: true, rootDir: ROOT, outDir: to },
    include: SOURCES.map((s) => `../../${s}/src/**/*`),
    exclude: ["../../**/*.test.ts"],
  });
  const p = Bun.spawn([join(ROOT, "node_modules/.bin/tsc"), "-p", config], { cwd: ROOT, stdout: "pipe" });
  const out = await new Response(p.stdout).text();
  rmSync(config);
  if (await p.exited) throw new Error(out.trim());
}

function pack(source: string, built: string): void {
  const from = join(ROOT, source);
  const p = JSON.parse(readFileSync(join(from, "package.json"), "utf8")) as Package;
  const to = join(OUT, p.name.slice("@motus-kit/".length));
  cpSync(join(built, source, "src"), join(to, "dist"), { recursive: true });
  for (const f of new Glob("**/*.css").scanSync(join(from, "src")))
    cpSync(join(from, "src", f), join(to, "dist", f));
  for (const f of new Glob("**/*.{js,ts}").scanSync(join(to, "dist"))) {
    const file = join(to, "dist", f);
    writeFileSync(file, extensions(readFileSync(file, "utf8")));
  }
  for (const f of ["bin", "metro.js", "transformer.js"])
    if (existsSync(join(from, f))) cpSync(join(from, f), join(to, f), { recursive: true });
  for (const f of ["README.md", "LICENSE"]) cpSync(join(ROOT, f), join(to, f));
  json(join(to, "package.json"), manifest(p));
}

async function platform(name: string): Promise<void> {
  const [os, cpu] = name.split("-");
  const to = join(OUT, `case-${name}`);
  mkdirSync(to, { recursive: true });
  cpSync(join(ROOT, "LICENSE"), join(to, "LICENSE"));
  await binary(join(to, "casekit"), name === HERE ? undefined : `bun-${name}`);
  json(join(to, "package.json"), {
    name: `@motus-kit/case-${name}`,
    description: `The casekit command for ${name}. Install @motus-kit/case instead.`,
    ...META,
    os: [os],
    cpu: [cpu],
    ...(os === "linux" ? { libc: ["glibc"] } : {}),
    files: ["casekit"],
  });
}

export async function all(platforms: string[]): Promise<void> {
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  const built = join(ROOT, "dist/.tsc");
  rmSync(built, { recursive: true, force: true });
  await compile(built);
  for (const s of SOURCES) pack(s, built);
  rmSync(built, { recursive: true });
  for (const n of platforms) await platform(n);
}

if (import.meta.main) {
  await all(process.argv.includes("--all") ? PLATFORMS : [HERE]);
  console.log(`${VERSION} ${OUT}`);
}
