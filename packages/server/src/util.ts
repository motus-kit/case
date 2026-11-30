import { statSync } from "node:fs";

export const hash = (data: string | Uint8Array): string =>
  new Bun.CryptoHasher("sha256").update(data).digest("hex");

/** Run one at a time; callers that arrive while one is queued share it. */
export function single<T>(f: () => Promise<T>): () => Promise<T> {
  let running: Promise<T> | undefined;
  let queued: Promise<T> | undefined;
  const start = (): Promise<T> => {
    running = f().finally(() => {
      running = undefined;
    });
    return running;
  };
  return () => {
    if (!running) return start();
    queued ??= running
      .catch(() => {})
      .then(() => {
        queued = undefined;
        return start();
      });
    return queued;
  };
}

/** Changes when the file does; empty when it is gone. */
export const stamp = (file: string): string => {
  const s = statSync(file, { throwIfNoEntry: false });
  return s ? `${s.mtimeMs} ${s.size}` : "";
};

/** A string, not a URL: that is the form --compile embeds, under the path from the repo root. */
export const workerPath = (name: "eval" | "schema"): string =>
  `${import.meta.url.includes("$bunfs") ? "./packages/server/src" : import.meta.dir}/${name}.worker.ts`;
