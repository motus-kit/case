import { afterEach, beforeEach, expect, test } from "bun:test";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Android } from "./android";
import { readRaw } from "./image";

let dir: string;
let android: Android;

/** A device's screen: one red and one green pixel. */
const RAW = [2, 1, 1, 0].flatMap((n) => [n, 0, 0, 0]).concat([255, 0, 0, 255, 0, 255, 0, 255]);

function adb(track: string): void {
  const file = join(dir, "adb");
  const raw = RAW.map((n) => `\\${n.toString(8).padStart(3, "0")}`).join("");
  writeFileSync(
    file,
    `#!/bin/sh
echo "$*" >> ${dir}/calls
case "$*" in
  track-devices) ${track};;
  "-s big exec-out screencap") printf '\\000\\004\\000\\000\\000\\004\\000\\000\\001\\000\\000\\000\\000\\000\\000\\000'; head -c 4194304 /dev/zero;;
  "-s none exec-out screencap") echo "error: device 'none' not found" >&2; exit 1;;
  *screencap) printf '${raw}';;
esac
`,
  );
  chmodSync(file, 0o755);
  android = new Android(file);
}
const message = (s: string) => s.length.toString(16).padStart(4, "0") + s;
const calls = () => readFileSync(join(dir, "calls"), "utf8").trim().split("\n").filter(Boolean);
async function until(f: () => boolean): Promise<void> {
  for (let i = 0; i < 400 && !f(); i++) await Bun.sleep(10);
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "case-adb-"));
  writeFileSync(join(dir, "calls"), "");
});
afterEach(() => {
  android.close();
  rmSync(dir, { recursive: true, force: true });
});

test("a device gets the port and its serial once it is online", async () => {
  const list =
    message("e-1\toffline\n") + message("e-1\tdevice\n") + message("e-1\tdevice\ne-2\tunauthorized\n");
  adb(`printf '${list.replaceAll("\t", "\\t").replaceAll("\n", "\\n")}'; exec sleep 60`);
  android.reach(41234);
  android.reach(41234);
  await until(() => calls().length >= 3);
  expect(calls()).toEqual([
    "track-devices",
    "-s e-1 shell setprop debug.case.serial e-1",
    "-s e-1 reverse tcp:41234 tcp:41234",
  ]);
});

test("when adb ends, the next shot watches again", async () => {
  adb("exit 0");
  android.reach(1);
  await until(() => {
    android.reach(1);
    return calls().length > 1;
  });
  expect(calls().length).toBeGreaterThan(1);
});

test("the screen, and why there is none", async () => {
  adb("exit 0");
  const b = await android.screen("e-1");
  expect([b.width, b.height, b.order, b.row(0)]).toEqual([2, 1, [0, 1, 2], 16]);
  expect([...b.data.subarray(16, 19)]).toEqual([255, 0, 0]);
  // Larger than a pipe holds.
  const big = await android.screen("big");
  expect([big.width, big.data.length]).toEqual([1024, 4194320]);
  expect(android.screen("none")).rejects.toThrow("adb: error: device 'none' not found");
  expect(() => readRaw(Uint8Array.from(RAW.slice(0, 20)))).toThrow("half an image");
  expect(() => readRaw(new Uint8Array(20))).toThrow("no RGBA");
  expect(new Android("").screen("x")).rejects.toThrow("adb is not on PATH");
});
