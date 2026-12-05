import { useEffect, useState } from "react";

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A count that goes up every `ms`, from 0. Stopped (left at `rest`) when `still`, or when the reader asks for less motion. */
export function useTick(ms: number, still = false, rest = 0): number {
  const stop = still || calm();
  const [n, set] = useState(stop ? rest : 0);
  useEffect(() => {
    if (stop) return set(rest);
    const t = setInterval(() => set((x) => x + 1), ms);
    return () => clearInterval(t);
  }, [ms, stop, rest]);
  return n;
}

/** Text as cells, coloured by a key: `.` dim, `b` blue, `m` mark, anything else plain. */
export function Cells({ rows, paint }: { rows: string[]; paint?: (r: number, c: number) => string }) {
  return (
    <pre className="ascii" aria-hidden="true">
      {rows.map((row, r) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: rows are places, not items
        <span key={r}>
          {paint ? runs(row, (c) => paint(r, c)) : row}
          {"\n"}
        </span>
      ))}
    </pre>
  );
}

/** Joins neighbouring characters of one colour into one span. */
function runs(row: string, key: (c: number) => string) {
  const out: { k: string; s: string }[] = [];
  [...row].forEach((ch, c) => {
    const k = key(c);
    const last = out.at(-1);
    if (last?.k === k) last.s += ch;
    else out.push({ k, s: ch });
  });
  return out.map((x, i) =>
    x.k === " " ? (
      x.s
    ) : (
      <span
        // biome-ignore lint/suspicious/noArrayIndexKey: runs are places, not items
        key={i}
        className={x.k}
      >
        {x.s}
      </span>
    ),
  );
}
