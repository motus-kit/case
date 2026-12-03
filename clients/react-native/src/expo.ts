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

type Log = { info(event: string, message: string): void };

/** What case's server loads for a platform's previews: where they live, and how to stop it. */
export class Expo {
  private started: Promise<string> | undefined;
  private proc?: Subprocess;
  private out = "";

  constructor(
    private readonly root: string,
    private readonly log: Log,
  ) {}

  /** The app's origin, once Expo answers. Started on the first call. */
  url(): Promise<string> {
    this.started ??= this.start().catch((e) => {
      this.started = undefined;
      throw e;
    });
    return this.started;
  }

  private async start(): Promise<string> {
    const app = findApp(this.root);
    if (!app)
      throw new Error("No React Native app here: case looks for a metro.config.js that uses withCase.");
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
    while (
      !(
        await fetch(`${url}/status`)
          .then((r) => r.text())
          .catch(() => "")
      ).includes("running")
    ) {
      if (proc.exitCode !== null) throw new Error(`Expo stopped:\n${this.out.slice(-2000)}`);
      await Bun.sleep(200);
    }
    this.log.info("expo", `ready at ${url}`);
    return url;
  }

  /** The tail of Expo's output, for an error that says why. */
  private async keep(s: ReadableStream<Uint8Array>) {
    const text = new TextDecoder();
    for await (const chunk of s) this.out = (this.out + text.decode(chunk, { stream: true })).slice(-8000);
  }

  stop() {
    this.proc?.kill();
  }
}

export const previews = (root: string, log: Log) => new Expo(root, log);
