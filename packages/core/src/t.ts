// Tiny schema builder: TS types by inference, runtime checks, and a plain dump for codegen.
export type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
export type Dump = { [k: string]: Json };

export type Schema<T> = {
  readonly T?: T;
  readonly optional?: boolean;
  /** First problem, or null when the value is valid. */
  check(v: unknown, path: string): string | null;
  dump: Dump;
};
export type Opt<T> = Schema<T> & { readonly optional: true };
export type Infer<S> = S extends Schema<infer T> ? T : never;
export type Shape = Record<string, Schema<unknown>>;

type Flat<T> = { [K in keyof T]: T[K] };
type OptKeys<S> = { [K in keyof S]: S[K] extends { optional: true } ? K : never }[keyof S];
export type InferShape<S> = Flat<
  { [K in Exclude<keyof S, OptKeys<S>>]: Infer<S[K]> } & { [K in OptKeys<S>]?: Infer<S[K]> }
>;

const is = <T>(name: string, ok: (v: unknown) => boolean): Schema<T> => ({
  check: (v, path) => (ok(v) ? null : `${path}: expected ${name}`),
  dump: { type: name },
});

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

function first<T>(items: Iterable<T>, f: (x: T) => string | null): string | null {
  for (const x of items) {
    const e = f(x);
    if (e) return e;
  }
  return null;
}

const isJson = (v: unknown): boolean =>
  v === null ||
  typeof v === "boolean" ||
  typeof v === "string" ||
  (typeof v === "number" && Number.isFinite(v)) ||
  (Array.isArray(v) ? v.every(isJson) : isRecord(v) && Object.values(v).every(isJson));

export const t = {
  string: is<string>("string", (v) => typeof v === "string"),
  number: is<number>("number", (v) => typeof v === "number" && Number.isFinite(v)),
  int: is<number>("int", Number.isSafeInteger),
  bool: is<boolean>("bool", (v) => typeof v === "boolean"),
  json: is<Json>("json", isJson),
  bin: is<Uint8Array>("bin", (v) => v instanceof Uint8Array),
  void: is<void>("void", (v) => v === undefined || v === null),

  enum<const V extends string>(...values: V[]): Schema<V> {
    const s = is<V>(values.join("|"), (v) => values.includes(v as V));
    return { ...s, dump: { type: "enum", values } };
  },
  opt<T>(s: Schema<T>): Opt<T> {
    return {
      optional: true,
      check: (v, path) => (v === undefined ? null : s.check(v, path)),
      dump: { ...s.dump, optional: true },
    };
  },
  array<T>(s: Schema<T>): Schema<T[]> {
    return {
      check: (v, path) =>
        Array.isArray(v) ? first(v.keys(), (i) => s.check(v[i], `${path}[${i}]`)) : `${path}: expected array`,
      dump: { type: "array", of: s.dump },
    };
  },
  record<T>(s: Schema<T>): Schema<Record<string, T>> {
    return {
      check: (v, path) =>
        isRecord(v)
          ? first(Object.keys(v), (k) => s.check(v[k], `${path}.${k}`))
          : `${path}: expected object`,
      dump: { type: "record", of: s.dump },
    };
  },
  object<S extends Shape>(shape: S): Schema<InferShape<S>> {
    const fields = Object.entries(shape);
    return {
      check(v, path) {
        if (!isRecord(v)) return `${path}: expected object`;
        const extra = Object.keys(v).find((k) => !(k in shape));
        if (extra) return `${path}.${extra}: unknown field`;
        return first(fields, ([k, s]) => s.check(v[k], path ? `${path}.${k}` : k));
      },
      dump: { type: "object", fields: Object.fromEntries(fields.map(([k, s]) => [k, s.dump])) },
    };
  },
};
