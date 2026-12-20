import { afterEach, beforeEach, expect, test } from "bun:test";
import { readFileSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Code, type Json, RpcError } from "@motus-kit/case";
import { bmp } from "../../../scripts/bmp";
import { project } from "../../../scripts/tmp";
import { readPng } from "./compare";
import { loadConfig } from "./config";
import type { Devices } from "./devices";
import { Docs } from "./docs";
import { type Bitmap, readBmp, writePng } from "./image";
import { Log } from "./log";
import { Native } from "./native";
import type { Client } from "./pool";
import { writeRegistry } from "./registry";
import { Shots } from "./shots";
import { hash } from "./util";

let root = "";
let native: Native;
let docs: Docs;
let screens: string[] = [];
let shades: Record<string, number> = {};
const job = { ref: { id: "Button" }, name: "Button", maxEdge: 1000 };
const sha = (s: string) => hash(s).slice(0, 12);
const source = () => join(root, "Button.tsx");
const shoot = async (fresh = true, capture?: "device" | "client") =>
  Promise.all(await native.shoot({ ...job, ...(capture ? { capture } : {}) }, "react-native", fresh));

type Fake = { client: Client; renders: Json[] };
/** What an app answers to `snapshot`: bytes, or an error. */
let snapshot: () => Uint8Array;
let snapshots: Json[] = [];
/** The timeout each render was given. */
let waits: (number | undefined)[] = [];
/** What an app says rendered. */
let tree: string | undefined;
function connect(id: string, device: string | undefined, ran: string, onRender = () => {}): Fake {
  const renders: Json[] = [];
  const client = {
    async call(method: string, params: Json, ms?: number) {
      if (method === "render") waits.push(ms);
      if (method === "snapshot") {
        snapshots.push(params);
        return snapshot();
      }
      renders.push(params);
      onRender();
      const rect = { x: 10, y: 10, width: 20, height: 10 };
      return { rev: "", rect, scale: 1, settle: 1, ...(tree === undefined ? {} : { tree }) };
    },
    notify() {},
  } as unknown as Client;
  const info = {
    id,
    target: "react-native",
    rev: "",
    role: "capture",
    ...(device ? { device } : {}),
  } as const;
  native.hello(client, info, { "Button.tsx": sha(ran) });
  return { client, renders };
}

beforeEach(async () => {
  root = project({
    "package.json": '{"dependencies":{"react-native":"1"}}',
    "Button.tsx": "v1",
    "Button.doc.tsx": `import { doc } from "@motus-kit/case"; import { Button } from "./Button"; export default doc(Button, { props: {} });`,
  });
  const config = await loadConfig(root);
  docs = new Docs(config);
  await docs.scan();
  screens = [];
  snapshots = [];
  waits = [];
  tree = undefined;
  snapshot = () => {
    throw new RpcError(Code.unknownMethod, "unknown method snapshot");
  };
  shades = {};
  const devices = {
    find: async () => undefined,
    async screen(d: string) {
      screens.push(d);
      await Bun.sleep(30);
      return readBmp(bmp(Array(60).fill(Array(60).fill(shades[d] ?? 0))));
    },
  };
  const log = new Log();
  native = new Native({ root, docs, shots: new Shots(root, config.out), log, devices }, 150, 0);
});
afterEach(() => {
  docs.close();
  rmSync(root, { recursive: true, force: true });
});

test("no app is a skip", async () => {
  expect(await shoot()).toEqual([
    { ref: "Button", target: "react-native", status: "skip", reason: "no client" },
  ]);
});

test("shot, then cached, then same", async () => {
  const a = connect("rn-1", "D1", "v1");
  const [first] = await shoot();
  expect(first).toMatchObject({ status: "shot", size: [20, 10], client: "rn-1" });
  expect(first?.path).toBe(".case/shots/Button/react-native/default.png");
  expect((await shoot())[0]?.status).toBe("cached");
  native.ran(a.client, { [join(root, "Lazy.tsx")]: sha("x") });
  expect((await shoot())[0]?.status).toBe("cached");
  writeFileSync(source(), "v2");
  native.ran(a.client, { "Button.tsx": sha("v2") });
  expect((await shoot())[0]?.status).toBe("same");
});

