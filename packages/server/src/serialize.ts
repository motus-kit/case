import type { Json } from "@motus-kit/case";

/** Props are data: JSON stays, everything else becomes a marker. */
export function toProps(v: unknown, seen: object[] = []): Json {
  if (v === null || typeof v === "string" || typeof v === "boolean") return v;
  if (typeof v === "number") return Number.isFinite(v) ? v : { $value: String(v) };
  if (typeof v === "function") {
    const f = v as { $action?: unknown; $value?: unknown };
    if (typeof f.$action === "string") return { $action: f.$action };
    return { $value: typeof f.$value === "string" ? f.$value : "function" };
  }
  if (typeof v !== "object") return { $value: String(v) };
  if (seen.includes(v)) return { $value: "cycle" };
  const path = [...seen, v];
  if (Array.isArray(v)) return v.map((x) => toProps(x, path));
  const proto = Object.getPrototypeOf(v);
  if (proto !== Object.prototype && proto !== null && Object.getPrototypeOf(proto) !== null)
    return { $value: v instanceof Date ? v.toISOString() : (v.constructor?.name ?? "object") };
  return Object.fromEntries(
    Object.entries(v)
      .filter(([, x]) => x !== undefined)
      .map(([k, x]) => [k, toProps(x, path)]),
  );
}
