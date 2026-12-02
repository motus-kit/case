import { expect, test } from "bun:test";
import { existsSync, readFileSync, utimesSync } from "node:fs";
import { project, put } from "../../../scripts/tmp";
import { running } from "../../cli/src/client";
import { start } from "./daemon";

test("a pid that now belongs to another program doesn't block a start", async () => {
  const root = project({ "case.config.ts": "export default { prewarm: false }" });
  // Alive, but no server: the one that wrote these files crashed.
  const other = process.ppid;
  const state = { pid: other, port: 1, socket: `${root}/.case/run/rpc.sock`, version: "0", root, started: 1 };
  put(root, ".case/run/server.json", JSON.stringify(state));
  const lock = put(root, ".case/run/server.lock", String(other));
  expect(await running(root)).toBeUndefined();
  // A fresh lock may be a server that is still starting.
  expect(await start({ cwd: root })).toBe(false);
  utimesSync(lock, 1, 1);
  const ran = start({ cwd: root });
  while ((await running(root))?.pid !== process.pid) await Bun.sleep(5);
  expect(readFileSync(lock, "utf8")).toBe(String(process.pid));
  utimesSync(lock, 1, 1);
  expect(await start({ cwd: root })).toBe(false);
  process.emit("SIGTERM");
  expect(await ran).toBe(true);
  expect(existsSync(lock)).toBe(false);
});
