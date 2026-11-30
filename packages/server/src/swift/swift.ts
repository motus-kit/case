// Swift docs of one project: reading them, and the enums they use from other files.
import { existsSync, readFileSync } from "node:fs";
import { Code, RpcError } from "@motus-kit/case";
import { displayPath } from "../bundle";
import type { Config } from "../config";
import { isDoc, listFiles } from "../discover";
import type { DocEntry } from "../docs";
import type { Evaluated } from "../evaluate";
import { stamp } from "../util";
import { lex } from "./lex";
import type { SwiftError } from "./parse";
import { type FindEnum, type Scanned, scan } from "./scan";

export class Swift {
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
    const find = await this.#finder(inputs);
    try {
      const { id, props, variants, types, schema, code } = scan(this.#text(file), find);
      const data = { ...(id ? { id } : {}), props, variants, slots: [] };
      return { data, types, swift: { schema, code }, inputs };
    } catch (e) {
      const line = (e as SwiftError).line;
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
    if (!doc.swift || text === this.#text(doc.file)) return undefined;
    let built = this.#built.get(text);
    if (!built) {
      const find = await this.#finder([]);
      try {
        built = scan(text, find);
      } catch {
        // The app compiled something we can't read.
        built = { schema: "", code: "" };
      }
      this.#built.set(text, built);
    }
    if (built.schema !== doc.swift.schema)
      return new RpcError(Code.staleSchema, `${path}: Props changed; rebuild the app`);
    if (code && built.code !== doc.swift.code)
      return new RpcError(Code.notFresh, `not fresh: ${path} changed beyond its props; rebuild the app`);
    return undefined;
  }

  async #finder(inputs: string[]): Promise<FindEnum> {
    if (!this.#files || Date.now() - this.#listed > 1000) {
      this.#listed = Date.now();
      this.#files = listFiles(this.config);
    }
    const files = (await this.#files).filter((f) => f.endsWith(".swift") && !isDoc(this.config, f));
    return (name) => {
      const re = new RegExp(`\\benum\\s+${name}\\b`);
      const last = this.#enums.get(name);
      const hit = [...(last ? [last] : []), ...files].find((f) => re.test(this.#text(f)));
      if (!hit) return undefined;
      this.#enums.set(name, hit);
      inputs.push(hit);
      return lex(this.#text(hit));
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
