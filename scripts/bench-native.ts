// pnpm bench:native [--ci]: what the server and the clients cost for React Native, iOS and Android, with no device.
// An app stand-in speaks the real protocol over the real socket and answers at once, so the numbers are
// the server's and the wire's. The app's own render and picture are in docs/spikes/native-capture.md.
import { readFileSync, rmSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { $ } from "bun";
import { contract, fillCode, Peer, revive, type ServerMethods } from "../packages/core/src/index";
import { diff } from "../packages/server/src/compare";
import { crop, readBmp, writePng } from "../packages/server/src/image";
import { compile } from "../packages/server/src/jsx";
import { kotlin } from "../packages/server/src/scan/kotlin";
import { scan } from "../packages/server/src/scan/scan";
import { swift } from "../packages/server/src/scan/swift";
import { bmp } from "./bmp";
import { EXAMPLES, project, put } from "./tmp";

const slack = process.argv.includes("--ci") ? 3 : 1;
const ROOT = join(import.meta.dir, "..");
const CLI = join(ROOT, "packages/cli/src/main.ts");
const DOCS = 20;
type Row = { name: string; value: number; unit: string; budget?: number };
const rows: Row[] = [];

const sorted = (xs: number[]) => xs.toSorted((a, b) => a - b);
const median = (xs: number[]) => sorted(xs)[xs.length >> 1] ?? 0;
function add(name: string, value: number, unit = "ms", budget?: number): void {
  if (process.argv.includes("--verbose")) console.error(name, value);
  rows.push({ name, value, unit, ...(budget === undefined ? {} : { budget }) });
}
async function time(n: number, f: (i: number) => unknown): Promise<number> {
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const t = performance.now();
    await f(i);
    out.push(performance.now() - t);
  }
  return median(out);
}
/** Per call of something too quick to time once. */
async function each(n: number, f: (i: number) => unknown): Promise<number> {
  const t = performance.now();
  for (let i = 0; i < n; i++) await f(i);
  return (performance.now() - t) / n;
}

// A component's picture as an app sends it: 390 by 200 points at 3x, some flat UI and some text-like noise.
function picture(width: number, height: number, seed: number): Uint8Array {
  const data = new Uint8Array(width * height * 3).fill(245);
  for (let y = 60; y < height - 60; y += 3)
    for (let x = 60 + (seed % 7); x < width - 60; x += 2)
      data.fill((x * y + seed) % 200, (y * width + x) * 3, (y * width + x) * 3 + 3);
  return writePng({ width, height, data });
}
const W = 1170;
const H = 600;

// In process: the parts each shot or edit runs, without the CLI or a socket.
const swiftDoc = readFileSync(join(EXAMPLES, "swiftui/App/Profile.doc.swift"), "utf8");
const ktDoc = readFileSync(
  join(EXAMPLES, "compose/app/src/main/kotlin/com/example/app/Profile.doc.kt"),
  "utf8",
);
const tsxDoc = readFileSync(join(EXAMPLES, "web/src/Card.doc.tsx"), "utf8");
add("ios: read a Swift doc", await each(200, () => scan(swiftDoc, swift)), "ms", 2);
add("android: read a Kotlin doc", await each(200, () => scan(ktDoc, kotlin)), "ms", 2);
add("server: read fill JSX from a doc", await each(500, () => fillCode(tsxDoc)), "ms", 0.5);
const jsx = `<>\n  <Button title="Later" tone="quiet" />\n  <Button title="Invite" />\n</>`;
add(
  "server: compile JSX typed in the viewer",
  await each(500, () => compile("footer", { $jsx: jsx })),
  "ms",
  1,
);
const props = {
  title: "Invite team",
  onPress: { $action: "onPress" },
  footer: { $slot: "One" },
  logo: { $asset: "./l.png" },
};
const slots: Record<string, unknown> = { footer: { One: () => null, Two: () => null } };
// What a host does with the overrides before each render: callbacks, fills, assets.
const hostProps = (run?: (js: string) => unknown) =>
  Object.fromEntries(Object.entries(props).map(([k, v]) => [k, revive(v, slots[k], run)]));
add("react-native host: props for a render", (await each(20000, () => hostProps())) * 1000, "µs", 50);
// The web host runs typed JSX as the server compiled it, with the doc's imports in scope.
const typed = compile("footer", { $jsx: jsx }) as { $js: string };
const h = (...xs: unknown[]) => xs;
const run = (js: string) => new Function("h", "F", "Button", `return (${js});`)(h, "F", "Button");
add(
  "web host: run typed JSX for a render",
  (await each(5000, () => revive(typed, undefined, run))) * 1000,
  "µs",
  100,
);
const a = picture(W, H, 1);
const b = picture(W, H, 2);
// The same bytes skip this; any other picture is read pixel by pixel and marked.
add("server: compare a shot with its baseline", await time(15, () => diff(a, b)), "ms", 60);
add("server: encode a shot (PNG)", await time(15, (i) => picture(W, H, i)), "ms", 80);
// A whole iPhone screen, as simctl gives it, cut down to the component: the device path, when the app can't.
const screen = bmp(Array.from({ length: 2556 }, (_, y) => Array(1179).fill(y < 600 ? 0xf5f5f5 : 0xffffff)));
add(
  "server: cut a shot from a device screen",
  await time(9, () => writePng(crop(readBmp(screen), { x: 0, y: 0, width: 1170, height: 600 }, 2000))),
  "ms",
  120,
);

