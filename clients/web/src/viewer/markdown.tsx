// Docs' Markdown, built as elements and never as HTML, so a doc can't inject markup.
import type { ReactNode } from "react";

const SAFE = /^(https?:|mailto:|#|\/|\.{0,2}\/)/i;
const INLINE =
  /`([^`]+)`|\*\*(.+?)\*\*|__(.+?)__|\*([^*\s][^*]*?)\*|(?<!\w)_([^_\s][^_]*?)_(?!\w)|\[([^\]]+)\]\(([^)\s]+)\)/g;

/** Code's comments, strings and keywords (in JS and TS only), by one pattern: colour, not parsing. */
const TOKEN =
  /(\/\*[\s\S]*?\*\/|(?<=^|\s)(?:#|\/\/)[^\n]*|^\$ )|("[^"\n]*"|'[^'\n]*')|\b(import|export|default|from|const|function|return|type)\b/gm;
const paint = (text: string, lang: string) => {
  const js = /^[jt]sx?$/.test(lang);
  const out: ReactNode[] = [];
  let at = 0;
  for (const m of text.matchAll(TOKEN)) {
    if (m[3] && !js) continue;
    out.push(
      text.slice(at, m.index),
      <span key={m.index} className={m[1] ? "c" : m[2] ? "s" : "k"}>
        {m[0]}
      </span>,
    );
    at = m.index + m[0].length;
  }
  return [...out, text.slice(at)];
};

/** A heading's words without its Markdown: a link keeps its label; `_` inside a word stays. */
export const plain = (text: string) =>
  text.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[`*]|(?<!\w)_|_(?!\w)/g, "");

/** A heading's anchor: its plain words, lowercased and dashed. */
export const slug = (text: string) =>
  plain(text)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "section";

export function Inline({ text }: { text: string }): ReactNode {
  const out: ReactNode[] = [];
  let at = 0;
  for (const m of text.matchAll(INLINE)) {
    const i = m.index;
    if (i > at) out.push(text.slice(at, i));
    const [all, code, b1, b2, i1, i2, label, href] = m;
    const k = i;
    if (code !== undefined) out.push(<code key={k}>{code}</code>);
    else if (b1 ?? b2)
      out.push(
        <strong key={k}>
          <Inline text={(b1 ?? b2) as string} />
        </strong>,
      );
    else if (i1 ?? i2)
      out.push(
        <em key={k}>
          <Inline text={(i1 ?? i2) as string} />
        </em>,
      );
    else if (label && href && SAFE.test(href))
      out.push(
        <a key={k} href={href} {...(/^https?:/.test(href) ? { target: "_blank", rel: "noreferrer" } : {})}>
          <Inline text={label} />
        </a>,
      );
    else out.push(label ?? all);
    at = i + all.length;
  }
  if (at < text.length) out.push(text.slice(at));
  return out;
}

type Block =
  | { kind: "h"; level: number; text: string; id: string }
  | { kind: "p" | "quote"; text: string }
  | { kind: "code"; lang: string; text: string }
  | { kind: "ul"; items: string[] }
  | { kind: "ol"; items: string[] }
  | { kind: "table"; head: string[]; rows: string[][] };

const LIST = /^\s*(?:([-*+])|(\d+)[.)])\s+(.*)$/;
/** A table's second line: `| --- | :--: |`. */
const RULE = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
/** A table starts here: a row, then a rule with as many cells. */
const isTable = (line: string, next = "") =>
  line.includes("|") && next.includes("|") && RULE.test(next) && cells(next).length === cells(line).length;
/** A table row's cells; `\|` is a pipe inside one. */
const cells = (l: string) =>
  l
    .trim()
    .replace(/^\||(?<!\\)\|$/g, "")
    .split(/(?<!\\)\|/)
    .map((c) => c.trim().replace(/\\\|/g, "|"));

