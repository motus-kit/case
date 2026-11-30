import { afterEach, beforeEach, expect, test } from "bun:test";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Code, type Json, RpcError } from "@motus-kit/case";
import { bmp } from "../../../../scripts/bmp";
import { project } from "../../../../scripts/tmp";
import { loadConfig } from "../config";
import { Docs } from "../docs";
import { readBmp } from "../image";
import { Log } from "../log";
import { Native } from "../native";
import type { Client } from "../pool";
import { Shots } from "../shots";
import { hash } from "../util";

const DOC = `struct ButtonDoc: CaseDoc {
  struct Props: Codable { var title = "Save"; var tone: Tone = .plain }
  static let variants: [String: Props] = ["loud": .init(tone: .loud)]
  func body(_ p: Props) -> some View { Text(p.title) }
}`;
const TONE = "enum Tone: String, Codable { case plain, loud }";
const job = { ref: { id: "Button" }, name: "Button", maxEdge: 1000 };

let root = "";
let native: Native;
let docs: Docs;
let renders: Json[] = [];
const write = (name: string, text: string) => writeFileSync(join(root, name), text);
const read = (name: string) => readFileSync(join(root, name), "utf8");
const shoot = async (fresh = true) => (await Promise.all(await native.shoot(job, "ios", fresh)))[0];

/** The app, built from what is on disk. */
function launch() {
  const client = {
    async call(method: string, params: Json) {
      if (method === "snapshot") throw new RpcError(Code.unknownMethod, "");
      renders.push(params);
      return { rev: "", rect: { x: 10, y: 10, width: 20, height: 10 }, scale: 1, settle: 1 };
    },
    notify() {},
  } as unknown as Client;
  const info = { id: "ios-1", target: "ios", rev: "", role: "capture", device: "D1" } as const;
  const files = { "Tone.swift": hash(read("Tone.swift")).slice(0, 12) };
  native.hello(client, info, files, undefined, { "Button.doc.swift": read("Button.doc.swift") });
}

beforeEach(async () => {
  root = project({ "case.config.ts": "export default {}", "Button.doc.swift": DOC, "Tone.swift": TONE });
  const config = await loadConfig(root);
  docs = new Docs(config);
  await docs.scan();
  renders = [];
  const devices = {
    find: async () => undefined,
    screen: async () => readBmp(bmp(Array(60).fill(Array(60).fill(0)))),
  };
  native = new Native({ root, docs, shots: new Shots(root, config.out), log: new Log(), devices }, 50, 0);
  launch();
});
afterEach(() => {
  docs.close();
  rmSync(root, { recursive: true, force: true });
});

test("the app gets every prop, and a props edit needs no rebuild", async () => {
  expect((await shoot())?.status).toBe("shot");
  expect((await shoot())?.status).toBe("cached");
  write("Button.doc.swift", DOC.replace("Save", "Send it"));
  expect((await shoot())?.status).toBe("same");
  expect(renders.map((r) => (r as { props: Json }).props)).toEqual([
    { title: "Save", tone: "plain" },
    { title: "Send it", tone: "plain" },
  ]);
  expect(await native.outdated()).toEqual([]);
});

test("a prop added needs a rebuild, and status says so", async () => {
  write("Button.doc.swift", DOC.replace('"Save";', '"Save"; var n = 1;'));
  expect((await shoot(false))?.error).toEqual({
    code: Code.staleSchema,
    message: "Button.doc.swift: Props changed; rebuild the app",
  });
  expect(await native.outdated()).toEqual([{ id: "Button" }]);
  launch();
  expect((await shoot())?.status).toBe("shot");
});

test("code the app was not built from is not fresh, unless asked for", async () => {
  write("Button.doc.swift", DOC.replace("Text(p.title)", "Label(p.title)"));
  expect((await shoot())?.error).toEqual({
    code: Code.notFresh,
    message: "not fresh: Button.doc.swift changed beyond its props; rebuild the app",
  });
  expect((await shoot(false))?.status).toBe("shot");
  write("Button.doc.swift", `${DOC} // a comment`);
  expect((await shoot(false))?.error).toBeUndefined();
  write("Tone.swift", `${TONE} extension Tone {}`);
  expect((await shoot())?.error?.message).toMatch(/^not fresh: Tone.swift saved .* rebuild the app$/);
});

test("a doc the app never had", async () => {
  write("New.doc.swift", DOC.replace("ButtonDoc", "NewDoc"));
  await docs.scan();
  const [s] = await Promise.all(await native.shoot({ ...job, name: "New", ref: { id: "New" } }, "ios", true));
  expect(s?.error).toEqual({
    code: Code.staleSchema,
    message: "New.doc.swift is not in the app; rebuild the app",
  });
});