// Over the socket: a running server and an app stand-in per target.
const cli = (root: string, ...args: string[]) => $`bun ${CLI} ${args}`.cwd(root).quiet().nothrow();
type Target = "react-native" | "ios" | "android";
function app(url: string, target: Target, png: () => Uint8Array): Promise<() => void> {
  const ws = new WebSocket(`${url.replace(/^http/, "ws")}/rpc`);
  ws.binaryType = "arraybuffer";
  const peer: Peer<ServerMethods, typeof contract.client> = new Peer(
    contract.client,
    {
      render: () => ({ rev: "", rect: { x: 0, y: 0, width: 390, height: 200 }, scale: 3, settle: 0 }),
      snapshot: () => png(),
    },
    undefined,
    (data) => ws.send(data),
  );
  ws.onmessage = (e: MessageEvent<string | ArrayBuffer>) =>
    peer.receive(typeof e.data === "string" ? e.data : new Uint8Array(e.data));
  return new Promise((done, fail) => {
    ws.onerror = () => fail(new Error(`${target}: can't connect to ${url}`));
    ws.onopen = async () => {
      const me = {
        target,
        role: "capture" as const,
        rev: "",
        protocol: contract.protocol,
        files: {},
        device: `bench-${target}`,
      };
      await peer.call("client.hello", me);
      done(() => ws.close());
    };
  });
}

const tsx = (i: number) => ({
  [`B${i}.tsx`]: `export const B${i} = (p: { title: string }) => null;`,
  [`B${i}.doc.tsx`]: `import { doc } from "@motus-kit/case"; import { B${i} } from "./B${i}";
    export default doc(B${i}, { props: { title: "${i}" } });`,
});
const native = (from: string, ext: string) => (i: number) => ({
  [`B${i}.doc.${ext}`]: readFileSync(from, "utf8").replaceAll("Profile", `B${i}`),
});
const projects: Record<Target, (i: number) => Record<string, string>> = {
  "react-native": tsx,
  ios: native(join(EXAMPLES, "swiftui/App/Profile.doc.swift"), "swift"),
  android: native(join(EXAMPLES, "compose/app/src/main/kotlin/com/example/app/Profile.doc.kt"), "kt"),
};

type Shot = { status: string; ms?: number; error?: { message: string } };
for (const [target, files] of Object.entries(projects) as [Target, (i: number) => Record<string, string>][]) {
  const root = project({
    "case.config.ts": "export default { prewarm: false };",
    "package.json": target === "react-native" ? '{"dependencies":{"react-native":"1"}}' : "{}",
  });
  for (let i = 0; i < DOCS; i++) for (const [f, text] of Object.entries(files(i))) put(root, f, text);
  symlinkSync(join(ROOT, "examples/web/node_modules"), join(root, "node_modules"));
  const status = await cli(root, "status", "--json");
  const { url } = status.json() as { url: string };
  let n = 0;
  const close = await app(url, target, () => picture(W, H, n++));
  const shoot = async (...args: string[]) => {
    const out = await cli(root, "shot", ...args, "--target", target, "--json");
    const shots = [out.json()].flat() as Shot[];
    const bad = shots.find((s) => s.status === "error" || s.status === "skip");
    if (bad) throw new Error(`${target}: ${JSON.stringify(bad)}\n${out.stderr}`);
    return shots;
  };
  const key = target === "react-native" ? "title" : "name";
  add(`${target}: ${DOCS} docs, --all, first`, await time(1, () => shoot("--all")), "ms", 800);
  add(`${target}: ${DOCS} docs, --all, cached`, await time(5, () => shoot("--all")), "ms", 80);
  add(`${target}: shot, cached`, await time(9, () => shoot("B0")), "ms", 60);
  // The loop a person or agent runs: change a prop, look. Each round is a new picture.
  const server: number[] = [];
  const sets: number[] = [];
  add(
    `${target}: props edit to shot`,
    await time(15, async (i) => {
      const t = performance.now();
      await cli(root, "set", "B0", `${key}=r${i}`);
      sets.push(performance.now() - t);
      const [s] = await shoot("B0");
      if (s?.status !== "shot") throw new Error(`${target}: ${s?.status}, not a new shot`);
      server.push(s.ms ?? 0);
    }),
    "ms",
    120,
  );
  add(`${target}: of which casekit set`, median(sets), "ms", 60);
  add(`${target}: of which the shot, in the server`, median(server), "ms", 30);
  close();
  await cli(root, "stop");
  rmSync(root, { recursive: true, force: true });
}

let over = 0;
for (const r of rows) {
  const max = (r.budget ?? Number.POSITIVE_INFINITY) * (r.unit === "ms" ? slack : 1);
  const bad = r.value > max;
  if (bad) over++;
  const value = `${r.value.toFixed(r.value < 20 ? 2 : 0)} ${r.unit}`;
  console.log(`${bad ? "OVER" : "ok  "} ${r.name.padEnd(46)} ${value.padStart(10)}  < ${max} ${r.unit}`);
}
process.exit(over ? 1 : 0);
