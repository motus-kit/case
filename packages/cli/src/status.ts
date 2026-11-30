// Apart from server.ts, which costs milliseconds to load. main.ts imports this one statically: import() costs 1 to 3 ms.
import type { Args } from "./args";
import { span } from "./format";
import type { Io } from "./main";

export async function status(a: Args, io: Io): Promise<number> {
  const s = await io.client.call("server.status", {});
  if (io.data(s, a)) return 0;
  io.out(`case ${s.version} ${s.url} up ${span(s.uptime)} docs ${s.docs} rev ${s.rev}`);
  io.out(`browser ${s.browser} queue ${s.queue}`);
  for (const c of s.clients) io.out(`client ${c.id} ${c.target} ${c.device ?? c.role} rev ${c.rev}`);
  for (const d of s.stale ?? []) io.out(`stale ${d.id}: rebuild the app`);
  return 0;
}
