import { Panel } from "./Panel";
import { useTick } from "./tick";

/** A line: `$` typed by hand, the rest printed. `!` is a failure, `~` a quiet line. */
type Line = string;

/** Sessions from examples/web, trimmed. */
export const SESSIONS = {
  shot: [
    "$ casekit shot Button:danger",
    "shot web Button:danger .case/shots/Button/web/danger.png 71x36 49ms r1",
    "$ casekit shot Button:danger",
    "~cached web Button:danger .case/shots/Button/web/danger.png 71x36 0ms r2",
  ],
  inspect: [
    "$ casekit inspect Button",
    "Button  web",
    "~  src/Button.tsx:16   src/Button.doc.tsx",
    '  title: string                        = "Save"',
    "  disabled?: boolean                   = false",
    '  tone?: "danger" | "normal" | "quiet" = "normal"',
    "  onPress?: () => void                 action",
  ],
  check: [
    "$ casekit set Button title=Ship",
    'set Button title="Ship"',
    "$ casekit check",
    "!diff web Button 8.9% box 62,0 90x104 .case/shots/Button/web/default.side.png",
    "summary 37 same 1 diff 733ms r4",
    "!check failed exit 6",
  ],
  tree: [
    "$ casekit tree Button:danger",
    "button 0,0 71x36",
    '  text "Delete" 14,9 43x17',
    "$ casekit ls",
    "Badge web variants default good warn bad",
    "Button web variants default disabled quiet danger",
  ],
} satisfies Record<string, Line[]>;

export type TerminalProps = {
  /** Which session plays. */
  session?: keyof typeof SESSIONS;
  /** Shows it all at once, for shots. */
  still?: boolean;
  /** The title and text beside the picture, as the home page shows it. Unset, the picture alone. */
  words?: boolean;
};

/** How far each line has got, in characters, by tick `t`: typed lines a character a tick, printed ones at once. */
function progress(lines: Line[], t: number): number[] {
  let left = t;
  return lines.map((l) => {
    const cost = l.startsWith("$") ? l.length + 4 : 3;
    const done = Math.min(cost, left);
    left -= cost;
    if (done <= 0) return 0;
    return l.startsWith("$") ? Math.min(l.length, 2 + Math.max(0, done - 4)) : done >= cost ? l.length : 0;
  });
}

/** A terminal playing a case session, a key at a time, round and round. */
export function Terminal({ session = "shot", still = false, words = false }: TerminalProps) {
  const lines = SESSIONS[session];
  const total = lines.reduce((n, l) => n + (l.startsWith("$") ? l.length + 4 : 3), 0);
  const t = useTick(45, still, total) % (total + 40);
  const shown = progress(lines, t);
  const typing = shown.findIndex((n, i) => n < (lines[i]?.length ?? 0));
  return (
    <Panel
      words={words}
      title="Output you can grep"
      text="One line a result, the path first. Add --json to any command for the same thing as data."
    >
      <div className="term" role="img" aria-label={lines.join("\n")}>
        <header>
          <i />
          <i />
          <i />
        </header>
        <pre aria-hidden="true">
          {/* Every line is laid out from the start, the untyped part hidden, so the panel never changes height. */}
          {lines.map((l, i) => {
            const n = shown[i] ?? 0;
            const kind = l[0] === "$" ? "in" : l[0] === "!" ? "m" : l[0] === "~" ? "d" : "";
            const text = l.slice(kind ? (kind === "in" ? 2 : 1) : 0);
            const done = kind === "in" ? Math.max(0, n - 2) : n ? text.length : 0;
            return (
              <div
                // biome-ignore lint/suspicious/noArrayIndexKey: lines are fixed
                key={i}
                className={kind === "in" ? "in" : undefined}
                data-off={!n && i !== typing ? "" : undefined}
                style={
                  kind && kind !== "in" ? { color: `var(--${kind === "m" ? "mark" : "dim"})` } : undefined
                }
              >
                {text.slice(0, done)}
                {i === typing && <span className="caret" />}
                <span className="later">{text.slice(done)}</span>
              </div>
            );
          })}
          <div className="in" data-off={typing < 0 ? undefined : ""}>
            <span className="caret" />
          </div>
        </pre>
      </div>
    </Panel>
  );
}
