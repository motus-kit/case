// pnpm test [-u] [bun test args]: run tests with fixed inputs. -u rewrites golden files.
import { env } from "./env";

const args = process.argv.slice(2);
const update = args.includes("-u");
const rest = args.filter((a) => a !== "-u");
const p = Bun.spawn(["bun", "test", "--randomize", ...rest], {
  env: { ...env, ...(update ? { UPDATE_GOLDEN: "1" } : {}) },
  stdio: ["inherit", "inherit", "inherit"],
});
process.exit(await p.exited);
