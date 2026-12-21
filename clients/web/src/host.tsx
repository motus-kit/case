// Loads docs and renders one at a time. Shared by capture pages and viewer frames.
import {
  type Doc,
  type Infer,
  type Json,
  type Manifest,
  play,
  type RenderError,
  type Run,
  revive,
  type Step,
  slotProps,
  stepsOf,
} from "@motus-kit/case";
import { Component, type ComponentType, createElement, Fragment, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { player } from "./steps";

type Props = Record<string, Json>;
export type Target = { id: string; variant?: string; props?: Props; width?: number };
export type Outcome = {
  rect: { x: number; y: number; width: number; height: number };
  settle: number;
  error?: Infer<typeof RenderError>;
};
export type Provider = ComponentType<{ children: ReactNode }>;
type ManifestData = Infer<typeof Manifest>;

// A viewer frame (data-view) is sized by the page and never scrolls itself. While it draws, or as its doc
// grows, it is briefly shorter than its content; iOS gives a touch over a frame that can scroll to the frame,
// so the page under the finger wouldn't move.
const STYLE = `
html,body{margin:0;background:transparent}
body{padding:16px}
#case{display:inline-block;max-width:100%;vertical-align:top}
#case[data-width]{display:block}
html[data-view]{overflow-y:hidden}
html[data-view] body{display:grid;grid-template-columns:minmax(0,1fr);justify-items:center}
html[data-still] *,html[data-still] *::before,html[data-still] *::after{
  animation-duration:0s!important;animation-delay:0s!important;animation-iteration-count:1!important;
  transition-duration:0s!important;transition-delay:0s!important;caret-color:transparent!important;scroll-behavior:auto!important}`;

class Boundary extends Component<{ onError(e: Error, stack: string): void; children?: ReactNode }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override componentDidCatch(e: Error, info: { componentStack?: string | null }) {
    this.props.onError(e, info.componentStack ?? "");
  }
  override render() {
    return this.state.failed ? null : this.props.children;
  }
}

const restart = (): Promise<never> => {
  location.reload();
  return new Promise(() => {});
};
const frame = () => new Promise((r) => requestAnimationFrame(r));
type Scope = Record<string, unknown>;
type Loaded = { doc: Doc; scope: Scope; provider?: Provider | undefined };

const runner =
  (scope: Scope): Run =>
  (js) => {
    const names = Object.keys(scope);
    return new Function("h", "F", ...names, `return (${js});`)(
      createElement,
      Fragment,
      ...names.map((n) => scope[n]),
    );
  };

export function propsOf(doc: Doc, variant?: string, overrides?: Props, run?: Run): Record<string, unknown> {
  const slots = (doc.slots ?? {}) as Record<string, unknown>;
  return {
    ...doc.props,
    ...slotProps(slots),
    ...(variant && variant !== "default" ? doc.variants?.[variant] : {}),
    ...Object.fromEntries(Object.entries(overrides ?? {}).map(([k, v]) => [k, revive(v, slots[k], run)])),
  };
}

export class Host {
  #manifest: Promise<ManifestData>;
  #box = document.createElement("div");
  #root: ReturnType<typeof createRoot>;
  #links = new Map<string, HTMLLinkElement>();
  #mounts = 0;
  #error: Outcome["error"];

  constructor(
    private readonly provider: Provider | (Provider | undefined)[] | undefined,
    still: boolean,
    private readonly failed?: Error,
  ) {
    const style = document.createElement("style");
    style.textContent = STYLE;
    document.head.prepend(style);
    if (still) document.documentElement.dataset.still = "";
    this.#box.id = "case";
    document.body.append(this.#box);
    const keep = (e: unknown) => {
      this.#error ??= toError(e as Error);
    };
    this.#root = createRoot(this.#box, { onCaughtError: () => {}, onUncaughtError: keep });
    this.#manifest = this.#fetch();
  }

  async #fetch(): Promise<ManifestData> {
    const r = await fetch("./manifest.json", { cache: "no-store" });
    const m = (await r.json()) as ManifestData;
    // A build finished between this page and its manifest: its code is older than the rev it would report.
    const has = (q: string) => document.querySelector(q);
    if (m.main && !has(`script[src="./${m.main}"]`)) return restart();
    if (m.css && !has(`link[href="./${m.css}"]`)) return restart();
    return m;
  }

  /** Take a new build. Reloads the page when the provider, React or a public file changed. */
  async reload(): Promise<string> {
    const old = await this.#manifest;
    this.#manifest = this.#fetch();
    const now = await this.#manifest;
    if (now.main !== old.main || now.css !== old.css || now.assets !== old.assets) {
      await restart();
    }
    return now.rev;
  }

