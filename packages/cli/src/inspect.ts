import type { Json } from "@motus-kit/case";
import { type Args, Usage } from "./args";
import { ref } from "./docs";
import { propLines, short, span } from "./format";
import type { Io } from "./main";

const PLATFORMS = ["web", "react-native", "ios", "android"] as const;

/** `{ title: "Save" }` */
const object = (props: Record<string, Json>) =>
  `{ ${Object.entries(props)
    .map(([k, v]) => `${k}: ${short(v)}`)
    .join(", ")} }`;

export async function inspect(a: Args, io: Io): Promise<number> {
  const platform = PLATFORMS.find((p) => p === a.platform);
  if (a.platform && !platform) throw new Usage(`unknown platform "${a.platform}"`);
  if (a.md) return (await import("./read")).read(a, io);
  const { id } = ref(a._[0]);
  const d = await io.client.call("docs.inspect", { id, ...(platform ? { platform } : {}) });
  if (io.data(d, a)) return 0;
  io.out(`${d.id}  ${d.platforms.join(" · ")}`);
  io.out(`  ${d.sources.join("   ")}`);
  for (const line of propLines(d.props)) io.out(line);
  if (d.inherited)
    io.out(`  and ${d.inherited.length} more from React, like ${d.inherited.slice(0, 3).join(" ")}`);
  const variants = Object.entries(d.variants).map(([name, props]) => `${name} ${object(props)}`);
  if (variants.length) io.out(`  variants: ${variants.join(" · ")}`);
  if (d.parity) io.out(`  parity: ${d.parity.join("; ")}`);
  const ago = (time?: string) => (time ? ` (${span(Math.max(0, Date.now() - Date.parse(time)))} ago)` : "");
  const [shot, ...rest] = d.shots;
  if (shot)
    io.out(
      `  shots: ${shot.path}${ago(shot.time)}${rest.length ? ` and ${rest.length} more beside it` : ""}`,
    );
  if (d.error) io.out(`  types: ${d.error.split("\n")[0]}`);
  return 0;
}
