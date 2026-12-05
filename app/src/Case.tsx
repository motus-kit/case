import { useState } from "react";
import { Cells, useTick } from "./tick";

/** What the viewfinder develops, in turn: a shot each, as `casekit shot` prints it. */
const SHOTS = [
  {
    cmd: "casekit shot Button:danger",
    out: "shot web Button:danger 71x36 49ms",
    pic: [
      "",
      "",
      "           +--------------+",
      "           |    Delete    |",
      "           +--------------+",
      "",
      "",
    ],
  },
  {
    cmd: "casekit shot Switch:on",
    out: "shot web Switch:on 320x88 52ms",
    pic: [
      "",
      "   Notifications        ( ==o)",
      "   ----------------------------",
      "   Sounds               (o-- )",
      "   ----------------------------",
      "   Badges               ( ==o)",
      "",
    ],
  },
  {
    cmd: "casekit shot Card:footer",
    out: "shot web Card:footer 300x164 61ms",
    pic: [
      "  +----------------------------+",
      "  |  ##   Ada Lovelace         |",
      "  |  ##   Analyst, London      |",
      "  |                            |",
      "  |  [ Message ]   [ Follow ]  |",
      "  +----------------------------+",
      "",
    ],
  },
];

const W = 36;
const H = 7;
const NOISE = " .:'`-";
const HOLD = 22;

/** Undeveloped film: the same cell flickers the same way, so it reads as grain, not rain. */
const grain = (r: number, c: number, t: number) =>
  NOISE[(r * 7 + c * 13 + t * 5 + ((r * c) % 7)) % NOISE.length] ?? " ";

/** The viewfinder: noise that a scan line develops into the component, one shot after another. */
function Finder({ still }: { still: boolean }) {
  const t = useTick(110, still, H + 1);
  const cycle = H + 1 + HOLD;
  const shot = SHOTS[Math.floor(t / cycle) % SHOTS.length] ?? SHOTS[0];
  const scan = t % cycle;
  const pic = shot?.pic.map((l) => l.padEnd(W)) ?? [];
  const rows = [`+--${" ".repeat(W - 6)}--+`];
  const keys: string[] = [" "];
  for (let r = 0; r < H; r++) {
    const line =
      r < scan
        ? (pic[r] ?? "")
        : r === scan
          ? "=".repeat(W)
          : [...Array(W)].map((_, c) => grain(r, c, t)).join("");
    rows.push(
      `${r === 0 || r === H - 1 ? "|" : " "}${line.slice(1, W - 1)}${r === 0 || r === H - 1 ? "|" : " "}`,
    );
    keys.push(r < scan ? " " : r === scan ? "b" : "d");
  }
  rows.push(`+--${" ".repeat(W - 6)}--+`);
  keys.push(" ");
  const done = scan > H;
  return (
    <div>
      <Cells
        rows={rows}
        paint={(r, c) => (c === 0 || c === W - 1 || r === 0 || r === H + 1 ? "d" : (keys[r] ?? " "))}
      />
      <pre className="ascii" style={{ marginTop: 14 }}>
        <span className="d">$ </span>
        {shot?.cmd}
        {"\n"}
        <span className={done ? "b" : "d"}>{done ? shot?.out : "rendering…"}</span>
      </pre>
    </div>
  );
}

export type CaseProps = {
  /** The headline. */
  title?: string;
  /** Under the headline. */
  children?: string;
  /** The install command. */
  install?: string;
  /** Holds the viewfinder on its first picture, for shots. */
  still?: boolean;
  /** The title and text beside the picture, as the home page shows it. Unset, the picture alone. */
  words?: boolean;
};

/** The front of the site: what case is, how to get it, and a shot being taken. */
export function Case({
  title = "Every component, in any state, one command away.",
  children = "Write a small doc beside a component. case renders it in a real browser, simulator or emulator, and gives you back a PNG, a diff against the last accepted shot, and a live page.",
  install = "npm i -D @motus-kit/case",
  still = false,
  words = false,
}: CaseProps) {
  const [copied, setCopied] = useState(false);
  const copy = () =>
    navigator.clipboard.writeText(install).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    });
  if (!words)
    return (
      <section className="panel bare" aria-label="case">
        <div className="pic">
          <Finder still={still} />
        </div>
      </section>
    );
  return (
    <section className="panel" aria-label="case">
      <div className="split">
        <div>
          <h1 className="lede">{title}</h1>
          <p className="sub">{children}</p>
          <div className="cmd">
            <code>{install}</code>
            <button
              type="button"
              onClick={copy}
              aria-label={copied ? "Copied" : "Copy"}
              title={copied ? "Copied" : "Copy"}
            >
              <svg viewBox="0 0 16 16" aria-hidden="true">
                {copied ? (
                  <path d="M3 8.5l3 3 7-7" />
                ) : (
                  <>
                    <rect x="5.5" y="5.5" width="8" height="8" rx="1.5" />
                    <path d="M10.5 3.5v-.5a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h.5" />
                  </>
                )}
              </svg>
            </button>
          </div>
          <p className="note">React, React Native, SwiftUI and Compose. macOS and Linux. MIT.</p>
        </div>
        <div className="pic">
          <Finder still={still} />
        </div>
      </div>
    </section>
  );
}
