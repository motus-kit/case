import { Panel } from "./Panel";
import { Cells, useTick } from "./tick";

/** The agent's loop, as a track a dot runs round. Stops are where the work happens. */
const TRACK = [
  "                edit the component",
  "              .----------------------.",
  "              |                      |",
  "casekit check |                      | casekit shot",
  "              |                      |",
  "              '----------------------'",
  "                   look at the PNG",
].map((l) => l.padEnd(52));

/** The track's cells in order, clockwise from the top left corner. */
const PATH: [number, number][] = [
  ...Array.from({ length: 24 }, (_, i) => [1, 14 + i] as [number, number]),
  [2, 37],
  [3, 37],
  [4, 37],
  ...Array.from({ length: 24 }, (_, i) => [5, 37 - i] as [number, number]),
  [4, 14],
  [3, 14],
  [2, 14],
];

/** The label lit while the dot runs along its side. */
const side = (r: number, c: number) => (r === 1 ? 0 : c === 37 && r < 5 ? 3 : r === 5 ? 6 : 3.5);

const FACTS = [
  ["Short output", "one line a shot, the path first"],
  ["--json", "on every command"],
  ["Exit codes", "4 render error, 6 changed"],
  ["casekit skill", "teaches Claude, Codex, OpenCode"],
];

export type LoopProps = {
  /** Holds the dot still, for shots. */
  still?: boolean;
  /** The title and text beside the picture, as the home page shows it. Unset, the picture alone. */
  words?: boolean;
};

/** Built for agents: edit, shoot, look, check, round again, with nothing to read twice. */
export function Loop({ still = false, words = false }: LoopProps) {
  const t = useTick(70, still);
  const at = t % PATH.length;
  const trail = (r: number, c: number) => {
    for (let k = 0; k < 6; k++) {
      const [pr, pc] = PATH[(at - k + PATH.length) % PATH.length] ?? [0, 0];
      if (pr === r && pc === c) return "b";
    }
    if (!/[a-z]/i.test(TRACK[r]?.[c] ?? "")) return "d";
    // The left and right labels share row 3: each lights with its own side.
    const lit = side(...(PATH[at] ?? [0, 0]));
    return (r === 3 ? lit === (c < 14 ? 3.5 : 3) : lit === r) ? "b" : " ";
  };
  const rows = TRACK.map((row, r) =>
    [...row].map((ch, c) => (PATH[at]?.[0] === r && PATH[at]?.[1] === c ? "@" : ch)).join(""),
  );
  return (
    <Panel
      words={words}
      title="Built for agents"
      text="An agent edits, shoots, looks at the PNG and checks, round and round. Every step answers in a line it can act on."
      more={
        <dl className="facts">
          {FACTS.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      }
    >
      <Cells rows={rows} paint={trail} />
    </Panel>
  );
}
