export class Usage extends Error {
  constructor(
    message: string,
    readonly hint?: string,
  ) {
    super(message);
  }
}

type Kind = "bool" | "string" | "number";
export type Spec = Record<string, Kind>;
export type Args = { _: string[]; [flag: string]: unknown };

/** Flags from help lines like `  --width n  canvas width`: no value is a bool, n or k a number. */
export function specOf(help: string): Spec {
  const spec: Spec = {};
  for (const [, name = "", value] of help.matchAll(/^ +(?:-\w, )?--(?:no-)?([\w-]+)( \S+)?/gm))
    spec[name] = !value ? "bool" : /^ [nk]$/.test(value) ? "number" : "string";
  return spec;
}

/** `--flag value`, `--flag=value`, `--no-flag`, `--` ends flags. Repeats join with commas. */
export function parseArgs(argv: string[], spec: Spec): Args {
  const out: Args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] ?? "";
    if (arg === "--") {
      out._.push(...argv.slice(i + 1));
      break;
    }
    if (arg === "-f" && spec.follow) {
      out.follow = true;
      continue;
    }
    if (!arg.startsWith("--")) {
      out._.push(arg);
      continue;
    }
    const eq = arg.indexOf("=");
    const name = arg.slice(2, eq < 0 ? undefined : eq);
    const off = name.startsWith("no-") && spec[name.slice(3)] === "bool";
    const kind = off ? "bool" : spec[name];
    if (!kind) throw new Usage(`unknown flag --${name}`, suggest(name, Object.keys(spec)));
    if (kind === "bool") {
      out[off ? name.slice(3) : name] = !off;
      continue;
    }
    const value = eq < 0 ? argv[++i] : arg.slice(eq + 1);
    if (value === undefined) throw new Usage(`--${name} needs a value`);
    if (kind === "number" && !Number.isFinite(Number(value)))
      throw new Usage(`--${name} needs a number, got "${value}"`);
    const old = out[name];
    if (kind === "number") out[name] = Number(value);
    else out[name] = old === undefined ? value : `${old},${value}`;
  }
  return out;
}

function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      const swap = (row[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1);
      next.push(Math.min(swap, (row[j] ?? 0) + 1, (next[j - 1] ?? 0) + 1));
    }
    row = next;
  }
  return row[b.length] ?? 0;
}

function suggest(name: string, known: string[]): string | undefined {
  const [best] = known.map((k) => [distance(name, k), k] as const).sort((a, b) => a[0] - b[0]);
  return best && best[0] <= 3 ? `--${best[1]}` : undefined;
}
