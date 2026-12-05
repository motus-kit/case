import { Panel } from "./Panel";
import { Cells, useTick } from "./tick";

/** One Save button, drawn the way each platform draws it, in the frame case renders it in. */
const PLATFORMS = [
  {
    name: "React",
    runs: "Headless Chromium",
    frame: [
      ".--------------------.",
      "| o o o  localhost   |",
      "|--------------------|",
      "|                    |",
      "|     [  Save  ]     |",
      "|                    |",
      "|                    |",
      "'--------------------'",
    ],
  },
  {
    name: "React Native",
    runs: "iOS simulator, and web",
    frame: [
      "  .--------------.  ",
      "  |    ------    |  ",
      "  |              |  ",
      "  |  (  Save  )  |  ",
      "  |              |  ",
      "  |              |  ",
      "  |     ----     |  ",
      "  '--------------'  ",
    ],
  },
  {
    name: "SwiftUI",
    runs: "iOS simulator",
    frame: [
      "  .--------------.  ",
      "  |    ------    |  ",
      "  |              |  ",
      "  |   ( Save )   |  ",
      "  |              |  ",
      "  |              |  ",
      "  |     ----     |  ",
      "  '--------------'  ",
    ],
  },
  {
    name: "Compose",
    runs: "Android emulator or device",
    frame: [
      "  .--------------.  ",
      "  |       o      |  ",
      "  |              |  ",
      "  |  [= SAVE =]  |  ",
      "  |              |  ",
      "  |              |  ",
      "  |   <  O  =    |  ",
      "  '--------------'  ",
    ],
  },
];

export type PlatformsProps = {
  /** Which one is lit; unset, each in turn. */
  lit?: number;
  /** The title and text beside the picture, as the home page shows it. Unset, the picture alone. */
  words?: boolean;
};

const button = /[[(][^\])]*[\])]/;

/** Four platforms, one doc format, one CLI. The lit one shows its shot being taken. */
export function Platforms({ lit, words = false }: PlatformsProps) {
  const t = useTick(1400, lit !== undefined, lit ?? 0);
  const on = lit ?? t % PLATFORMS.length;
  return (
    <Panel
      words={words}
      flip
      title="One doc, four platforms"
      text="The same doc and the same CLI everywhere. case drives the real renderer: a browser, the iOS simulator, an Android emulator."
    >
      <ul
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(2, auto)",
          gap: "28px 40px",
          margin: 0,
          padding: 0,
          listStyle: "none",
        }}
      >
        {PLATFORMS.map((p, i) => {
          const hot = i === on;
          return (
            <li key={p.name} style={{ opacity: hot ? 1 : 0.55, transition: "opacity .4s" }}>
              <Cells
                rows={p.frame}
                paint={(r, c) => {
                  const m = button.exec(p.frame[r] ?? "");
                  const inButton = m && c >= m.index && c < m.index + m[0].length;
                  return inButton ? (hot ? "b" : " ") : "d";
                }}
              />
              <p style={{ margin: "12px 0 0", fontWeight: 600 }}>{p.name}</p>
              <p style={{ margin: 0, color: "var(--dim)", fontSize: 13 }}>{p.runs}</p>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
