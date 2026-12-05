import { useState } from "react";
import { Panel } from "./Panel";
import { Cells, useTick } from "./tick";

const WAS = [
  "+------------------------------+",
  "|  Invite team                 |",
  "|  Two seats left on this      |",
  "|  plan.                       |",
  "|                              |",
  "|           [ Later ] [ Save ] |",
  "+------------------------------+",
];
const NOW = [
  "+------------------------------+",
  "|  Invite team                 |",
  "|  Two seats left on this      |",
  "|  plan.                       |",
  "|                              |",
  "|        [ Later ] [ Ship it ] |",
  "+------------------------------+",
];

const VIEWS = ["Was", "Now", "Diff"] as const;
type View = (typeof VIEWS)[number];

const changed = (r: number, c: number) => WAS[r]?.[c] !== NOW[r]?.[c];
const share = () => {
  let n = 0;
  WAS.forEach((row, r) => {
    for (let c = 0; c < row.length; c++) if (changed(r, c)) n++;
  });
  return (n / (WAS.length * (WAS[0]?.length ?? 1))) * 100;
};

export type DiffProps = {
  /** The view it starts on; unset, it shows each in turn until you pick one. */
  view?: View;
  /** The title and text beside the picture, as the home page shows it. Unset, the picture alone. */
  words?: boolean;
};

/** A shot held against its baseline: what was, what is, and the cells between them. */
export function Diff({ view, words = false }: DiffProps) {
  const [clicked, pick] = useState<View>();
  const picked = clicked ?? view;
  const t = useTick(1600, picked !== undefined);
  const on = picked ?? VIEWS[t % VIEWS.length] ?? "Now";
  const rows = on === "Was" ? WAS : NOW;
  return (
    <Panel
      words={words}
      flip
      title="See what changed"
      text="casekit check holds every shot against its accepted baseline. It prints how much moved and where, and exits 6 so CI stops."
    >
      <div style={{ display: "grid", gap: 16, justifyItems: "center", maxWidth: "100%" }}>
        <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <span style={{ font: "500 13px var(--mono)", color: "var(--mark)" }}>
            {share().toFixed(1)}% changed
          </span>
          <fieldset className="seg" aria-label="Show" style={{ margin: 0 }}>
            {VIEWS.map((v) => (
              <button key={v} type="button" aria-pressed={v === on} onClick={() => pick(v)}>
                {v}
              </button>
            ))}
          </fieldset>
        </div>
        <Cells rows={rows} paint={(r, c) => (on !== "Diff" ? " " : changed(r, c) ? "m" : "d")} />
        <code style={{ font: "12px var(--mono)", color: "var(--dim)", overflowWrap: "anywhere" }}>
          diff web Card:footer box 168,98 120x36 .case/shots/Card/web/footer.side.png
        </code>
      </div>
    </Panel>
  );
}