  onResize(f: (rect: Outcome["rect"]) => void): void {
    new ResizeObserver(() => f(bounds(this.#box))).observe(this.#box);
  }

  async rev(): Promise<string> {
    return (await this.#manifest).rev;
  }

  async #load(id: string): Promise<Loaded> {
    const m = await this.#manifest;
    const entry = m.docs[id];
    if (!entry?.js) throw new Error(entry?.error ?? m.error ?? `no doc ${id}`);
    const [mod] = await Promise.all([
      import(new URL(entry.js, document.baseURI).href) as Promise<{ default: Doc; __caseScope?: Scope }>,
      this.#css(entry.css),
    ]);
    const p = this.provider;
    return {
      doc: mod.default,
      scope: mod.__caseScope ?? {},
      provider: Array.isArray(p) ? p[entry.provider ?? 0] : p,
    };
  }

  /** Only this doc's stylesheet is on, so docs can't style each other. */
  async #css(href?: string): Promise<void> {
    for (const [h, l] of this.#links) l.disabled = h !== href;
    if (!href || this.#links.has(href)) return;
    const link = Object.assign(document.createElement("link"), { rel: "stylesheet", href: `./${href}` });
    this.#links.set(href, link);
    document.head.append(link);
    await new Promise((r) => {
      link.onload = r;
      link.onerror = r;
    });
  }

  /** `fresh` remounts, so a shot never sees state left by the last one. */
  async render(target: Target, fresh: boolean): Promise<Outcome> {
    // A boundary that caught stays down; mount again so the error is seen again.
    const again = fresh || Boolean(this.#error);
    let grow = false;
    let steps: Step[] = [];
    this.#error = undefined;
    try {
      if (this.failed) throw this.failed;
      const { doc, scope, provider: P } = await this.#load(target.id);
      const width = target.width ?? doc.canvas?.width;
      this.#box.style.width = width ? `${width}px` : "";
      this.#box.toggleAttribute("data-width", Boolean(width));
      grow = doc.canvas?.height === "content";
      steps = stepsOf(doc, target.variant);
      const tall = doc.canvas?.height;
      this.#box.style.height = typeof tall === "number" ? `${tall}px` : tall ? `${innerHeight}px` : "";
      document.body.style.padding = target.width ? "0" : "";
      document.body.style.justifyItems = doc.canvas?.align === "start" ? "start" : "";
      const key = again ? String(++this.#mounts) : `${target.id}:${target.variant}`;
      const el = createElement(
        doc.component as ComponentType<object>,
        propsOf(doc, target.variant, target.props, runner(scope)),
      );
      const onError = (e: Error, componentStack: string) => {
        this.#error = { ...toError(e), componentStack };
      };
      const tree = P ? <P>{el}</P> : el;
      flushSync(() => this.#root.render(createElement(Boundary, { key, onError }, tree)));
    } catch (e) {
      this.#error ??= toError(e as Error);
    }
    const start = performance.now();
    await settle(this.#box);
    if (!this.#error && steps.length)
      await play(
        steps,
        player(this.#box, () => settle(this.#box)),
      ).catch((e: Error) => {
        this.#error = toError(e);
      });
    // A screen as long as what it scrolls: grown until it all shows.
    for (let i = 0; grow && i < 5; i++) {
      const high = this.#box.offsetHeight;
      const next = Math.min(TALLEST, high + overflow(this.#box));
      if (next <= high) break;
      this.#box.style.height = `${next}px`;
      await settle(this.#box);
    }
    const settled = Math.round(performance.now() - start);
    return { rect: bounds(this.#box), settle: settled, ...(this.#error ? { error: this.#error } : {}) };
  }
}

const toError = (e: Error): Infer<typeof RenderError> => ({
  message: e instanceof Error ? `${e.name}: ${e.message}` : String(e),
  ...(e?.stack ? { stack: e.stack } : {}),
});

/** The tallest a `"content"` canvas grows, in pixels. */
const TALLEST = 20000;

/** How much more an element that scrolls holds than it shows. */
function overflow(box: HTMLElement): number {
  let most = 0;
  for (const e of box.querySelectorAll("*")) {
    if (!/auto|scroll/.test(getComputedStyle(e).overflowY)) continue;
    most = Math.max(most, e.scrollHeight - e.clientHeight);
  }
  return most;
}

/** React has work it hasn't shown yet, such as a Suspense boundary whose data came (it waits ~300 ms to reveal it). */
function pending(box: HTMLElement): boolean {
  const key = Object.keys(box).find((k) => k.startsWith("__reactContainer$"));
  const fiber = key
    ? (box as unknown as Record<string, { stateNode?: { pendingLanes?: number } }>)[key]
    : undefined;
  return Boolean(fiber?.stateNode?.pendingLanes);
}

async function settle(box: HTMLElement): Promise<void> {
  await frame();
  // A request or a promise that never ends must not hang the shot.
  const end = performance.now() + 1500;
  const loads = [document.fonts.ready, ...[...document.images].map((i) => i.decode().catch(() => {}))];
  await Promise.race([Promise.all(loads), new Promise((r) => setTimeout(r, 1500))]);
  while (pending(box) && performance.now() < end) await frame();
  await frame();
}

function bounds(box: HTMLElement): Outcome["rect"] {
  const rects = [...document.body.children]
    .filter((e) => e === box || !/^(SCRIPT|STYLE|LINK)$/.test(e.tagName))
    .map((e) => e.getBoundingClientRect())
    .filter((r) => r.width && r.height);
  if (!rects.length) return { x: 0, y: 0, width: 0, height: 0 };
  const x = Math.min(...rects.map((r) => r.left)) + scrollX;
  const y = Math.min(...rects.map((r) => r.top)) + scrollY;
  const right = Math.max(...rects.map((r) => r.right)) + scrollX;
  const bottom = Math.max(...rects.map((r) => r.bottom)) + scrollY;
  return { x, y, width: right - x, height: bottom - y };
}
