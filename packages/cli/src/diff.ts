// A shot against its baseline in numbers, so an agent opens a picture only when it must.
import type { Args } from "./args";
import { percent, type ShotData, shotLines, span } from "./format";
import type { Io } from "./main";
import { capture, exitCode } from "./shot";

const rect = (b: { x: number; y: number; width: number; height: number }) =>
  `${b.x},${b.y} ${b.width}x${b.height}`;

/** One line a fact, each led by what it is: share, regions, size, baseline, pictures, tree. */
export function diffLines(s: ShotData, req: string, now = Date.now()): string[] {
  if (s.status === "skip" || s.status === "error") return shotLines(s, req);
  const at = `${s.target} ${s.ref}`;
  const d = s.diff;
  const tree = (s.tree?.changes ?? []).map((c) => `tree ${at} ${c}`);
  if (!d && !tree.length) return [`same ${at} ${s.baseline ?? s.path}`];
  const age = d?.since ? ` ${span(now - Date.parse(d.since))} old` : "";
  return [
    ...(d ? [`diff ${at} ${percent(d.ratio)}${d.pixels === undefined ? "" : ` ${d.pixels}px`}`] : []),
    ...(d?.boxes ?? (d?.box ? [d.box] : [])).map((b) => `box ${at} ${rect(b)}`),
    ...(d?.was && d.now ? [`size ${at} ${d.was.join("x")} → ${d.now.join("x")}`] : []),
    `baseline ${at} ${s.baseline}${age}`,
    `now ${at} ${s.path}`,
    ...(d?.crop ? [`crop ${at} ${d.crop}`] : []),
    ...(d?.side ? [`side ${at} ${d.side}`] : []),
    ...tree,
  ];
}

export async function diff(a: Args, io: Io): Promise<number> {
  const all = !a._.length;
  const batch = await io.client.call("shot.capture", capture({ ...a, all }, a._));
  const code = exitCode(batch.shots, true);
  if (io.data(batch.shots, a)) return code;
  const show = all
    ? batch.shots.filter((s) => s.status === "error" || s.diff || s.tree?.changes)
    : batch.shots;
  for (const s of show) for (const l of diffLines(s, batch.req)) io.out(l);
  const n = batch.shots.length;
  if (all && !show.length) io.out(`same ${n} shot${n === 1 ? "" : "s"}`);
  const changed = show.filter((s) => s.diff || s.tree?.changes);
  const look = changed.some((s) => s.diff?.crop)
    ? "if the numbers don't say enough, look at crop; then "
    : "";
  const refs = [...new Set(changed.map((s) => (/\s/.test(s.ref) ? `"${s.ref}"` : s.ref)))].join(" ");
  if (refs) io.out(`hint: ${look}casekit accept ${refs} if it's right`);
  return code;
}
