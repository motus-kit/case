// The browser and its capture pages. Launches on demand, closes when idle, replaces what crashes.
import { join } from "node:path";
import { type ClientMethods, Code, type Peer, RpcError, type ServerMethods } from "@motus-kit/case";
import { Browser } from "./browser";
import type { Config } from "./config";
import { findBrowser, install } from "./install";
import { CASE } from "./layout";
import type { Log } from "./log";
import { single } from "./util";

type Methods = "call" | "notify" | "close" | "receive";
export type Client = Pick<Peer<ClientMethods, ServerMethods, unknown>, Methods>;
export type Page = {
  name: string;
  session: string;
  client: Client;
  clientId: string;
  width: number;
  appearance?: string | undefined;
};
type Slot = { session: string; target: string; page?: Page; busy: boolean };
type Waiter = { resolve(p: Page): void; reject(e: Error): void };

const CONNECT = 10_000;
const PAGES = 4;

export class Pool {
  #browser: Browser | undefined;
  #pages = new Map<string, Slot>();
  #waiting: Waiter[] = [];
  #hello = new Map<string, (c: Client, id: string) => void>();
  #idle: ReturnType<typeof setTimeout> | undefined;
  #next = 1;
  url = "";
  state = "not started";
  launch = single(() => this.#launch());

  constructor(
    private readonly config: Config,
    private readonly log: Log,
  ) {}

  /** The browser a capture runs in, known before it launches, so a cached shot can match. */
  get browser(): string {
    return findBrowser(this.config.browser)?.name ?? this.config.browser;
  }

  async #launch(): Promise<void> {
    if (this.#browser) return;
    let found = findBrowser(this.config.browser);
    if (!found && this.config.browser === "pinned") {
      this.state = "downloading";
      this.log.info("browser", "downloading the pinned chrome-headless-shell");
      found = await install();
    }
    if (!found) throw new RpcError(Code.capture, `no browser at "${this.config.browser}"`);
    const started = Date.now();
    const browser = new Browser(found, join(this.config.root, CASE.browser));
    this.#browser = browser;
    browser.onExit = () => this.#exited(browser);
    browser.onEvent = (method, session) => {
      if (method === "Inspector.targetCrashed" && session) this.#crashed(session);
    };
    try {
      await Promise.all(Array.from({ length: PAGES }, () => this.#open(browser)));
    } catch (e) {
      // Half a pool would leave later shots waiting for pages that never come.
      if (this.#browser === browser) await this.close("failed to start");
      throw e;
    }
    this.state = found.name;
    this.log.info("browser", `${found.name} pages ${PAGES} ${Date.now() - started}ms`);
  }

  async #open(browser: Browser): Promise<void> {
    const name = `page-${this.#next++}`;
    const connected = new Promise<[Client, string]>((resolve, reject) => {
      const timer = setTimeout(() => reject(new RpcError(Code.capture, `${name} never connected`)), CONNECT);
      this.#hello.set(name, (c, id) => {
        clearTimeout(timer);
        resolve([c, id]);
      });
    });
    connected.catch(() => {});
    const { session, target } = await browser.open(`${this.url}/frame.html?capture=${name}`);
    const slot: Slot = { session, target, busy: false };
    this.#pages.set(name, slot);
    const [client, clientId] = await connected;
    slot.page = { name, session, client, clientId, width: 1280 };
    // A page that reloads says hello again; keep the newest connection.
    this.#hello.set(name, (c, id) => {
      slot.page = { name, session, client: c, clientId: id, width: slot.page?.width ?? 1280 };
      if (!slot.busy) this.#serve();
    });
    this.#serve();
  }

  hello(name: string, client: Client, id: string): void {
    this.#hello.get(name)?.(client, id);
  }

  /** The page's current connection, after a reload replaced it. */
  current(p: Page): Page | undefined {
    return this.#pages.get(p.name)?.page;
  }

  /** Wait for a page whose connection dropped to say hello again. */
  async reconnected(p: Page): Promise<Page | undefined> {
    const end = Date.now() + 3000;
    while (Date.now() < end) {
      const now = this.current(p);
      if (!now) return undefined;
      if (now.client !== p.client) return now;
      await Bun.sleep(10);
    }
    return undefined;
  }

  async acquire(): Promise<Page> {
    clearTimeout(this.#idle);
    await this.launch();
    return new Promise((resolve, reject) => {
      this.#waiting.push({ resolve, reject });
      this.#serve();
    });
  }

  release(p: Page): void {
    const slot = this.#pages.get(p.name);
    if (slot) slot.busy = false;
    this.#serve();
    if (this.#waiting.length || [...this.#pages.values()].some((s) => s.busy)) return;
    clearTimeout(this.#idle);
    const ms = this.config.idle.browser;
    if (Number.isFinite(ms)) this.#idle = setTimeout(() => void this.close("idle"), ms);
  }

  get queue(): number {
    return this.#waiting.length;
  }

  #serve(): void {
    for (const slot of this.#pages.values()) {
      if (slot.busy || !slot.page) continue;
      const w = this.#waiting.shift();
      if (!w) return;
      slot.busy = true;
      w.resolve(slot.page);
    }
  }

  async setWidth(p: Page, width: number): Promise<void> {
    if (p.width === width) return;
    await this.#browser?.viewport(p.session, width, 800);
    p.width = width;
  }

  /** prefers-color-scheme as the OS would set it; unset, the browser's own. */
  async setAppearance(p: Page, appearance: string | undefined): Promise<void> {
    if (p.appearance === appearance || !this.#browser) return;
    const features = [{ name: "prefers-color-scheme", value: appearance ?? "" }];
    await this.#browser.send("Emulation.setEmulatedMedia", { features }, p.session);
    p.appearance = appearance;
  }

  async screenshot(p: Page, clip: object, beyond: boolean): Promise<Uint8Array> {
    if (!this.#browser) throw new RpcError(Code.capture, "browser is not running");
    const params = { format: "png", clip, optimizeForSpeed: true, captureBeyondViewport: beyond };
    const { data } = await this.#browser.send("Page.captureScreenshot", params, p.session);
    return Uint8Array.fromBase64(String(data));
  }

  /** A page that hangs is closed and replaced. */
  async replace(p: Page): Promise<void> {
    const slot = this.#pages.get(p.name);
    if (!slot) return;
    const closed = this.#browser?.send("Target.closeTarget", { targetId: slot.target });
    await Promise.race([closed?.catch(() => {}), Bun.sleep(500)]);
    this.#crashed(slot.session);
  }

  #crashed(session: string): void {
    const name = [...this.#pages].find(([, s]) => s.session === session)?.[0];
    if (!name) return;
    this.log.warn("browser", `${name} is gone, replacing it`);
    this.#pages.get(name)?.page?.client.close("page crashed");
    this.#drop(name);
    const b = this.#browser;
    if (b) this.#open(b).catch((e: Error) => this.#failed(b, e));
  }

  /** The replacement never came up. With no pages left, nobody would serve the queue. */
  #failed(b: Browser, e: Error): void {
    this.log.error("browser", e.message);
    if (this.#browser !== b || [...this.#pages.values()].some((s) => s.page)) return;
    const waiting = this.#waiting.splice(0);
    for (const w of waiting) w.reject(e);
    this.close("no pages").catch(() => {});
  }

  #drop(name: string): void {
    this.#pages.delete(name);
    this.#hello.delete(name);
  }

  #exited(b: Browser): void {
    if (this.#browser !== b) return;
    this.log.warn("browser", "exited, will relaunch on demand");
    this.#reset();
    const waiting = this.#waiting.splice(0);
    for (const w of waiting) this.acquire().then(w.resolve, w.reject);
  }

  #reset(): void {
    this.#browser = undefined;
    this.state = "closed";
    for (const [name, s] of this.#pages) {
      s.page?.client.close("browser exited");
      this.#drop(name);
    }
  }

  async close(why = "stop"): Promise<void> {
    clearTimeout(this.#idle);
    const b = this.#browser;
    if (!b) return;
    this.#reset();
    this.log.info("browser", `closed ${why}`);
    await b.close();
  }
}
