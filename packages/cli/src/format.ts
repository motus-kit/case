import type { Infer, Json, Shot } from "@motus-kit/case";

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

/** Whole, with the first line only: the rest is in the log. */
const oneLine = (s: string) => {
  const [line = ""] = s.split("\n");
  return line.length > 200 ? `${line.slice(0, 199)}…` : line;
};

export function shotLines(s: ShotData, req: string): string[] {
  if (s.status === "skip") return [`skip ${s.target} ${s.ref} ${s.reason}`];
  if (s.status !== "error")
    return [`${s.status} ${s.target} ${s.ref} ${s.path} ${s.size?.join("x")} ${s.ms}ms ${req}`];
  const at = s.error?.at;
  const file = at?.replace(/:\d+(:\d+)?$/, "");
  return [
    `error ${s.target} ${s.ref} ${s.error?.code} ${oneLine(s.error?.message ?? "")}${at ? ` at ${at}` : ""} ${req}`,
    `hint: ${file ? `fix ${file}, then case shot ${s.ref}; full stack: ` : ""}case logs --req ${req}`,
  ];
}

export function summary(shots: ShotData[], ms: number, req: string): string {
  const counts = ["shot", "same", "cached", "skip", "error"]
    .map((k) => [k, shots.filter((s) => s.status === k).length] as const)
    .filter(([, n]) => n)
    .map(([k, n]) => `${n} ${k}`);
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
