// Package size budgets: source lines without blanks or comments, tests excluded.
import { readFileSync } from "node:fs";
import { Glob } from "bun";
import type { Failure } from "./lint/rules";

export const BUDGETS: Record<string, number> = {
  "packages/core": 900,
  // 3500, 400 for reading Swift docs without a toolchain, 350 for Kotlin ones and adb.
  // 4250, 100 for baselines, diffs and accepting them, 20 for descriptions and slot fills.
  "packages/server": 4370,
  "packages/cli": 900,
  "packages/gen": 500,
  // 1200, 100 for the viewer's component pages, shot groups and recapture, 40 for baseline review,
  // 360 for the API table, descriptions, code editing and busy states,
  // 60 for controls picked by prop type, 40 for picking what fills a node prop.
  "clients/web": 1800,
  "clients/react-native": 400,
};

export function countLines(text: string): number {
  let inBlock = false;
  return text.split("\n").filter((raw) => {
    const l = raw.trim();
    if (inBlock) {
      inBlock = !l.includes("*/");
      return false;
    }
    if (l.startsWith("/*")) {
      inBlock = !l.includes("*/");
      return false;
    }
    return l !== "" && !l.startsWith("//");
  }).length;
}

export async function packageSize(dir: string): Promise<number> {
  const files = await Array.fromAsync(new Glob(`${dir}/src/**/*.{ts,tsx}`).scan("."));
  return files
    .filter((f) => !/\.test\.tsx?$/.test(f))
    .reduce((n, f) => n + countLines(readFileSync(f, "utf8")), 0);
}

export async function checkSizes(budgets = BUDGETS): Promise<Failure[]> {
  const out: Failure[] = [];
  for (const [dir, max] of Object.entries(budgets)) {
    const n = await packageSize(dir);
    if (n > max)
      out.push({ file: `${dir}/package.json`, line: 1, rule: "size", message: `${n} lines > ${max}` });
  }
  return out;
}
