// Holds one type checker warm and answers for docs.
import { join } from "node:path";
import { type Compiler, load } from "./checker";
import { type Interface, readInterface } from "./props";
import { stamp } from "./util";

declare const self: Worker;
export type Ask = { root: string; files: string[]; specs?: string[] };
export type Found = { ok?: Interface; error?: string };
export type Answer = { docs: Record<string, Found>; inputs: Record<string, string>; error?: string };

let compiler: Promise<Compiler> | undefined;

async function answer({ root, files, specs }: Ask): Promise<Answer> {
  const out: Answer = { docs: {}, inputs: {} };
  compiler ??= load(root, specs);
  const c = await compiler;
  const start = Date.now();
  await c.refresh(files);
  for (const f of ["tsconfig.json", "package.json"]) out.inputs[join(root, f)] = stamp(join(root, f));
  for (const file of files) {
    try {
      const checker = await c.open(file);
      // Saved while we looked: what we read may be older, so never trust it again.
      for (const f of [file, ...(await checker.files())])
        if (!f.includes("/node_modules/") && !(f in out.inputs)) {
          const s = stamp(f);
          out.inputs[f] = Number.parseFloat(s) >= start ? "?" : s;
        }
      out.docs[file] = { ok: await readInterface(checker, file) };
    } catch (e) {
      out.docs[file] = { error: (e as Error).message };
    }
  }
  return out;
}

self.onmessage = async (e: MessageEvent<Ask | "close">) => {
  if (e.data === "close") {
    await (await compiler?.catch(() => undefined))?.close();
    self.postMessage("closed");
    return;
  }
  try {
    self.postMessage(await answer(e.data));
  } catch (err) {
    compiler = undefined;
    self.postMessage({ docs: {}, inputs: {}, error: (err as Error).message });
  }
};
