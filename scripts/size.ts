// Package size budgets: source lines without blanks or comments, tests excluded.
import { readFileSync } from "node:fs";
import { Glob } from "bun";
import type { Failure } from "./lint/rules";

export const BUDGETS: Record<string, number> = {
  "packages/core": 900,
  // 3500, 400 for reading Swift docs without a toolchain, 350 for Kotlin ones and adb.
  // 4250, 100 for baselines, diffs and accepting them, 20 for descriptions and slot fills,
  // 40 for compiling JSX typed in the viewer and the doc's imports it may use,
  // 40 for dropping a run's unstarted shots when its caller goes away,
  // 30 for the summary and log layout `casekit start` prints,
  // 30 for a quieter terminal: a run summary, grouped build errors, real edits only, fixes seen after a failed build,
  // 25 for a diff an agent reads: the box around the change, was | now | marks in one picture, accept --dry-run,
  // 20 for --session: props and shot files of its own, held against the one baseline,
  // 15 for finding a doc saved or deleted before the watcher says so,
  // 45 for the tree beside each shot: kept, its changed lines said, accepted with it,
  // 5 for pruning deleted docs once per listing and plain per-pixel writes in diff: speed,
  // 40 for .case/ in one place: shots/, cache/, run/, a README, and clearing what an older case left,
  // 10 for shrinking an app's picture that is over maxEdge (React Native's view-shot can't be told),
  // 30 for flagging a tree's controls too small to tap or with no name, the same on every target.
  // 90 for React Native docs live in the viewer: the app's own Expo, started on first use.
  // 5 for red errors in casekit start; 10 for the React Native provider.
  "packages/server": 4925,
  // 920, 20 for saying a run was cancelled, 60 for a description of every flag in help,
  // 10 for one line per reason a run skipped, and how to connect a native app,
  // 25 for casekit manifest, the whole interface as data, 45 for its exit codes and output types,
  // 20 for every error naming what to run next, and errors as JSON under --json, 5 for --dry-run,
  // 40 for casekit accept, and a diff line with where it changed, 5 for --session,
  // 20 for casekit check: every doc, one summary, exit 6 for a change, 50 for casekit new,
  // 20 for shot --watch: a line, or JSON line, each time a save changes a shot,
  // 45 for casekit tree, and a shot's tree changes.
  // 5 for red errors in a terminal.
  "packages/cli": 1290,
  "packages/gen": 500,
  // 1200, 100 for the viewer's component pages, shot groups and recapture, 40 for baseline review,
  // 360 for the API table, descriptions, code editing and busy states,
  // 60 for controls picked by prop type, 40 for picking what fills a node prop,
  // 200 for the node prop editor: a dialog with a code editor, and node props as JSX in the code view,
  // 20 for accepting one device's shots and surviving a failed reload or a bad link,
  // 65 for the tree: what rendered, as text, with each node's box,
  // 70 for a .doc.md laid out as written: an intro, its own sections, the page's parts where it names them.
  // 60 for frames kept across pages, and a quiet error in a preview.
  "clients/web": 2440,
  // 400, 75 for the tree: the host tree as text, through the DOM node APIs.
  "clients/react-native": 490,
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
