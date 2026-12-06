// Holds one type checker warm and answers for docs.
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { type Compiler, load } from "./checker";
import { type Interface, readInterface } from "./props";
import { stamp } from "./util";

declare const self: Worker;
export type Ask = { root: string; files: string[]; specs?: string[] };
export type Found = { ok?: Interface; error?: string };
/** inputs: per doc, each file it read and its stamp then. */
export type Answer = {
  docs: Record<string, Found>;
  inputs: Record<string, Record<string, string>>;
  error?: string;
};

let compiler: Promise<Compiler> | undefined;

const IMPORT = /(?:from|import)\s*\(?\s*["']([^"']+)["']/g;

/** The project's files a doc reaches by import, type-only ones too: what can change its types. */
function reach(file: string, imports: Map<string, string[]>, seen = new Set<string>()): Set<string> {
  if (seen.has(file) || file.includes("/node_modules/")) return seen;
  seen.add(file);
  const next = imports.get(file) ?? importsOf(file);
  imports.set(file, next);
  for (const f of next) reach(f, imports, seen);
  return seen;
}

function importsOf(file: string): string[] {
  const text = existsSync(file) ? readFileSync(file, "utf8") : "";
  return [...text.matchAll(IMPORT)].flatMap(([, spec = ""]) => {
    try {
      return [Bun.resolveSync(spec, dirname(file))];
    } catch {
      return [];
    }
  });
}

async function answer({ root, files, specs }: Ask): Promise<Answer> {
  const out: Answer = { docs: {}, inputs: {} };
  compiler ??= load(root, specs);
  const c = await compiler;
  const start = Date.now();
  await c.refresh(files);
  const config = ["tsconfig.json", "package.json"].map((f) => join(root, f));
  const imports = new Map<string, string[]>();
  for (const file of files) {
    try {
      const checker = await c.open(file);
      // Declarations no one imports, like a css.d.ts, apply to every doc.
      const ambient = (await checker.files()).filter((f) => f.endsWith(".d.ts"));
      const read: Record<string, string> = {};
      // Saved while we looked: what we read may be older, so never trust it again.
      for (const f of [...config, ...ambient, ...reach(file, imports)])
        if (!f.includes("/node_modules/") && !(f in read)) {
          const s = stamp(f);
          read[f] = Number.parseFloat(s) >= start ? "?" : s;
        }
      out.inputs[file] = read;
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