export function blocks(md: string): Block[] {
  const lines = md.replace(/\r\n?/g, "\n").split("\n");
  const out: Block[] = [];
  const ids = new Set<string>();
  for (let i = 0; i < lines.length; ) {
    const line = lines[i] ?? "";
    const fence = /^\s*(```|~~~)\s*(\S*)/.exec(line);
    if (fence) {
      const end = lines.findIndex((l, j) => j > i && l.trim().startsWith(fence[1] as string));
      const stop = end < 0 ? lines.length : end;
      out.push({ kind: "code", lang: fence[2] ?? "", text: lines.slice(i + 1, stop).join("\n") });
      i = stop + 1;
      continue;
    }
    const h = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line);
    if (h) {
      const text = h[2] ?? "";
      let id = slug(text);
      for (let n = 2; ids.has(id); n++) id = `${slug(text)}-${n}`;
      out.push({ kind: "h", level: h[1]?.length ?? 1, text, id: ids.add(id) && id });
      i++;
      continue;
    }
    if (!line.trim()) {
      i++;
      continue;
    }
    if (isTable(line, lines[i + 1])) {
      const head = cells(line);
      const rows: string[][] = [];
      for (i += 2; i < lines.length && lines[i]?.includes("|"); i++) rows.push(cells(lines[i] ?? ""));
      out.push({ kind: "table", head, rows });
      continue;
    }
    const list = LIST.exec(line);
    if (list) {
      const kind = list[1] ? "ul" : "ol";
      const items: string[] = [];
      for (; i < lines.length; i++) {
        const l = lines[i] ?? "";
        const m = LIST.exec(l);
        if (m && (m[1] ? "ul" : "ol") === kind) items.push(m[3] ?? "");
        else if (l.trim() && /^\s+/.test(l) && items.length) items[items.length - 1] += ` ${l.trim()}`;
        else break;
      }
      out.push({ kind, items });
      continue;
    }
    const quote = line.startsWith(">");
    const para: string[] = [];
    for (; i < lines.length; i++) {
      const l = lines[i] ?? "";
      if (
        !l.trim() ||
        /^(#{1,6}\s|```|~~~)/.test(l) ||
        (!quote && (LIST.test(l) || isTable(l, lines[i + 1]))) ||
        l.startsWith(">") !== quote
      )
        break;
      para.push(quote ? l.replace(/^>\s?/, "") : l.trim());
    }
    out.push({ kind: quote ? "quote" : "p", text: para.join(" ") });
  }
  return out;
}

/** `shift` moves headings down, so a doc's `#` sits under the page's own headings. `ids` anchors them, for a page's contents. */
export function Markdown({ text, shift = 2, ids = false }: { text: string; shift?: number; ids?: boolean }) {
  return (
    <div className="md">
      {blocks(text).map((b, i) => {
        const k = `${i}${b.kind}`;
        if (b.kind === "h") {
          const H = `h${Math.min(6, b.level + shift)}` as "h3";
          return (
            <H key={k} id={ids ? b.id : undefined}>
              <Inline text={b.text} />
            </H>
          );
        }
        if (b.kind === "code")
          return (
            <pre key={k} className="md-code" data-lang={b.lang || undefined}>
              <code>{paint(b.text, b.lang)}</code>
            </pre>
          );
        if (b.kind === "table")
          return (
            <div key={k} className="md-table">
              <table>
                <thead>
                  <tr>
                    {b.head.map((c, j) => (
                      // biome-ignore lint/suspicious/noArrayIndexKey: a table never reorders
                      <th key={`${j}${c}`}>
                        <Inline text={c} />
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {b.rows.map((r, j) => (
                    // biome-ignore lint/suspicious/noArrayIndexKey: a table never reorders
                    <tr key={`${j}${r[0]}`}>
                      {b.head.map((_, n) => (
                        // biome-ignore lint/suspicious/noArrayIndexKey: a table never reorders
                        <td key={`${n}${r[n]}`}>
                          <Inline text={r[n] ?? ""} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        if ("items" in b) {
          const L = b.kind;
          return (
            <L key={k}>
              {b.items.map((item) => (
                <li key={item}>
                  <Inline text={item} />
                </li>
              ))}
            </L>
          );
        }
        const P = b.kind === "quote" ? "blockquote" : "p";
        return (
          <P key={k}>
            <Inline text={b.text} />
          </P>
        );
      })}
    </div>
  );
}
