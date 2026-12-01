// What an agent reads about the example app, as text.
import { afterAll, beforeAll, setDefaultTimeout, test } from "bun:test";
import { cpSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import type { Client } from "../packages/cli/src/client";
import { type Io, main } from "../packages/cli/src/main";
import { loadConfig } from "../packages/server/src/config";
import { Log } from "../packages/server/src/log";
import { type Running, serve } from "../packages/server/src/server";
import { expectGolden } from "./golden";
import { project } from "./tmp";

setDefaultTimeout(60_000);
const EXAMPLE = join(import.meta.dir, "../examples/web");
let root = "";
let run: Running;

beforeAll(async () => {
  root = project({ "case.config.tsx": "export default { prewarm: false };" });
  cpSync(join(EXAMPLE, "src"), join(root, "src"), { recursive: true });
  symlinkSync(join(EXAMPLE, "node_modules"), join(root, "node_modules"));
  run = await serve(await loadConfig(root), new Log());
  await run.app.start();
});
afterAll(() => run.stop());

async function say(...args: string[]): Promise<string> {
  const lines: string[] = [];
  const out = (l: string) => void lines.push(l);
  const call = async (method: string, params: unknown) => {
    const f = (run.app.handlers as Record<string, (p: unknown, c: object) => unknown>)[method];
    return f?.(params, { req: "" });
  };
  const client = { root, call } as unknown as Client;
  const data: Io["data"] = (v, a) => {
    if (a.json) out(JSON.stringify(v, null, 2));
    return Boolean(a.json);
  };
  const code = await main(args, { cwd: root, client, out, err: out, data });
  return `$ casekit ${args.join(" ")}\n${lines.join("\n")}\nexit ${code}\n`;
}

test("inspect and ls --props on the example app", async () => {
  const text: string[] = [];
  for (const id of ["Button", "Card", "Field", "Dialog", "Tabs"]) text.push(await say("inspect", id));
  text.push(await say("inspect", "Button", "--json"), await say("inspect", "Nope"));
  text.push(await say("inspect", "Button", "--platform", "ios"), await say("ls", "--props"));
  expectGolden(import.meta.dir, "inspect", text.join("\n"));
});

test("set names the prop and the type it wants", async () => {
  const text: string[] = [];
  for (const args of [
    ["Button", "titel=Hi"],
    ["Button", "title=4"],
    ["Button", "title=Hi"],
    // Checked like a set, then nothing changes: the second run has no disabled.
    ["Button", "titel=Hi", "--dry-run"],
    ["Button", "disabled=true", "--dry-run", "--json"],
    ["Button", "title=Bye", "--dry-run", "--json"],
    ["Button", "title=Bye", "--dry-run"],
    // title=Hi is still set after this.
    ["Button", "--reset", "--dry-run"],
    ["Button", "disabled=true", "--dry-run", "--json"],
    // A session's props are its own: the viewer's title=Hi is not in them.
    ["Button", "disabled=true", "--session", "a", "--json"],
    ["Button", "title=Bye", "--session", "a"],
    ["Button", "disabled=true", "--dry-run", "--json"],
    ["Button", "title=x", "--session", "no/slash"],
  ])
    text.push(await say("set", ...args));
  expectGolden(import.meta.dir, "inspect-set", text.join("\n"));
});
