// The app's own Expo for web, started by case's server on first use so React Native docs preview live.
import { readdirSync, readFileSync } from "node:fs";
import { createServer } from "node:net";
import { join } from "node:path";
import type { Subprocess } from "bun";

/** The app: the folder whose Metro config uses `withCase`, at the root or a few folders down. */
export function findApp(root: string, depth = 3): string | undefined {
  let names: string[];
  try {
    names = readdirSync(root);
  } catch {
    return undefined;
  }
  const config = names.find((n) => /^metro\.config\.[cm]?[jt]s$/.test(n));
  if (config && readFileSync(join(root, config), "utf8").includes("withCase")) return root;
  if (!depth) return undefined;
  for (const n of names) {
    if (n.startsWith(".") || n === "node_modules" || n === "ios" || n === "android") continue;
    const found = findApp(join(root, n), depth - 1);
    if (found) return found;
  }
  return undefined;
}

const freePort = () =>
  new Promise<number>((done, fail) => {
    const s = createServer().listen(0, "127.0.0.1", () => {
      const { port } = s.address() as { port: number };
      s.close(() => done(port));
    });
    s.on("error", fail);
  });

async function run(cmd: string[], cwd?: string): Promise<string> {
  const p = Bun.spawn(cmd, { ...(cwd ? { cwd } : {}), stdout: "pipe", stderr: "pipe" });
  const [out, err] = [await new Response(p.stdout).text(), await new Response(p.stderr).text()];
  if (await p.exited) throw new Error(`${cmd.slice(0, 3).join(" ")} failed: ${err.trim() || out.trim()}`);
  return out;
}

type Device = { udid: string; name: string; state: string; isAvailable: boolean };

/** A booted simulator with the app on it, else any booted one, else the first iPhone, booted and shown. */
async function simulator(bundle: string): Promise<string> {
  const list = JSON.parse(await run(["xcrun", "simctl", "list", "devices", "available", "-j"])) as {
    devices: Record<string, Device[]>;
  };
  const all = Object.values(list.devices).flat();
  const booted = all.filter((d) => d.state === "Booted");
  for (const d of booted)
    if (await run(["xcrun", "simctl", "get_app_container", d.udid, bundle]).catch(() => "")) return d.udid;
  if (booted[0]) return booted[0].udid;
  const phone = all.findLast((d) => d.name.startsWith("iPhone"));
  if (!phone) throw new Error("No iOS simulator: add one in Xcode.");
  await run(["xcrun", "simctl", "boot", phone.udid]);
  await run(["open", "-a", "Simulator"]);
  return phone.udid;
}

type Log = { info(event: string, message: string): void };

export class Expo {
  private started: Promise<string> | undefined;
  private proc?: Subprocess;
  private out = "";
  private app?: string;

  constructor(
    private readonly root: string,
    private readonly log: Log,
  ) {}

  url(): Promise<string> {
    this.started ??= this.start().catch((e) => {
      this.started = undefined;
      this.stop();
      throw e;
    });
    return this.started;
  }

  private async start(): Promise<string> {
    const app = findApp(this.root);
    if (!app)
      throw new Error("No React Native app here: case looks for a metro.config.js that uses withCase.");
    this.app = app;
    const port = await freePort();
    const cli = Bun.resolveSync("expo/bin/cli", app);
    this.log.info("expo", `starting ${app} on ${port}`);
    const proc = Bun.spawn(["node", cli, "start", "--port", String(port)], {
      cwd: app,
      stdout: "pipe",
      stderr: "pipe",
    });
    this.proc = proc;
    for (const s of [proc.stdout, proc.stderr]) void this.keep(s);
    const url = `http://localhost:${port}`;
    const until = Date.now() + 180_000;
    while (
      !(
        await fetch(`${url}/status`)
          .then((r) => r.text())
          .catch(() => "")
      ).includes("running")
    ) {
      if (proc.exitCode !== null || Date.now() > until)
        throw new Error(`Expo didn't start:\n${this.out.slice(-2000)}`);
      await Bun.sleep(200);
    }
    this.log.info("expo", `ready at ${url}`);
    return url;
  }

  /** The app on a simulator, as CaseHost alone, from this Expo: no route, no "Open in" dialog. */
  async launch(platform: string): Promise<void> {
    if (platform !== "ios") throw new Error(`--platform ${platform}: only ios for now`);
    const url = await this.url();
    const app = this.app as string;
    const cli = Bun.resolveSync("expo/bin/cli", app);
    const config = await run(["node", cli, "config", "--json", "--type", "public"], app);
    const bundle = (JSON.parse(config) as { ios?: { bundleIdentifier?: string } }).ios?.bundleIdentifier;
    if (!bundle) throw new Error("No ios.bundleIdentifier in the app's Expo config.");
    const udid = await simulator(bundle);
    // RCT_jsLocation is React Native's bundle host: without a dev client, --initialUrl alone doesn't pick the Metro.
    const args = ["--initialUrl", url, "-case", "1", "-RCT_jsLocation", new URL(url).host];
    await run(["xcrun", "simctl", "launch", "--terminate-running-process", udid, bundle, ...args]).catch(
      (e: Error) => {
        throw new Error(`${e.message}\nIs the dev build installed? Build it once: npx expo run:ios`);
      },
    );
    this.log.info("launch", `${bundle} on ${udid}`);
  }

  private async keep(s: ReadableStream<Uint8Array>) {
    const text = new TextDecoder();
    for await (const chunk of s) this.out = (this.out + text.decode(chunk, { stream: true })).slice(-8000);
  }

  stop() {
    this.proc?.kill();
  }
}

export const previews = (root: string, log: Log) => new Expo(root, log);
