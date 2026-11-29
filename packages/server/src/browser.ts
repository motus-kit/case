// Chrome over --remote-debugging-pipe: no port, no handshake, nobody else can attach.
import { closeSync, mkdirSync } from "node:fs";
import type { Found } from "./install";

type Reply = {
  id?: number;
  method?: string;
  sessionId?: string;
  result?: Record<string, unknown>;
  error?: { message: string };
};
type Pending = { resolve(v: Record<string, unknown>): void; reject(e: Error): void };

const FLAGS = [
  "--remote-debugging-pipe",
  "--headless",
  "--force-color-profile=srgb",
  "--font-render-hinting=none",
  "--disable-lcd-text",
  "--hide-scrollbars",
  "--mute-audio",
  "--disable-background-timer-throttling",
  "--disable-renderer-backgrounding",
  "--disable-backgrounding-occluded-windows",
  "--no-first-run",
  "--disable-extensions",
  "--disable-sync",
  "--disable-background-networking",
  "--disable-component-update",
];

export class Browser {
  onEvent: (method: string, sessionId: string | undefined) => void = () => {};
  onExit: () => void = () => {};
  #proc: ReturnType<typeof Browser.spawn>;
  #out: { write(s: string): unknown; flush(): unknown };
  #next = 1;
  #pending = new Map<number, Pending>();
  #closed = false;

  static spawn(path: string, profile: string) {
    mkdirSync(profile, { recursive: true });
    // Chrome in a container runs as root and has no user namespace.
    const root = process.getuid?.() === 0 ? ["--no-sandbox"] : [];
    return Bun.spawn([path, ...FLAGS, ...root, `--user-data-dir=${profile}`], {
      stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"],
    });
  }

  constructor(found: Found, profile: string) {
    this.#proc = Browser.spawn(found.path, profile);
    const [write, read] = [this.#proc.stdio[3], this.#proc.stdio[4]];
    if (typeof write !== "number" || typeof read !== "number") throw new Error("no debugging pipe");
    this.#out = Bun.file(write).writer();
    void this.#read(Bun.file(read).stream());
    void this.#proc.exited.then(() => this.#gone());
  }

  get pid(): number {
    return this.#proc.pid;
  }

  async #read(stream: ReadableStream<Uint8Array>): Promise<void> {
    const decoder = new TextDecoder();
    let rest = "";
    try {
      for await (const chunk of stream) {
        rest += decoder.decode(chunk, { stream: true });
        const parts = rest.split("\0");
        rest = parts.pop() ?? "";
        for (const p of parts) this.#message(JSON.parse(p) as Reply);
      }
    } catch {
      // The pipe closes with the process.
    }
    this.#gone();
  }

  #message(m: Reply): void {
    if (m.id === undefined) {
      if (m.method) this.onEvent(m.method, m.sessionId);
      return;
    }
    const p = this.#pending.get(m.id);
    this.#pending.delete(m.id);
    if (m.error) p?.reject(new Error(m.error.message));
    else p?.resolve(m.result ?? {});
  }

  #gone(): void {
    if (this.#closed) return;
    this.#closed = true;
    for (const p of this.#pending.values()) p.reject(new Error("browser exited"));
    this.#pending.clear();
    this.onExit();
  }

  send(method: string, params: object = {}, sessionId?: string): Promise<Record<string, unknown>> {
    if (this.#closed) return Promise.reject(new Error("browser exited"));
    const id = this.#next++;
    return new Promise((resolve, reject) => {
      this.#pending.set(id, { resolve, reject });
      this.#out.write(`${JSON.stringify({ id, method, params, sessionId })}\0`);
      this.#out.flush();
    });
  }

  async open(url: string): Promise<{ session: string; target: string }> {
    const { targetId } = await this.send("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await this.send("Target.attachToTarget", { targetId, flatten: true });
    const session = String(sessionId);
    await this.send(
      "Emulation.setEmulatedMedia",
      { features: [{ name: "prefers-reduced-motion", value: "reduce" }] },
      session,
    );
    await this.send("Page.enable", {}, session);
    await this.send("Inspector.enable", {}, session);
    await this.viewport(session, 1280, 800);
    await this.send("Page.navigate", { url }, session);
    return { session, target: String(targetId) };
  }

  viewport(session: string, width: number, height: number) {
    const m = { width, height, deviceScaleFactor: 2, mobile: false };
    return this.send("Emulation.setDeviceMetricsOverride", m, session);
  }

  async close(): Promise<void> {
    await Promise.race([this.send("Browser.close").catch(() => {}), Bun.sleep(500)]);
    this.#proc.kill();
    await this.#proc.exited;
    this.#gone();
    for (const fd of [3, 4])
      try {
        closeSync(Number(this.#proc.stdio[fd]));
      } catch {
        // Already closed.
      }
  }
}
