// pnpm fix: apply format and safe lint fixes, then run check.
import { $ } from "bun";

await $`node_modules/.bin/biome check --write .`.quiet().nothrow();
process.exit((await $`bun scripts/check.ts`.nothrow()).exitCode);
