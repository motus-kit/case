import { Usage } from "./args";
import type { Run } from "./main";

export const accept: Run = async (a, io) => {
  const dry = Boolean(a["dry-run"]);
  const targets = typeof a.target === "string" ? { targets: a.target.split(",") } : {};
  const done = await io.client.call("shots.accept", {
    refs: a._,
    ...targets,
    ...(dry ? { dryRun: true } : {}),
  });
  const ids = a._.join(" ");
  if (!done.length && ids)
    throw new Usage(`no shot of ${ids} to accept`, `casekit shot ${ids}, then accept it`);
  if (io.data(done, a)) return 0;
  if (!done.length) io.out("accept nothing changed");
  for (const s of done) io.out(`${dry ? "would " : ""}accept ${s.target} ${s.ref} ${s.baseline}`);
  return 0;
};
