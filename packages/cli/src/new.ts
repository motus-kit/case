// A first doc for a component, written next to it, for an agent to fill in.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import { type Args, Usage } from "./args";
import type { Io } from "./main";

/** The component's file: a path to it, or its name, found under cwd. */
function find(arg: string, cwd: string): string {
  const path = resolve(cwd, arg);
  if (/\.(tsx|jsx)$/.test(arg)) {
    if (existsSync(path)) return path;
    throw new Usage(`no file ${arg}`, "casekit new <path/to/Component.tsx>");
  }
  const glob = new Bun.Glob(`**/${arg}.{tsx,jsx}`);
  const hits = [...glob.scanSync({ cwd })].filter((f) => !f.includes("node_modules/")).sort();
  if (hits.length === 1 && hits[0]) return join(cwd, hits[0]);
  throw new Usage(
    hits.length ? `"${arg}" is ${hits.join(" and ")}` : `no ${arg}.tsx under ${cwd}`,
    "casekit new <path/to/Component.tsx>",
  );
}

export async function create(a: Args, io: Io): Promise<number> {
  const [arg] = a._;
  if (!arg) throw new Usage("which component? e.g. casekit new Button");
  const file = find(arg, io.cwd);
  const name = basename(file).replace(/\.\w+$/, "");
  const out = join(dirname(file), `${name}.doc.tsx`);
  const rel = relative(io.cwd, out);
  if (existsSync(out)) throw new Usage(`${rel} is there already`, `casekit inspect ${name}`);
  const src = readFileSync(file, "utf8");
  const named = new RegExp(`export\\s+(const|function|class)\\s+${name}\\b`).test(src);
  if (!named && !/export\s+default\b/.test(src))
    throw new Usage(
      `${basename(file)} exports no ${name}`,
      `export ${name} from it, then casekit new ${arg}`,
    );
  const text = `import { doc } from "@motus-kit/case";
import ${named ? `{ ${name} }` : name} from "./${name}";

export default doc(${name}, {
  props: {},
  variants: {},
});
`;
  if (!a["dry-run"]) writeFileSync(out, text);
  io.out(`${a["dry-run"] ? "would write" : "wrote"} ${rel}`);
  io.out(`hint: fill its props from casekit inspect ${name}, then casekit shot ${name}`);
  return 0;
}
