// pnpm binary [--install [dir]]: the CLI as one file, dist/casekit. --install also puts it in ~/.local/bin.
import { chmodSync, copyFileSync, mkdirSync, renameSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..");
// Workers are loaded by path, so each is an entry point of its own.
const ENTRIES = ["cli/src/main.ts", "server/src/eval.worker.ts", "server/src/schema.worker.ts"];

/** Embedded files keep their path from the root: workerPath in server/src/util.ts counts on that. */
export async function binary(outfile: string, target?: string): Promise<string> {
  const p = Bun.spawn(
    [
      ...[process.execPath, "build", "--compile", "--minify", "--root", ".", "--outfile", outfile],
      ...(target ? [`--target=${target}`] : []),
      // Without splitting, every command loads the whole server: status took 27 ms, with it 17.
      "--splitting",
      // Package folders are found by package.json and tsconfig; a project's .env and bunfig are not ours.
      ...["--compile-autoload-package-json", "--compile-autoload-tsconfig"],
      ...["--no-compile-autoload-dotenv", "--no-compile-autoload-bunfig"],
      ...ENTRIES.map((e) => `packages/${e}`),
    ],
    { cwd: ROOT, stdout: "ignore", stderr: "pipe" },
  );
  const err = await new Response(p.stderr).text();
  if (await p.exited) throw new Error(err.trim());
  // Bun's own signature runs, but codesign calls it invalid.
  if (process.platform === "darwin" && !target?.includes("linux")) {
    const signed = Bun.spawnSync(["codesign", "-f", "-s", "-", outfile]);
    if (!signed.success) throw new Error(signed.stderr.toString().trim());
  }
  return outfile;
}

/** A rename, not a write in place: macOS kills a signed program whose file changed. */
export function install(from: string, dir: string): string {
  mkdirSync(dir, { recursive: true });
  const to = join(dir, "casekit");
  const temp = `${to}.${process.pid}`;
  copyFileSync(from, temp);
  chmodSync(temp, 0o755);
  renameSync(temp, to);
  return to;
}

if (import.meta.main) {
  const [flag, dir = join(homedir(), ".local/bin")] = process.argv.slice(2);
  if (flag && flag !== "--install") throw new Error(`unknown flag ${flag}`);
  const file = await binary(join(ROOT, "dist/casekit"));
  console.log(`${(Bun.file(file).size / 1e6).toFixed(0)} MB ${flag ? install(file, dir) : file}`);
  if (flag && !Bun.which("casekit")) console.log(`hint: add ${dir} to your PATH`);
}
