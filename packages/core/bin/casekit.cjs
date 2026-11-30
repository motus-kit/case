#!/usr/bin/env node
// Runs the binary npm installed for this platform.
const { spawn } = require("node:child_process");

const name = `@motus-kit/case-${process.platform}-${process.arch}`;
let exe;
try {
  exe = require.resolve(`${name}/casekit`);
} catch {
  const why = "no build for this platform, or optional dependencies were skipped";
  process.stderr.write(`casekit: ${name} is not installed: ${why}\n`);
  process.exit(1);
}
const child = spawn(exe, process.argv.slice(2), { stdio: "inherit" });
// Ctrl-C reaches the child by itself.
process.on("SIGINT", () => {});
for (const s of ["SIGTERM", "SIGHUP"]) process.on(s, () => child.kill(s));
child.on("error", (e) => {
  process.stderr.write(`casekit: ${e.message}\n`);
  process.exit(1);
});
child.on("exit", (code, signal) => {
  if (!signal) process.exit(code);
  process.removeAllListeners(signal);
  process.kill(process.pid, signal);
});
