// Where one component's interface differs between two platforms.
import type { Infer, PropInfo } from "@motus-kit/case";

export type Side = { name: string; props: Infer<typeof PropInfo>[]; variants: string[] };
type Prop = Side["props"][number];

const kinds = (p: Prop) => p.accepts?.filter((x) => x !== "null");
const shape = (p: Prop) => kinds(p)?.join() ?? p.type;
const without = (a: string[], b: string[]) => a.filter((x) => !b.includes(x));

/** Values of a prop only one side takes: `variant: "danger"`. */
function values(p: Prop, q: Prop, a: Side, b: Side): string[] {
  const [x, y] = [kinds(p), kinds(q)];
  if (!x || !y) return [];
  const literal = [...x, ...y].every((v) => v.startsWith('"'));
  if (!literal) return shape(p) === shape(q) ? [] : [`${b.name} ${q.name}: ${q.type} ↔ ${a.name} ${p.type}`];
  const missing = (names: string[], side: Side) =>
    names.length ? [`${side.name} missing ${p.name}: ${names.join(" ")}`] : [];
  return [...missing(without(x, y), b), ...missing(without(y, x), a)];
}

/** Lines about `b`, next to `a`. Actions and slots differ by nature. */
export function parity(a: Side, b: Side): string[] {
  const [x, y] = [a, b].map((s) => s.props.filter((p) => p.kind === "value")) as [Prop[], Prop[]];
  const names = (props: Prop[]) => props.map((p) => p.name);
  let onlyA = without(names(x), names(y));
  let onlyB = without(names(y), names(x));
  const out: string[] = [];
  for (const p of x.filter((q) => onlyA.includes(q.name))) {
    const same = (props: Prop[], of: string[]) =>
      props.filter((q) => of.includes(q.name) && shape(q) === shape(p));
    const [other, ...more] = same(y, onlyB);
    // Most likely one prop under two names.
    if (!other || more.length || same(x, onlyA).length > 1) continue;
    out.push(`${b.name} ${other.name} ↔ ${a.name} ${p.name}`);
    onlyA = without(onlyA, [p.name]);
    onlyB = without(onlyB, [other.name]);
  }
  const missing = (side: Side, props: string[], variants: string[]) => {
    const all = [...props, ...variants.map((v) => `:${v}`)];
    return all.length ? [`${side.name} missing ${all.join(" ")}`] : [];
  };
  out.push(...missing(b, onlyA, without(a.variants, b.variants)));
  out.push(...missing(a, onlyB, without(b.variants, a.variants)));
  for (const p of x) {
    const q = y.find((o) => o.name === p.name);
    if (q) out.push(...values(p, q, a, b));
  }
  return out;
}