test("waits for the app to run the saved code", async () => {
  const a = connect("rn-1", "D1", "v1");
  writeFileSync(source(), "v2");
  setTimeout(() => native.ran(a.client, { "Button.tsx": sha("v2") }), 60);
  expect((await shoot())[0]?.status).toBe("shot");
  expect(a.renders.length).toBe(1);
});

test("code that never arrives is not fresh, unless asked for", async () => {
  connect("rn-1", "D1", "v1");
  writeFileSync(source(), "v2 and more");
  const [s] = await shoot();
  expect(s?.error?.code).toBe(Code.notFresh);
  expect(s?.error?.message).toMatch(/^not fresh: Button.tsx saved \d\.\ds ago, no reload from rn-1$/);
  expect((await shoot(false))[0]?.status).toBe("shot");
});

test("older text run long after the save is Metro's cache: fails at once, says how to fix", async () => {
  writeFileSync(source(), "v2");
  const past = new Date(Date.now() - 60_000);
  utimesSync(source(), past, past);
  connect("rn-1", "D1", "v1");
  const t = performance.now();
  const [s] = await shoot();
  expect(s?.error?.message).toMatch(
    /the app ran an older copy from Metro's cache; restart Metro with --clear$/,
  );
  expect(performance.now() - t).toBeLessThan(1000);
});

test("a save while rendering renders again", async () => {
  const a = connect("rn-1", "D1", "v1", () => {
    if (a.renders.length > 1) return;
    writeFileSync(source(), "v2 saved");
    setTimeout(() => native.ran(a.client, { "Button.tsx": sha("v2 saved") }), 30);
  });
  expect((await shoot())[0]?.status).toBe("shot");
  expect(a.renders.length).toBe(2);
});

test("two devices shoot at once, into their own folders", async () => {
  shades = { "AAAAAAAA-1": 10, "BBBBBBBB-2": 200 };
  connect("rn-1", "AAAAAAAA-1", "v1");
  connect("rn-2", "BBBBBBBB-2", "v1");
  const shots = await shoot();
  expect(shots.map((s) => s.path)).toEqual([
    ".case/shots/Button/react-native-AAAAAAAA/default.png",
    ".case/shots/Button/react-native-BBBBBBBB/default.png",
  ]);
  expect(shots.map((s) => s.device)).toEqual(["AAAAAAAA-1", "BBBBBBBB-2"]);
  expect(shots[0]?.sha).not.toBe(shots[1]?.sha);
});

test("--device picks one app by udid or name, and keeps its folder", async () => {
  const { devices } = (native as unknown as { d: { devices: Devices } }).d;
  devices.describe = async (u) => ({ device: u.startsWith("A") ? "iPhone 17" : "iPhone 16" });
  connect("rn-1", "AAAAAAAA-1", "v1");
  connect("rn-2", "BBBBBBBB-2", "v1");
  const by = async (device: string) =>
    Promise.all(await native.shoot({ ...job, device }, "react-native", true));
  expect((await by("BBBBBBBB-2")).map((s) => s.device)).toEqual(["BBBBBBBB-2"]);
  expect((await by("iphone 17")).map((s) => s.client)).toEqual(["rn-1"]);
  expect((await by("Pixel 9"))[0]?.reason).toBe("no client on Pixel 9; apps are on iPhone 17, iPhone 16");
});

test("--appearance goes to the app, into its own folder; --timeout bounds the render", async () => {
  const a = connect("rn-1", "D1", "v1");
  const [light] = await shoot();
  const [dark] = await Promise.all(
    await native.shoot({ ...job, appearance: "dark", timeout: 9000 }, "react-native", true),
  );
  expect(dark).toMatchObject({
    status: "shot",
    appearance: "dark",
    path: ".case/shots/Button/react-native-dark/default.png",
  });
  expect(light?.path).toBe(".case/shots/Button/react-native/default.png");
  expect(a.renders.at(-1)).toMatchObject({ appearance: "dark" });
  expect(a.renders[0]).not.toHaveProperty("appearance");
  expect(waits).toEqual([5000, 9000]);
});

test("one device shoots one ref at a time", async () => {
  connect("rn-1", "D1", "v1");
  let on = 0;
  const devices = (native as unknown as { d: { devices: { screen(d: string): Promise<Bitmap> } } }).d.devices;
  const real = devices.screen;
  devices.screen = async (d) => {
    expect(++on).toBe(1);
    const data = await real(d);
    on--;
    return data;
  };
  const all = [1, 2, 3].map((n) => native.shoot({ ...job, name: `Button:${n}` }, "react-native", true));
  const shots = await Promise.all((await Promise.all(all)).flat());
  expect(shots.map((s) => s.status)).toEqual(["shot", "shot", "shot"]);
});

