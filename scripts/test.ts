// pnpm test [-u] [bun test args]: run tests with fixed inputs. -u rewrites golden files.
import { env } from "./env";
import { testFiles } from "./tests";

const args = process.argv.slice(2);
const update = args.includes("-u");
const rest = args.filter((a) => a !== "-u");
const isName = (a: string, i: number) => !a.startsWith("-") && rest[i - 1] !== "-t";
const names = rest.filter(isName);
const flags = rest.filter((a, i) => !isName(a, i));
const run = testFiles().filter((f) => !names.length || names.some((n) => f.includes(n)));
if (!run.length) throw new Error(`no test file matches ${names.join(" ")}`);
const p = Bun.spawn(["bun", "test", "--randomize", ...flags, ...run], {
  env: { ...env, ...(update ? { UPDATE_GOLDEN: "1" } : {}) },
  stdio: ["inherit", "inherit", "inherit"],
});
process.exit(await p.exited);
