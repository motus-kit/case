// Evaluates one bundled doc per message. Killed by the main thread when a doc hangs.
import { action, doc, fillsOf } from "@motus-kit/case";
import { run, stubModule } from "./bundle";
import { toProps } from "./serialize";

declare const self: Worker;
const core = { __esModule: true, doc, action };

self.onmessage = (e: MessageEvent<{ code: string }>) => {
  try {
    const mod = run(e.data.code, { mod: (p) => (p === "@motus-kit/case" ? core : stubModule(p)) });
    const d = mod.default as ReturnType<typeof doc> | undefined;
    if (!d || typeof d !== "object" || !("component" in d))
      throw new Error("no default export from doc(); write `export default doc(Component, {…})`");
    const { id, platforms, description, canvas, props, variants, slots } = d;
    const text = (v: unknown) => (typeof v === "string" ? v : undefined);
    const texts = (v: unknown) =>
      v && typeof v === "object"
        ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, String(x)]))
        : undefined;
    self.postMessage({
      ok: {
        id,
        platforms,
        description: text(description),
        status: text(d.status),
        accessibility: text(d.accessibility),
        links: texts(d.links),
        meta: texts(d.meta),
        width: canvas?.width,
        align: canvas?.align === "start" ? "start" : undefined,
        folder: text(d.folder)?.replace(/^\/+|\/+$/g, "") || undefined,
        props: toProps(props ?? {}),
        variants: toProps(variants ?? {}),
        slots: Object.keys(slots ?? {}),
        fills: Object.fromEntries(Object.entries(slots ?? {}).map(([k, s]) => [k, Object.keys(fillsOf(s))])),
      },
    });
  } catch (err) {
    self.postMessage({ error: `${(err as Error).name}: ${(err as Error).message}` });
  }
};
