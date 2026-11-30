// iOS simulators, through what Xcode and macOS ship.
import { readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Code, RpcError } from "@motus-kit/case";
import { $ } from "bun";

export type Devices = {
  /** The device the app on the other end of this local port runs on. */
  find(port: number): Promise<string | undefined>;
  /** Its whole screen, as a BMP. */
  screen(device: string): Promise<Uint8Array>;
};

let next = 0;

export const simulators: Devices = {
  // A simulator's apps are processes of this Mac, and their path names the simulator.
  async find(port) {
    const pids = await $`lsof -nP -iTCP:${port} -Fp`.quiet().nothrow().text();
    for (const pid of pids.match(/\d+/g) ?? []) {
      const path = await $`ps -o command= -p ${pid}`.quiet().nothrow().text();
      const id = /CoreSimulator\/Devices\/([0-9A-F-]{36})\//.exec(path)?.[1];
      if (id) return id;
    }
    return undefined;
  },
  async screen(device) {
    // Xcode 27 takes "-" for a file name, so there is no reading it from stdout.
    const file = join(tmpdir(), `case-${process.pid}-${next++}.bmp`);
    try {
      const r = await $`xcrun simctl io ${device} screenshot --type=bmp ${file}`.quiet().nothrow();
      if (r.exitCode) throw new RpcError(Code.capture, `simctl: ${r.stderr.toString().trim()}`);
      return readFileSync(file);
    } finally {
      rmSync(file, { force: true });
    }
  },
};