test("an app off any simulator says so", async () => {
  connect("rn-1", undefined, "v1");
  expect((await shoot())[0]?.error?.message).toBe("rn-1 is on no device this machine can shoot");
});

test("the app reloading in the middle is followed", async () => {
  const a = connect("rn-1", "D1", "v1", () => {
    if (a.renders.length > 1) return;
    native.gone(a.client);
    connect("rn-2", "D1", "v1");
  });
  const [s] = await shoot();
  expect(s?.status).toBe("shot");
});

test("the registry lists docs and is rewritten only when the list changes", async () => {
  const config = await loadConfig(root);
  const file = join(root, ".case/registry.ts");
  writeRegistry(config, docs, "http://x:1");
  const text = readFileSync(file, "utf8");
  expect(text).toContain('export const url = "http://x:1";');
  expect(text).toContain('"Button": () => require("../Button.doc.tsx"),');
  rmSync(file);
  writeRegistry(config, docs, "http://x:1");
  const { mtimeMs } = statSync(file);
  await Bun.sleep(5);
  writeRegistry(config, docs, "http://x:1");
  expect(statSync(file).mtimeMs).toBe(mtimeMs);
});

test("the app takes its own picture, unless the device is asked for", async () => {
  connect("ios-1", "D1", "v1");
  snapshot = () => Uint8Array.of(1, 2, 3);
  const [own] = await shoot();
  expect(own?.status).toBe("shot");
  expect([...readFileSync(join(root, own?.path ?? ""))]).toEqual([1, 2, 3]);
  expect(snapshots).toEqual([{ rect: { x: 2, y: 2, width: 36, height: 26 }, maxEdge: 1000 }]);
  expect(screens).toEqual([]);
  expect((await shoot(true, "device"))[0]?.status).toBe("shot");
  expect(screens).toEqual(["D1"]);
  expect(snapshots.length).toBe(1);
});

test("an app that can't is shot from outside, unless it was asked to", async () => {
  connect("rn-1", "D1", "v1");
  expect((await shoot())[0]?.status).toBe("shot");
  expect(screens).toEqual(["D1"]);
  expect((await shoot(true, "client"))[0]?.error?.message).toBe("this app can't take its own picture");
  expect(screens).toEqual(["D1"]);
});

test("a picture that failed is an error, not a picture of the device", async () => {
  connect("ios-1", "D1", "v1");
  snapshot = () => {
    throw new RpcError(Code.capture, "rendered off the screen");
  };
  expect((await shoot())[0]?.error?.message).toBe("rendered off the screen");
  expect(screens).toEqual([]);
});

test("what rendered is kept beside the picture, and a change in it is one", async () => {
  const a = connect("ios-1", "D1", "v1");
  tree = 'button "Save" 0,0 60x50';
  const [first] = await shoot();
  expect(first?.tree).toEqual({ path: ".case/shots/Button/react-native/default.tree.txt" });
  expect(readFileSync(join(root, first?.tree?.path ?? ""), "utf8")).toBe(`${tree}\n`);
  writeFileSync(source(), "v2");
  native.ran(a.client, { "Button.tsx": sha("v2") });
  tree = 'button "Send" 0,0 60x50';
  const [next] = await shoot();
  expect(next?.tree?.changes?.length).toBeGreaterThan(0);
  expect((await shoot())[0]).toMatchObject({ status: "cached", tree: { path: first?.tree?.path } });
});

test("a picture the app made too big is shrunk to the longest edge", async () => {
  connect("rn-1", "D1", "v1");
  const big = writePng({ width: 40, height: 20, data: new Uint8Array(40 * 20 * 3).fill(200) });
  snapshot = () => big;
  const [own] = await native.shoot({ ...job, maxEdge: 10 }, "react-native", true).then((p) => Promise.all(p));
  const png = readPng(readFileSync(join(root, own?.path ?? "")));
  expect([png.width, png.height, png.data[0]]).toEqual([10, 5, 200]);
  expect(screens).toEqual([]);
});
