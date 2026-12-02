// What the tree says that a person would trip on, as flags on its lines: a control too small to
// hit, or one a screen reader has no name for. One place, so every target gets the same checks.

/** The least edge a finger hits, in points: Apple's 44, Android's 48, WCAG 2.2's 24 for a mouse. */
const LEAST = { web: 24, ios: 44, "react-native": 44, android: 48 } as const;
const USED = /^(button|link|checkbox|radio|switch|slider|tab|combobox|textbox)$/;
const NAMED = /^(button|link|checkbox|radio|switch|slider|tab|combobox|textbox|image)$/;
const LINE = /^( *)(\S+)( "(?:[^"\\]|\\.)*")?(.*?) (-?\d+),(-?\d+) (\d+)x(\d+)$/;

export function lint(tree: string, target: string): string {
  const least: number = LEAST[target as keyof typeof LEAST] ?? 44;
  const lines = tree.split("\n");
  const parsed = lines.map((l) => LINE.exec(l));
  return lines
    .map((line, i) => {
      const m = parsed[i];
      if (!m) return line;
      const [, pad = "", role = "", name, rest = "", x, y, w, h] = m;
      const flags: string[] = [];
      if (USED.test(role) && (Number(w) < least || Number(h) < least)) flags.push("small");
      if (NAMED.test(role) && !name && !said(parsed, i, pad.length)) flags.push("unnamed");
      if (!flags.length) return line;
      return `${pad}${role}${name ?? ""}${rest} ${flags.join(" ")} ${x},${y} ${w}x${h}`;
    })
    .join("\n");
}

/** A line below, nested in this one, that has words: a button's label, say. */
function said(parsed: (RegExpExecArray | null)[], i: number, depth: number): boolean {
  for (let j = i + 1; j < parsed.length; j++) {
    const m = parsed[j];
    if (!m || (m[1] ?? "").length <= depth) return false;
    if (m[3]) return true;
  }
  return false;
}
