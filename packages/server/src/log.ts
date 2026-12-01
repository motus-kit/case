import { existsSync, mkdirSync, renameSync, statSync } from "node:fs";
import { appendFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { Infer, LogLevel, LogLine, Params, ServerMethods } from "@motus-kit/case";

export type Level = Infer<typeof LogLevel>;
type Line = Infer<typeof LogLine>;
const LEVELS: Level[] = ["error", "warn", "info", "debug"];
const KEEP = 2000;
const MAX_FILE = 5_000_000;

const clock = (iso: string) => {
  const d = new Date(iso);
  const p = (n: number, w = 2) => String(n).padStart(w, "0");
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}.${p(d.getMilliseconds(), 3)}`;
};

export const formatLine = (l: Line): string =>
  `${clock(l.time)} ${l.verb} ${l.text}${l.count ? ` ×${l.count}` : ""}${l.req ? ` ${l.req}` : ""}`;

/** A terminal's layout: time, level, [subject], text, in columns. */
export const formatTerm = (l: Line): string =>
  `${clock(l.time)}  ${l.level.padEnd(5)}  ${`[${l.verb}]`.padEnd(12)} ${l.text}${l.count ? ` ×${l.count}` : ""}${l.req ? ` ${l.req}` : ""}`;

export class Log {
  readonly lines: Line[] = [];
  #term: ((l: Line) => void) | undefined;
  #buffer: string[] = [];
  #file: string | undefined;
  #timer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly opts: {
      level?: Level;
      json?: boolean;
      file?: string;
      print?: (s: string) => void;
      now?: () => number;
    } = {},
  ) {
    this.#file = opts.file;
    if (this.#file) mkdirSync(dirname(this.#file), { recursive: true });
  }

  write(level: Level, verb: string, text: string, req?: string): void {
    if (LEVELS.indexOf(level) > LEVELS.indexOf(this.opts.level ?? "info")) return;
    const now = this.opts.now?.() ?? Date.now();
    const time = new Date(now).toISOString();
    const last = this.lines.at(-1);
    // Repeats within a second fold into the line they repeat.
    if (last && last.verb === verb && last.text === text && now - Date.parse(last.time) < 1000) {
      last.count = (last.count ?? 1) + 1;
      return;
    }
    if (last?.count) this.#emit(last);
    const line: Line = { time, level, verb, text, ...(req ? { req } : {}) };
    this.lines.push(line);
    if (this.lines.length > KEEP) this.lines.shift();
    this.#emit(line);
  }

  info = (verb: string, text: string, req?: string) => this.write("info", verb, text, req);
  warn = (verb: string, text: string, req?: string) => this.write("warn", verb, text, req);
  error = (verb: string, text: string, req?: string) => this.write("error", verb, text, req);

  list(f: Params<ServerMethods["logs.list"]> = {}): Line[] {
    const max = LEVELS.indexOf(f.level ?? "debug");
    return this.lines
      .filter(
        (l) =>
          LEVELS.indexOf(l.level) <= max &&
          (!f.since || Date.parse(l.time) >= f.since) &&
          (!f.req || l.req === f.req) &&
          (!f.grep || formatLine(l).includes(f.grep)),
      )
      .slice(-(f.limit ?? 50));
  }

  /** A client's line: our own browser's pages come and go with every build, so theirs are debug. */
  client(i: { target: string; role: string }, verb: string, text: string): void {
    this.write(i.role === "capture" && i.target === "web" ? "debug" : "info", verb, text);
  }

  /** Prints the lines kept so far, then each new one, but those of `skip`, as formatTerm lays them out. */
  tail(print: (s: string) => void, skip: string[] = []): void {
    const show = (l: Line) => !skip.includes(l.verb) && print(formatTerm(l));
    for (const l of this.lines) show(l);
    this.#term = show;
  }

  #emit(line: Line): void {
    const text = this.opts.json ? JSON.stringify(line) : formatLine(line);
    this.opts.print?.(text);
    this.#term?.(line);
    if (!this.#file) return;
    this.#buffer.push(text);
    this.#timer ??= setTimeout(() => void this.flush(), 100);
  }

  async flush(): Promise<void> {
    clearTimeout(this.#timer);
    this.#timer = undefined;
    const file = this.#file;
    if (!file || !this.#buffer.length) return;
    const text = `${this.#buffer.join("\n")}\n`;
    this.#buffer = [];
    if (existsSync(file) && statSync(file).size > MAX_FILE) renameSync(file, `${file}.1`);
    await appendFile(file, text).catch(() => {});
  }
}
