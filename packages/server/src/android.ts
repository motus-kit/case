import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { Code, RpcError } from "@motus-kit/case";
import { type Bitmap, readRaw } from "./image";

/** Where Android Studio puts it. */
const PLACES = ["Library/Android/sdk", "Android/Sdk"];

export function findAdb(): string | undefined {
  const studio = PLACES.map((p) => join(homedir(), p, "platform-tools/adb"));
  return Bun.which("adb") ?? studio.find((p) => existsSync(p));
}

export class Android {
  #track: Bun.Subprocess<"ignore", "pipe", "ignore"> | undefined;
  #ready = new Set<string>();

  constructor(private readonly adb = findAdb()) {}

  /** Watches for devices. Called again, it starts over only if adb went away. */
  reach(port: number): void {
    if (!this.adb || this.#track) return;
    const track = Bun.spawn([this.adb, "track-devices"], {
      stdin: "ignore",
      stdout: "pipe",
      stderr: "ignore",
    });
    this.#track = track;
    this.#read(track.stdout, port)
      .catch(() => {})
      .finally(() => {
        if (this.#track !== track) return;
        this.#track = undefined;
        this.#ready.clear();
      });
  }

  /** Each message is its length in four hex digits, then a line per device. */
  async #read(out: ReadableStream<Uint8Array>, port: number): Promise<void> {
    let text = "";
    for await (const bytes of out) {
      text += new TextDecoder().decode(bytes);
      for (let end = messageEnd(text); end !== undefined && text.length >= end; end = messageEnd(text)) {
        this.#seen(text.slice(4, end), port);
        text = text.slice(end);
      }
    }
  }

  #seen(list: string, port: number): void {
    const online = new Set([...list.matchAll(/^(\S+)\tdevice$/gm)].map((m) => m[1] ?? ""));
    for (const serial of this.#ready) if (!online.has(serial)) this.#ready.delete(serial);
    for (const serial of online) {
      if (this.#ready.has(serial)) continue;
      this.#ready.add(serial);
      this.#connect(serial, port).catch(() => this.#ready.delete(serial));
    }
  }

  /** An app can't know its serial, and reads it from here. It tries the port until the last step. */
  async #connect(serial: string, port: number): Promise<void> {
    await this.#run(serial, "shell", "setprop", "debug.case.serial", serial);
    await this.#run(serial, "reverse", `tcp:${port}`, `tcp:${port}`);
  }

  async describe(serial: string): Promise<Record<string, string>> {
    const prop = async (k: string) =>
      new TextDecoder().decode(await this.#run(serial, "shell", "getprop", k)).trim();
    return {
      device: await prop("ro.product.model"),
      os: `Android ${await prop("ro.build.version.release")}`,
    };
  }

  async screen(serial: string): Promise<Bitmap> {
    return readRaw(await this.#run(serial, "exec-out", "screencap"));
  }

  async #run(serial: string, ...args: string[]): Promise<Uint8Array> {
    if (!this.adb) throw new RpcError(Code.capture, "adb is not on PATH");
    const p = Bun.spawn([this.adb, "-s", serial, ...args], {
      stdin: "ignore",
      stdout: "pipe",
      stderr: "pipe",
    });
    const [out, error] = await Promise.all([
      // Bun's own bytes() is no Uint8Array when the stream is long.
      new Response(p.stdout).arrayBuffer(),
      Bun.readableStreamToText(p.stderr),
      p.exited,
    ]);
    if (p.exitCode) throw new RpcError(Code.capture, `adb: ${error.trim()}`);
    return new Uint8Array(out);
  }

  close(): void {
    this.#track?.kill();
    this.#track = undefined;
  }
}

const messageEnd = (text: string): number | undefined =>
  text.length < 4 ? undefined : 4 + Number.parseInt(text.slice(0, 4), 16);
