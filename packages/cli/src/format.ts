import type { Infer, Json, PropInfo, Shot } from "@motus-kit/case";

export type ShotData = Infer<typeof Shot>;

export const short = (v: Json | undefined): string => {
  const s = typeof v === "string" ? JSON.stringify(v) : (JSON.stringify(v) ?? "");
  return s.length > 80 ? `${s.slice(0, 79)}…` : s;
};

export function span(ms: number): string {
  if (ms < 60_000) return `${Math.floor(ms / 1000)}s`;
  if (ms < 3_600_000) return `${Math.floor(ms / 60_000)}m`;
  return `${Math.floor(ms / 3_600_000)}h${Math.floor((ms % 3_600_000) / 60_000)}m`;
}

/** Two significant figures: 0.05%, 1.2%, 37%. */
export const percent = (r: number): string => `${Number((r * 100).toPrecision(2).slice(0, 6))}%`;

/** Whole, with the first line only: the rest is in the log. */
const oneLine = (s: string) => {
  const [line = ""] = s.split("\n");
  return line.length > 200 ? `${line.slice(0, 199)}…` : line;
};

export function shotLines(s: ShotData, req: string): string[] {
  if (s.status === "skip") return [`skip ${s.target} ${s.ref} ${s.reason}`];
  if (s.status !== "error") {
    const line = `${s.status} ${s.target} ${s.ref} ${s.path} ${s.size?.join("x")} ${s.ms}ms ${req}`;
    const d = s.diff;
    // What changed in the tree, a line each: the words of it, without opening the picture.
    const tree = (s.tree?.changes ?? []).map((c) => `tree ${c}`);
    if (!d && !tree.length) return [line];
    const box = d?.box ? ` box ${d.box.x},${d.box.y} ${d.box.width}x${d.box.height}` : "";
    const look = d?.side ?? d?.path;
    return [
      line,
      ...(d ? [`diff ${s.target} ${s.ref} ${percent(d.ratio)}${box}${look ? ` ${look}` : ""}`] : []),
      ...tree,
      `hint: ${look ? "look at it (was | now | changed), then " : ""}casekit accept ${s.ref} if it's right`,
    ];
  }
  const at = s.error?.at;
  const file = at?.replace(/:\d+(:\d+)?$/, "");
  return [
    `error ${s.target} ${s.ref} ${s.error?.code} ${oneLine(s.error?.message ?? "")}${at ? ` at ${at}` : ""} ${req}`,
    `hint: ${file ? `fix ${file}, then casekit shot ${s.ref}; full stack: ` : ""}casekit logs --req ${req}`,
  ];
}

export function summary(shots: ShotData[], ms: number, req: string): string {
  const counts = ["shot", "same", "cached", "skip", "error"]
    .map((k) => [k, shots.filter((s) => s.status === k).length] as const)
    .filter(([, n]) => n)
    .map(([k, n]) => `${n} ${k}`);
  const diffs = shots.filter((s) => s.diff || s.tree?.changes).length;
  if (diffs) counts.push(`${diffs} diff`);
  return `summary ${counts.join(" ") || "0 shot"} ${ms < 1000 ? `${ms}ms` : `${(ms / 1000).toFixed(1)}s`} ${req}`;
}

/** Chosen fields, space separated. */
export function pick(item: object, fields: string): string {
  const rec = item as Record<string, Json>;
  return fields
    .split(",")
    .map((f) => {
      const v = rec[f];
      if (Array.isArray(v)) return f === "size" ? v.join("x") : v.join(",");
      return typeof v === "string" ? v : (JSON.stringify(v) ?? "-");
    })
    .join(" ");
}

/** One line per prop, in columns: `tone?: "quiet" | "normal" = "normal"  Comment`. */
export function propLines(props: Infer<typeof PropInfo>[]): string[] {
  const rows = props.map((p) => {
    const value = p.default ?? (p.value === undefined ? undefined : short(p.value));
    const mark = p.kind === "value" ? (value ? `= ${value}` : "") : p.kind;
    const old = p.deprecated === undefined ? "" : "@deprecated ";
    const note = p.deprecated || p.description?.split("\n")[0] || "";
    return [`${old}${p.name}${p.optional ? "?" : ""}: ${p.type}`, mark, note] as const;
  });
  // A long type shouldn't push every other row out.
  const width = (i: 0 | 1) => Math.max(0, ...rows.map((r) => r[i].length).filter((n) => n <= 48));
  const [a, b] = [width(0), width(1)];
  return rows.map(([l, m, r]) => `  ${l.padEnd(a)} ${m.padEnd(b)}  ${r}`.trimEnd());
}
