// What .case/ holds, in one place. Only baseline/ is committed; everything else is made again.
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** Paths under the project root. */
export const CASE = {
  run: ".case/run",
  server: ".case/run/server.json",
  lock: ".case/run/server.lock",
  log: ".case/run/server.log",
  socket: ".case/run/rpc.sock",
  browser: ".case/cache/browser",
} as const;

const README = `# Made by case

Only baseline/ is committed. The rest is made again when it's gone.

baseline/<component>/<target>/<variant>.png   the approved look
shots/<component>/<target>/<variant>.png      the latest capture, and beside it when it differs:
  <variant>.diff.png    changed pixels in red
  <variant>.side.png    was | now | changed, in one picture
  <variant>.tree.txt    what rendered, as text
shots/<component>/<target>@<session>/         a --session's captures, held against the same baseline
cache/        shot index, prop types, the browser profile
run/          the running server: server.json, server.log, its socket
registry.ts   the docs a React Native app loads
`;

/** Where an older case kept things at the top of .case/; iCloud's "server 2.json" copies too. */
const OLD = /^(compare|browser-profile|rpc\.sock|server( \d+)?\.(json|lock|log(\.1)?))$/;

/** Writes the README and clears what an older case left, unless an older server still runs. */
export function tidy(root: string): void {
  const dir = join(root, ".case");
  const readme = join(dir, "README.md");
  if (!existsSync(readme) || readFileSync(readme, "utf8") !== README) writeFileSync(readme, README);
  try {
    const pid = Number(readFileSync(join(dir, "server.lock"), "utf8"));
    if (pid) process.kill(pid, 0);
    if (pid) return;
  } catch {
    // No older server: clear what it left.
  }
  for (const name of readdirSync(dir))
    if (OLD.test(name)) rmSync(join(dir, name), { recursive: true, force: true });
}
