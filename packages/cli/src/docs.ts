import type { Json } from "@motus-kit/case";
import { type Args, Usage } from "./args";
import { propLines, short } from "./format";
import type { Io } from "./main";

const isTarget = (s: string) => ["web", "react-native", "ios", "android"].includes(s);

export function ref(text: string | undefined): { id: string; variant?: string } {
  if (!text) throw new Usage("which doc? e.g. Button or Button:disabled");
  const [id = "", variant] = text.split(":");
  return variant ? { id, variant } : { id };
}

export async function ls(a: Args, io: Io): Promise<number> {
  const target = a.target as string | undefined;
  if (target && !isTarget(target)) throw new Usage(`unknown target "${target}"`);
  const docs = await io.client.call("docs.list", {
    ...(target ? { target: target as "web" } : {}),
    ...(a.props || a.json ? { props: true } : {}),
    ...(a.props ? { types: true } : {}),
    ...(a.grep ? { grep: String(a.grep) } : {}),
  });
  if (io.data(docs, a)) return 0;
  for (const d of docs) {
    const slots = d.slots ? ` slots ${d.slots.join(" ")}` : "";
    io.out(`${d.id} ${d.platforms.join(" ")} variants ${d.variants.join(" ")}${slots}`);
    for (const line of propLines(d.types ?? [])) io.out(line);
    if (d.error) io.out(`error doc ${d.id} ${d.error.split("\n")[0]} at ${d.path}`);
  }
  return 0;
}

export async function show(a: Args, io: Io): Promise<number> {
  await io.client.call("docs.show", { ref: ref(a._[0]) });
  if (!io.data({}, a)) io.out(`show ${a._[0]}`);
  return 0;
}

/** `title=Hi` is a string, `n=4` and `on=true` are data, `x='"4"'` forces a string. */
export function parseProp(text: string): [string, Json] {
  const eq = text.indexOf("=");
  if (eq < 1) throw new Usage(`expected key=value, got "${text}"`);
  const raw = text.slice(eq + 1);
  try {
    return [text.slice(0, eq), JSON.parse(raw) as Json];
  } catch {
    return [text.slice(0, eq), raw];
  }
}

export async function set(a: Args, io: Io): Promise<number> {
  const [name, ...pairs] = a._;
  if (!a.reset && !pairs.length) throw new Usage("nothing to set; e.g. casekit set Button title=Hi");
  const props = Object.fromEntries(pairs.map(parseProp));
  const result = await io.client.call("props.set", {
    ref: ref(name),
    ...(a.reset ? { reset: true } : { props }),
    ...(a["dry-run"] ? { dryRun: true } : {}),
    ...(a.session ? { session: String(a.session) } : {}),
  });
  if (io.data(result, a)) return 0;
  const text = Object.entries(props).map(([k, v]) => `${k}=${short(v)}`);
  io.out(
    `${a["dry-run"] ? "would " : ""}${a.reset ? `reset ${name}` : `set ${name} ${text.join(" ")}`}${a.session ? ` in ${a.session}` : ""}`,
  );
  return 0;
}
