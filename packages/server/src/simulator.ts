// iOS simulators, through what Xcode and macOS ship.
import { readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Code, RpcError } from "@motus-kit/case";
import { $ } from "bun";
import { type Bitmap, readBmp } from "./image";

let next = 0;

export const simulators = {
  // A simulator's apps are processes of this Mac, and their path names the simulator.
  async find(port: number): Promise<string | undefined> {
    const pids = await $`lsof -nP -iTCP:${port} -Fp`.quiet().nothrow().text();
    for (const pid of pids.match(/\d+/g) ?? []) {
      const path = await $`ps -o command= -p ${pid}`.quiet().nothrow().text();
      const id = /CoreSimulator\/Devices\/([0-9A-F-]{36})\//.exec(path)?.[1];
      if (id) return id;
    }
    return undefined;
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
