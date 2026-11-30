// The pinned chrome-headless-shell, in one cache shared by every project.
import { existsSync, mkdirSync, renameSync, rmSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import pin from "./browser.json";
import { hash } from "./util";

const SYSTEM = [
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "google-chrome",
  "chromium",
];

export type Found = { path: string; name: string };

function platform(): keyof typeof pin.sha256 {
  if (process.platform === "darwin") return process.arch === "arm64" ? "mac-arm64" : "mac-x64";
  return process.arch === "arm64" ? "linux-arm64" : "linux64";
}

function pinnedPath(): string {
  const dir = join(homedir(), ".cache/case/browsers", pin.version);
  return join(dir, `chrome-headless-shell-${platform()}`, "chrome-headless-shell");
}

/** The browser to use, or undefined when the pinned one isn't downloaded yet. */
export function findBrowser(setting: string): Found | undefined {
  if (setting === "pinned") {
    const path = pinnedPath();
    return existsSync(path) ? { path, name: `chrome-headless-shell ${pin.version}` } : undefined;
  }
  if (setting !== "system") return existsSync(setting) ? { path: setting, name: setting } : undefined;
  const path = SYSTEM.map((p) => (p.startsWith("/") ? p : Bun.which(p))).find((p) => p && existsSync(p));
  return path ? { path, name: "system" } : undefined;
}

/** curl first: where IPv6 is broken, Bun's fetch tries each dead address in turn, 7-70 s before the first byte. */
async function download(url: string): Promise<Uint8Array> {
  const curl = Bun.which("curl");
  if (!curl) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`browser download failed: HTTP ${res.status}`);
    return res.bytes();
  }
  const p = Bun.spawn([curl, "-fsSL", "--retry", "2", url], { stdout: "pipe", stderr: "pipe" });
  const [data, err] = await Promise.all([
    new Response(p.stdout).arrayBuffer(),
    new Response(p.stderr).text(),
  ]);
  if (await p.exited) throw new Error(`browser download failed: ${err.trim()}`);
  return new Uint8Array(data);
}

/** Download, verify, unpack beside the final folder, then rename, so a killed install leaves nothing half done. */
export async function install(): Promise<Found> {
  const key = platform();
  const dest = join(homedir(), ".cache/case/browsers", pin.version);
  const temp = `${dest}.${process.pid}`;
  const zip = await download(`${pin.url}/${pin.version}/${key}/chrome-headless-shell-${key}.zip`);
  const sha = hash(zip);
  if (sha !== pin.sha256[key])
    throw new Error(`browser checksum mismatch: got ${sha}, pinned ${pin.sha256[key]}`);
  mkdirSync(temp, { recursive: true });
  await Bun.write(join(temp, "b.zip"), zip);
  const unzip = Bun.spawn(["unzip", "-q", "b.zip"], { cwd: temp, stdout: "ignore", stderr: "ignore" });
  const code = await unzip.exited;
  rmSync(join(temp, "b.zip"));
  if (code !== 0) throw new Error(`unzip failed (${code}); is unzip installed?`);
  if (existsSync(dest)) rmSync(temp, { recursive: true });
  else renameSync(temp, dest);
  const found = findBrowser("pinned");
  if (!found) throw new Error(`browser missing after install in ${dest}`);
  return found;
}
