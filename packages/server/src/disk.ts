// Files as they are on disk now, hashed once per change.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { hash, stamp } from "./util";

export class Disk {
  #seen = new Map<string, { at: string; hash: string }>();

  /** The first file whose text on disk isn't the text with this hash, `ran`. */
  changed(root: string, files: Map<string, string>): string | undefined {
    for (const [name, ran] of files) {
      const f = resolve(root, name);
      const at = stamp(f);
      if (!at) continue;
      let disk = this.#seen.get(f);
      if (disk?.at !== at) {
        disk = { at, hash: hash(readFileSync(f, "utf8")).slice(0, 12) };
        this.#seen.set(f, disk);
      }
      if (disk.hash !== ran) return f;
    }
    return undefined;
  }
}
