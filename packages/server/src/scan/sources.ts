// Swift and Kotlin docs of one project: reading them, and the enums they use from other files.
import { existsSync, readFileSync } from "node:fs";
import { Code, RpcError } from "@motus-kit/case";
import { displayPath } from "../bundle";
import type { Config } from "../config";
import { isDoc, listFiles } from "../discover";
import type { DocEntry } from "../docs";
import type { Evaluated } from "../evaluate";
import { stamp } from "../util";
import { kotlin } from "./kotlin";
import { lex } from "./lex";
import type { FindEnum, ScanError, Scanned } from "./parse";
import { scan } from "./scan";
import { swift } from "./swift";

/** `.kt` files are Kotlin. */
const grammar = (file: string) => (file.endsWith(".kt") ? kotlin : swift);

export const isNative = (file: string): boolean => /\.(swift|kt)$/.test(file);

export class Sources {
  #files: Promise<string[]> | undefined;
  #listed = 0;
  #texts = new Map<string, { at: string; text: string }>();
  /** Docs as apps compiled them, by their text. */
  #built = new Map<string, Pick<Scanned, "schema" | "code">>();
  /** Where each enum was found. */
  #enums = new Map<string, string>();

  constructor(private readonly config: Config) {}

  async read(file: string): Promise<Evaluated> {
    const inputs = [file];
    const find = await this.#finder(file, inputs);
    try {
      const { id, props, variants, types, schema, code } = scan(this.#text(file), grammar(file), find);
      const data = { ...(id ? { id } : {}), props, variants, slots: [] };
      return { data, types, native: { schema, code }, inputs };
    } catch (e) {
      const line = (e as ScanError).line;
      return { error: `${(e as Error).message}${line ? ` at ${file}:${line}` : ""}`, inputs };
    }
  }

  /** Why an app can't show this doc as it is on disk: it compiled another. */
  async outdated(
    doc: DocEntry,
    compiled: Record<string, string>,
    code: boolean,
  ): Promise<RpcError | undefined> {
    const path = displayPath(this.config.root, doc.file);
    const text = compiled[path];
    if (text === undefined)
      return new RpcError(Code.staleSchema, `${path} is not in the app; rebuild the app`);
    if (!doc.native || text === this.#text(doc.file)) return undefined;
    let built = this.#built.get(text);
    if (!built) {
      const find = await this.#finder(doc.file, []);
      try {
        built = scan(text, grammar(doc.file), find);
      } catch {
        // The app compiled something we can't read.
        built = { schema: "", code: "" };
      }
      this.#built.set(text, built);
    }
    if (built.schema !== doc.native.schema)
      return new RpcError(Code.staleSchema, `${path}: Props changed; rebuild the app`);
    if (code && built.code !== doc.native.code)
      return new RpcError(Code.notFresh, `not fresh: ${path} changed beyond its props; rebuild the app`);
    return undefined;
  }

  async #finder(file: string, inputs: string[]): Promise<FindEnum> {
    if (!this.#files || Date.now() - this.#listed > 1000) {
      this.#listed = Date.now();
      this.#files = listFiles(this.config);
    }
    const g = grammar(file);
    const files = (await this.#files).filter(
      (f) => grammar(f) === g && isNative(f) && !isDoc(this.config, f),
    );
    return (name) => {
      const re = new RegExp(`\\benum\\s+(class\\s+)?${name}\\b`);
      const key = `${g.language} ${name}`;
      const last = this.#enums.get(key);
      const hit = [...(last ? [last] : []), ...files].find((f) => re.test(this.#text(f)));
      if (!hit) return undefined;
      this.#enums.set(key, hit);
      inputs.push(hit);
      return lex(this.#text(hit), g.language);
    };
  }

  #text(file: string): string {
    const at = stamp(file);
    const known = this.#texts.get(file);
    if (known?.at === at) return known.text;
    const text = existsSync(file) ? readFileSync(file, "utf8") : "";
    this.#texts.set(file, { at, text });
    return text;
  }
}
