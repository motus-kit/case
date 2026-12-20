// iOS simulators, through what Xcode and macOS ship.
import { readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Code, RpcError } from "@motus-kit/case";
import { $ } from "bun";
import { type Bitmap, readBmp } from "./image";

let next = 0;
/** Each simulator's app, as found: what a crashed one is launched from again. */
const apps = new Map<string, string>();

export const simulators = {
  // A simulator's apps are processes of this Mac, and their path names the simulator.
  async find(port: number): Promise<string | undefined> {
    const pids = await $`lsof -nP -iTCP:${port} -Fp`.quiet().nothrow().text();
    for (const pid of pids.match(/\d+/g) ?? []) {
      const path = await $`ps -o command= -p ${pid}`.quiet().nothrow().text();
      const id = /CoreSimulator\/Devices\/([0-9A-F-]{36})\//.exec(path)?.[1];
      const app = /^(.*?\.app)\//.exec(path)?.[1];
      if (id && app) apps.set(id, app);
      if (id) return id;
    }
    return undefined;
  },
  /** Launches the app found on the device again; false when none was. */
  async relaunch(device: string): Promise<boolean> {
    const app = apps.get(device);
    if (!app) return false;
    const id = await $`plutil -extract CFBundleIdentifier raw -o - ${app}/Info.plist`
      .quiet()
      .nothrow()
      .text();
    return (
      id.trim() !== "" &&
      (await $`xcrun simctl launch ${device} ${id.trim()}`.quiet().nothrow()).exitCode === 0
    );
  },
  async describe(device: string): Promise<Record<string, string>> {
    const out = await $`xcrun simctl list devices -j`.quiet().nothrow().text();
    const all = (JSON.parse(out || "{}") as { devices?: Record<string, { udid: string; name: string }[]> })
      .devices;
    for (const [runtime, list] of Object.entries(all ?? {})) {
      const d = list.find((x) => x.udid === device);
      const os = /SimRuntime\.(\w+)-([\d-]+)$/.exec(runtime);
      if (d) return { device: d.name, os: os ? `${os[1]} ${os[2]?.replaceAll("-", ".")}` : runtime };
    }
    return {};
  },
  async screen(device: string): Promise<Bitmap> {
    // Xcode 27 takes "-" for a file name, so there is no reading it from stdout.
    const file = join(tmpdir(), `case-${process.pid}-${next++}.bmp`);
    try {
      const r = await $`xcrun simctl io ${device} screenshot --type=bmp ${file}`.quiet().nothrow();
      if (r.exitCode) throw new RpcError(Code.capture, `simctl: ${r.stderr.toString().trim()}`);
      return readBmp(readFileSync(file));
    } finally {
      rmSync(file, { force: true });
    }
  },
};
