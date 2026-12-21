// Turn bundle stack frames into source positions.
import { Code, type ErrorInfo, type Infer, type RenderError } from "@motus-kit/case";

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
type SourceMap = { sources: string[]; mappings: string; sourceRoot?: string };

function vlq(text: string): number[] {
  const out: number[] = [];
  let value = 0;
  let shift = 0;
  for (const c of text) {
    const n = B64.indexOf(c);
    value |= (n & 31) << shift;
    shift += 5;
    if (n & 32) continue;
    out.push(value & 1 ? -(value >> 1) : value >> 1);
    value = shift = 0;
  }
  return out;
}

/** 1-based line and column in, "source:line:col" out. */
function lookup(map: SourceMap, line: number, col: number): string | undefined {
  let [source, srcLine, srcCol] = [0, 0, 0];
  let best: string | undefined;
  for (const [i, text] of map.mappings.split(";").entries()) {
    if (i >= line) break;
    let at = 0;
    for (const seg of text.split(",")) {
      const [dc = 0, ds, dl = 0, dcol = 0] = vlq(seg);
      at += dc;
      if (ds === undefined) continue;
      source += ds;
      srcLine += dl;
      srcCol += dcol;
      if (i === line - 1 && at < col) best = `${map.sources[source]}:${srcLine + 1}:${srcCol + 1}`;
    }
  }
  return best;
}

const FRAME = /(?:https?:\/\/[^/\s]+)\/([^\s:/]+\.js):(\d+):(\d+)/;

/** Rewrite every bundle frame in a stack. `read` gives a file's source map text. */
export async function mapStack(
  stack: string,
  read: (file: string) => Promise<string | undefined>,
  show: (source: string) => string,
): Promise<string> {
  const maps = new Map<string, SourceMap | undefined>();
  const lines: string[] = [];
  for (const l of stack.split("\n")) {
    const m = FRAME.exec(l);
    const file = m?.[1];
    if (!m || !file) {
      lines.push(l);
      continue;
    }
    if (!maps.has(file)) {
      const text = await read(file);
      maps.set(file, text ? (JSON.parse(text) as SourceMap) : undefined);
    }
    const map = maps.get(file);
    const pos = map && lookup(map, Number(m[2]), Number(m[3]));
    lines.push(pos ? l.replace(m[0], show(pos)) : l);
  }
  return lines.join("\n");
}

/** First frame in the user's own code. */
export function userFrame(stack: string): string | undefined {
  for (const l of stack.split("\n")) {
    const m = /([^\s()]+\.[cm]?[jt]sx?:\d+:\d+|[^\s()]+\/[^\s()]+\.kt:\d+)/.exec(l);
    if (m?.[1] && !/node_modules|clients\/(web|react-native)\/src|case-(web|react-native)|https?:/.test(m[1]))
      return m[1];
  }
  return undefined;
}

/** A native app's render error, its paths made relative to the root. */
export function explainNative(root: string, e: Infer<typeof RenderError>): Infer<typeof ErrorInfo> {
  const local = (s: string) => s.replaceAll(`${root}/`, "");
  const stack = e.stack && local(e.stack);
  const componentStack = e.componentStack && local(e.componentStack);
  const at = userFrame(stack ?? "") ?? userFrame(componentStack ?? "");
  return {
    ...{ code: Code.renderThrew, message: e.message },
    ...(at ? { at } : {}),
    ...(stack ? { stack } : {}),
    ...(componentStack ? { componentStack } : {}),
  };
}
