import type { Json, Platform } from "@motus-kit/case";
import { fillCode } from "@motus-kit/case";
import { bundle } from "./bundle";
import type { Prop } from "./props";
import type { Scanned } from "./scan/parse";
import { isNative, type Sources } from "./scan/sources";
import { workerPath } from "./util";

type DocData = {
  id?: string;
  platforms?: Platform[];
  description?: string;
  status?: string;
  accessibility?: string;
  links?: Record<string, string>;
  meta?: Record<string, string>;
  width?: number;
  align?: "start";
  folder?: string;
  props: Record<string, Json>;
  variants: Record<string, Record<string, Json>>;
  slots: string[];
  fills?: Record<string, { name: string; code?: string }[]>;
};
export type Evaluated = {
  data?: DocData;
  error?: string;
  inputs: string[];
  /** Read with the doc, where no type checker is needed. */
  types?: Prop[];
  native?: Pick<Scanned, "schema" | "code">;
};
type Reply = { ok?: DocData & { fills?: Record<string, string[]> }; error?: string };

/** Evaluates docs one at a time in a worker, with a timeout per doc. */
export class Evaluator {
  #worker: Worker | undefined;
  #tail: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly timeout = 200,
    private readonly sources?: Sources,
  ) {}

  async evaluate(file: string): Promise<Evaluated> {
    if (this.sources && isNative(file)) return this.sources.read(file);
    try {
      const { code, inputs } = await bundle(file);
      const turn = this.#tail.then(() => this.#run(code));
      this.#tail = turn;
      const r = await turn;
      if (!r.ok) return { error: r.error ?? "eval failed", inputs };
      return { data: { ...r.ok, fills: await withCode(file, r.ok.fills ?? {}) }, inputs };
    } catch (e) {
      return { error: (e as Error).message, inputs: (e as { inputs?: string[] }).inputs ?? [file] };
    }
  }

  #run(code: string): Promise<Reply> {
    const fresh = !this.#worker;
    this.#worker ??= new Worker(workerPath("eval"));
    const w = this.#worker;
    return new Promise((resolve) => {
      const done = (r: Reply, kill: boolean) => {
        clearTimeout(timer);
        if (kill) this.close();
        resolve(r);
      };
      // Starting the worker itself doesn't count against the doc.
      const ms = this.timeout + (fresh ? 2000 : 0);
      const timer = setTimeout(() => done({ error: `eval took over ${this.timeout} ms` }, true), ms);
      w.onmessage = (e: MessageEvent<Reply>) => done(e.data, false);
      w.onerror = (e) => done({ error: e.message }, true);
      w.postMessage({ code });
    });
  }

  close(): void {
    this.#worker?.terminate();
    this.#worker = undefined;
  }
}

/** Each fill with the JSX it returns, read from the doc's source. */
async function withCode(
  file: string,
  fills: Record<string, string[]>,
): Promise<NonNullable<DocData["fills"]>> {
  const code = fillCode(await Bun.file(file).text());
  const one = (slot: string, name: string) => {
    const c = code[slot]?.[name];
    return c ? { name, code: c } : { name };
  };
  return Object.fromEntries(Object.entries(fills).map(([k, names]) => [k, names.map((n) => one(k, n))]));
}
