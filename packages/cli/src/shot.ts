import { Code } from "@motus-kit/case";
import { type Args, Usage } from "./args";
import { pick, type ShotData, shotLines, summary } from "./format";
import type { Io } from "./main";

export async function shot(a: Args, io: Io): Promise<number> {
  let refs = a._;
  if (refs.length === 1 && refs[0] === "-")
    refs = (await Bun.stdin.text())
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
  if (!refs.length && !a.all) throw new Usage("which doc? e.g. casekit shot Button, or --all");
  const single = !a.all && refs.length === 1 && !/[*?[{]/.test(refs[0] ?? "");
  const text = !a.json && !a.fields;
  let req = "";
  let taken = 0;
  io.cancelled = () =>
    `cancelled after ${taken} shot${taken === 1 ? "" : "s"}; the server drops the rest and keeps what it took` +
    (req ? `; casekit logs --req ${req}` : "");
  const skips: ShotData[] = [];
  const show = (s: ShotData) => {
    taken++;
    if (s.status === "skip" && !a.verbose && !single) skips.push(s);
    else if (a.verbose || single || !["same", "cached"].includes(s.status))
      for (const l of shotLines(s, req)) io.out(l);
  };
  const batch = await io.client.call(
    "shot.capture",
    {
      refs,
      ...(a.all ? { all: true } : {}),
      ...(a.target ? { targets: String(a.target).split(",") } : {}),
      ...(a.width ? { width: Number(a.width) } : {}),
      ...(a["max-edge"] ? { maxEdge: Number(a["max-edge"]) } : {}),
      ...(a.fresh === false ? { fresh: false } : {}),
      ...(a.capture ? { capture: side(String(a.capture)) } : {}),
      ...(a.session ? { session: String(a.session) } : {}),
    },
    text
      ? (p) => {
          const note = p as { shot: ShotData; req: string };
          req = note.req;
          show(note.shot);
        }
      : undefined,
  );
  if (a.json)
    io.out(JSON.stringify(a.fields ? batch.shots.map((s) => keep(s, String(a.fields))) : batch.shots));
  else if (a.fields) for (const s of batch.shots) io.out(pick(s, String(a.fields)));
  else if (!single) {
    // One line per reason a run skipped: a missing app skips every shot of its target.
    for (const [s, ...more] of Map.groupBy(skips, (s) => `${s.target} ${s.reason}`).values()) {
      const n = more.length + 1;
      if (s) io.out(n > 1 ? `skip ${s.target} ${n} shots ${s.reason}` : shotLines(s, req).join("\n"));
    }
    io.out(summary(batch.shots, batch.ms, batch.req));
  }
  if (text)
    for (const t of new Set(batch.shots.filter((s) => s.reason === "no client").map((s) => s.target)))
      io.out(`hint: ${APPS[t] ?? `connect a ${t} client`}, then shoot again`);
  return exitCode(batch.shots);
}

// Where each target's client comes from.
const APPS: Record<string, string> = {
  "react-native": "run the app in a simulator with its case route open",
  ios: "run the app in a simulator on its CaseHost screen",
  android: "run the app on its CaseHost screen, on an emulator or device (adb devices)",
};

function side(text: string): "device" | "client" {
  if (text === "device" || text === "client") return text;
  throw new Usage(`--capture is device or client, not "${text}"`);
}

function keep(s: ShotData, fields: string): object {
  return Object.fromEntries(Object.entries(s).filter(([k]) => fields.split(",").includes(k)));
}

export function exitCode(shots: ShotData[]): number {
  const codes = shots.map((s) => s.error?.code);
  if (codes.includes(Code.notFresh) || codes.includes(Code.staleSchema)) return 5;
  if (shots.some((s) => s.status === "error")) return 4;
  return shots.length && shots.every((s) => s.status === "skip") ? 3 : 0;
}
