// What a doc rendered, as text: read it instead of opening the picture.
import { join } from "node:path";
import { type Args, Usage } from "./args";
import { shotLines } from "./format";
import type { Io } from "./main";
import { capture, exitCode } from "./shot";

export async function tree(a: Args, io: Io): Promise<number> {
  if (!a._.length) throw new Usage("which doc? e.g. casekit tree Button");
  const batch = await io.client.call("shot.capture", capture(a, a._));
  const read = (path: string) => Bun.file(join(io.client.root, path)).text();
  const trees = await Promise.all(batch.shots.map((s) => (s.tree ? read(s.tree.path) : undefined)));
  if (
    io.data(
      batch.shots.map((s, i) => ({ ref: s.ref, target: s.target, tree: trees[i] ?? null })),
      a,
    )
  )
    return exitCode(batch.shots);
  for (const [i, s] of batch.shots.entries()) {
    if (batch.shots.length > 1) io.out(`${s.target} ${s.ref}`);
    const text = trees[i];
    if (text !== undefined) io.out(text.trimEnd());
    else if (s.status === "error" || s.status === "skip") for (const l of shotLines(s, batch.req)) io.out(l);
    else
      io.out(
        `no tree from ${s.target}: its client is older than this server, or can't say; casekit shot ${s.ref}`,
      );
  }
  return exitCode(batch.shots);
}
