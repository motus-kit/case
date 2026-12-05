import { expect, test } from "bun:test";
import { Code } from "@motus-kit/case";
import { expectGolden } from "../../../scripts/golden";
import type { Client } from "./client";
import { diffLines } from "./diff";
import type { ShotData } from "./format";
import { type Io, main } from "./main";

const shot = (ref: string, more: Partial<ShotData> = {}): ShotData => ({
  target: "web",
  ref,
  status: "cached",
  path: `.case/shots/${ref}/web/default.png`,
  baseline: `.case/baseline/${ref}/web/default.png`,
  ...more,
});
const changed = shot("Button", {
  diff: {
    ratio: 0.0123,
    pixels: 512,
    side: ".case/shots/Button/web/default.side.png",
    crop: ".case/shots/Button/web/default.crop.png",
    box: { x: 4, y: 2, width: 90, height: 40 },
    boxes: [
      { x: 60, y: 2, width: 34, height: 40 },
      { x: 4, y: 10, width: 12, height: 12 },
    ],
    was: [200, 80],
    now: [200, 96],
    since: "2026-12-01T00:00:00.000Z",
  },
});
const worded = shot("Card", { tree: { path: "t", changes: ['- text "Save"', '+ text "Go"'] } });
const broken = shot("Price", {
  status: "error",
  error: { code: Code.renderThrew, message: "RangeError: no", at: "src/Price.tsx:3:14" },
});

function fake(shots: ShotData[]) {
  const lines: string[] = [];
  const calls: unknown[] = [];
  const client = {
    root: "/x",
    call: (method: string, params: unknown) => {
      calls.push([method, params]);
      return Promise.resolve({ req: "r1", ms: 12, shots });
    },
  } as unknown as Client;
  const out = (l: string) => void lines.push(l);
  const data: Io["data"] = (v, a) => {
    if (a.json) out(JSON.stringify(v));
    return Boolean(a.json);
  };
  return { io: { cwd: "/x", client, out, err: out, data }, lines, calls };
}

test("diff: numbers first, a line each, exit as check", async () => {
  const seen: string[] = [];
  for (const [args, shots] of [
    ["diff Button", [changed]],
    ["diff Card", [worded]],
    ["diff Button:default --target web", [shot("Button")]],
    ["diff", [changed, shot("Field"), broken]],
    ["diff", [shot("Field")]],
    ["diff Card --json", [worded]],
  ] as [string, ShotData[]][]) {
    const f = fake(shots);
    const code = await main(args.split(" "), f.io);
    seen.push(`$ casekit ${args}`, ...f.lines, `> ${JSON.stringify(f.calls[0])}`, `exit ${code}`);
  }
  const lines = seen.join("\n").replace(/ \d+d old/g, " 4d old");
  expectGolden(import.meta.dir, "diff", `${lines}\n`);
});

test("diff: the baseline's age in days", () => {
  const now = Date.parse("2026-12-05T01:00:00.000Z");
  expect(diffLines(changed, "r1", now)).toContain(
    "baseline web Button .case/baseline/Button/web/default.png 4d old",
  );
});
