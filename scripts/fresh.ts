// bun scripts/fresh.ts: the release check. A new project on a machine without Bun goes from `npm install` to a
// web shot, from empty caches. Packages come from dist/npm (`pnpm pack:npm` first), by a registry on this machine.
import { cpSync, existsSync, mkdirSync, readFileSync, symlinkSync } from "node:fs";
import { dirname, join } from "node:path";
import { OUT } from "./pack";
import { EXAMPLES, project } from "./tmp";

const LIMIT_S = 60;
const root = project({
  "app/package.json": '{ "private": true, "type": "module" }\n',
  "app/tsconfig.json": JSON.stringify({
    compilerOptions: {
      ...{ module: "preserve", target: "esnext", jsx: "react-jsx", strict: true, noEmit: true, types: [] },
    },
    include: ["src"],
  }),
});
const app = join(root, "app");
for (const f of ["Button.tsx", "Button.doc.tsx"])
  cpSync(join(EXAMPLES, "web/src", f), join(app, "src", f), { recursive: true });

async function sh(cwd: string, env: Record<string, string>, ...cmd: string[]): Promise<string> {
  const p = Bun.spawn(cmd, { cwd, env, stdout: "pipe", stderr: "pipe" });
  const [out, err] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text()]);
  if (await p.exited) throw new Error(`${cmd.join(" ")}\n${out}${err}`);
  return out + err;
}

/** npm asks for `/@motus-kit%2fcase`, then the tarball that answer names. */
const registry: Bun.Server<undefined> = Bun.serve({
  port: 0,
  async fetch(r): Promise<Response> {
    const path = decodeURIComponent(new URL(r.url).pathname);
    const name = path.slice("/@motus-kit/".length).replace(/\.tgz$/, "");
    const dir = join(OUT, name);
    if (!/^[a-z0-9-]+$/.test(name) || !existsSync(dir)) return new Response("{}", { status: 404 });
    const [tgz] = JSON.parse(await sh(root, env, "npm", "pack", dir, "--json")) as [
      { filename: string; integrity: string },
    ];
    if (path.endsWith(".tgz")) return new Response(Bun.file(join(root, tgz.filename)));
    const p = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
    const dist = { tarball: `${registry.url}@motus-kit/${name}.tgz`, integrity: tgz.integrity };
    const versions = { [p.version]: { ...p, dist } };
    return Response.json({ name: p.name, "dist-tags": { latest: p.version }, versions });
  },
});

// Only Node: no Bun, no pnpm, an empty home.
const node = dirname(Bun.which("node") ?? "");
const bin = join(root, "bin");
mkdirSync(bin);
for (const f of ["node", "npm", "npx"]) symlinkSync(join(node, f), join(bin, f));
const env = { PATH: `${bin}:/usr/bin:/bin`, HOME: join(root, "home"), CI: "1" };
mkdirSync(env.HOME);
await Bun.write(join(app, ".npmrc"), `@motus-kit:registry=${registry.url}\n`);
if (Bun.which("bun", { PATH: env.PATH })) throw new Error(`Bun is on ${env.PATH}`);

const start = performance.now();
const step = async (label: string, ...cmd: string[]) => {
  const t = performance.now();
  const out = await sh(app, env, ...cmd);
  console.log(`${((performance.now() - t) / 1000).toFixed(1)}s ${label}`);
  return out;
};
try {
  await step("install", "npm", "i", "react", "react-dom", "@motus-kit/case-web");
  await step("install -D", "npm", "i", "-D", "@motus-kit/case", "typescript@5", "@types/react");
  await step("init", "npx", "casekit", "init");
  const out = await step("shot", "npx", "casekit", "shot", "Button:danger");
  const s = (performance.now() - start) / 1000;
  if (!existsSync(join(app, "src/__screenshots__/Button/web/danger.png"))) throw new Error(`no shot\n${out}`);
  console.log(`${s.toFixed(1)}s in all, limit ${LIMIT_S}s`);
  if (s > LIMIT_S) process.exitCode = 1;
  // Not timed: the rest of what a package could break.
  await step("inspect", "npx", "casekit", "inspect", "Button");
  await step("build", "npx", "casekit", "build", "--out", "out");
  await step("types", "npx", "tsc", "-p", ".");
  const nodenext = ["--module", "nodenext", "--noEmit", "--skipLibCheck"];
  await Bun.write(join(app, "plain.ts"), 'import { doc } from "@motus-kit/case";\ndoc satisfies Function;\n');
  await step("nodenext types", "npx", "tsc", "plain.ts", ...nodenext);
  await step("node import", "node", "-e", "import('@motus-kit/case').then((m) => m.doc.call)");
} finally {
  await sh(app, env, "npx", "casekit", "stop").catch(() => {});
  registry.stop(true);
}
