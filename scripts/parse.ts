// Turn tool output into one-line failures. Anything unparsed is kept, so a crash never reads as a pass.
import { relative } from "node:path";
import type { Failure } from "./lint/rules";

const rel = (file: string) => relative(process.cwd(), file) || file;

const decode = (s: string) => s.replace(/%0A/gi, " ").replace(/%0D/gi, "").replace(/%25/g, "%");

export function parseBiome(out: string): Failure[] {
  return [...out.matchAll(/^::(?:error|warning) title=([^,]*),file=([^,]*),line=(\d+),[^:]*::(.*)$/gm)].map(
    ([, rule = "", file = "", line = "0", message = ""]) => ({
      file: rel(file),
      line: Number(line),
      rule: rule.split("/").at(-1) ?? rule,
      message: decode(message),
    }),
  );
}

export function parseTypes(out: string): Failure[] {
  return [...out.matchAll(/^(.+?)\((\d+),\d+\): error (TS\d+): (.*)$/gm)].map(
    ([, file = "", line = "0", rule = "", message = ""]) => ({ file, line: Number(line), rule, message }),
  );
}

// Each failing test prints its error, its stack, then "(fail) name [ms]".
export function parseTests(out: string): Failure[] {
  const failures: Failure[] = [];
  let block: string[] = [];
  let file = "test";
  for (const l of out.split("\n")) {
    const header = /^(\S+\.test\.tsx?):$/.exec(l);
    const end = /^\((fail|pass|skip|todo)\) (.*?)(?: \[[\d.]+m?s\])?$/.exec(l);
    if (header?.[1]) {
      file = header[1];
      block = [];
    } else if (end?.[1] === "fail") {
      const at = block.map((b) => /\(?(\/[^():]+\.tsx?):(\d+):\d+\)?$/.exec(b)).find((m) => m);
      const start = Math.max(
        0,
        block.findIndex((b) => /^\w*error:/i.test(b)),
      );
      const detail = block.slice(start).filter((b, i) => i === 0 || /^[-+] {2,}\S/.test(b));
      const message = detail.map((d) => d.replace(/\s+/g, " ").trim()).join(" ");
      failures.push({
        file: at?.[1] ? rel(at[1]) : file,
        line: Number(at?.[2] ?? 0),
        rule: "test",
        message: `${end[2]}: ${message}`,
      });
      block = [];
    } else if (end) block = [];
    else block.push(l);
  }
  return failures;
}
