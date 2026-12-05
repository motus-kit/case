import { Panel } from "./Panel";
import { useTick } from "./tick";

/** From `pnpm bench --ci` on a GitHub Linux runner. docs/bench.md has how. */
const ROWS: [string, number][] = [
  ["Prop edit to preview", 6.2],
  ["Shot, cached", 54],
  ["Doc save to preview", 133],
  ["First shot, browser launch", 437],
  ["100 shots, cold", 1750],
];

const BAR = 28;
const max = Math.max(...ROWS.map(([, ms]) => ms));
/** On a log scale, so 6 ms and 1.7 s both read. */
const cells = (ms: number) => Math.max(1, Math.round((Math.log10(ms + 1) / Math.log10(max + 1)) * BAR));

export type SpeedProps = {
  /** Draws the bars full at once, for shots. */
  still?: boolean;
  /** The title and text beside the picture, as the home page shows it. Unset, the picture alone. */
  words?: boolean;
};

/** What each step costs, drawn as it fills. */
export function Speed({ still = false, words = false }: SpeedProps) {
  const t = useTick(40, still, BAR);
  const grown = Math.min(BAR, t);
  return (
    <Panel
      words={words}
      title="Fast enough for every save"
      text="Props edit the preview in milliseconds. A cached shot is free, so agents can shoot after every change."
    >
      <div style={{ overflowX: "auto", maxWidth: "100%" }}>
        <table className="ascii speed" style={{ borderCollapse: "collapse", lineHeight: 1.9 }}>
          <caption
            style={{ textAlign: "left", color: "var(--dim)", font: "13px var(--sans)", paddingBottom: 10 }}
          >
            Milliseconds, log scale, from the CI bench.
          </caption>
          <tbody>
            {ROWS.map(([name, ms]) => {
              const n = Math.min(cells(ms), grown);
              return (
                <tr key={name}>
                  <th
                    scope="row"
                    style={{
                      textAlign: "left",
                      fontWeight: 400,
                      font: "14px var(--sans)",
                      paddingRight: 20,
                      minWidth: 120,
                    }}
                  >
                    {name}
                  </th>
                  <td aria-hidden="true" style={{ whiteSpace: "pre", paddingRight: 14 }}>
                    <span style={{ color: "var(--blue)" }}>{"#".repeat(n)}</span>
                    <span style={{ color: "var(--faint)" }}>{".".repeat(BAR - n)}</span>
                  </td>
                  <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                    {ms < 10 ? ms.toFixed(1) : ms} ms
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
