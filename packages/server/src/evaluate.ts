import type { Json, Platform } from "@motus-kit/case";
import { bundle } from "./bundle";

export type DocData = {
  id?: string;
  platforms?: Platform[];
  width?: number;
  props: Record<string, Json>;
  variants: Record<string, Record<string, Json>>;
  slots: string[];
};
export type Evaluated = { data?: DocData; error?: string; inputs: string[] };
type Reply = { ok?: DocData; error?: string };

/** Evaluates docs one at a time in a worker, with a timeout per doc. */
export class Evaluator {
  #worker: Worker | undefined;
  #tail: Promise<unknown> = Promise.resolve();

  constructor(private readonly timeout = 200) {}

  async evaluate(file: string): Promise<Evaluated> {
    try {
      const { code, inputs } = await bundle(file);
      const turn = this.#tail.then(() => this.#run(code));
      this.#tail = turn;
      const r = await turn;
      return r.ok ? { data: r.ok, inputs } : { error: r.error ?? "eval failed", inputs };
    } catch (e) {
      return { error: (e as Error).message, inputs: [file] };
    }
  }

  #run(code: string): Promise<Reply> {
    const fresh = !this.#worker;
    // A string path, not a URL: that is the form --compile embeds.
    this.#worker ??= new Worker(
      import.meta.url.includes("$bunfs")
        ? "./packages/server/src/eval.worker.ts"
        : `${import.meta.dir}/eval.worker.ts`,
    );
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
