// pnpm gen: writes the native clients' RPC types.
import { generated } from "../packages/gen/src/index";

for (const [file, text] of Object.entries(generated())) await Bun.write(file, text);
