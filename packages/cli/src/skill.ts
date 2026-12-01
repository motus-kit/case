// Install SKILL.md where Claude Code, GitHub Copilot and OpenCode look for it.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import SKILL from "../skills/case/SKILL.md" with { type: "text" };
import { type Args, Usage } from "./args";
import { findRoot } from "./client";
import type { Io } from "./main";

/** Folder per tool, and what shows the project uses it. `.github` alone may hold only workflows. */
const TOOLS: Record<string, { dir: string; signs: string[] }> = {
  claude: { dir: ".claude", signs: [".claude", "CLAUDE.md"] },
  github: {
    dir: ".github",
    signs: ["skills", "agents", "prompts", "instructions", "copilot-instructions.md"].map(
      (s) => `.github/${s}`,
    ),
  },
  opencode: { dir: ".opencode", signs: [".opencode", "opencode.json", "opencode.jsonc"] },
};
const HEAD = /^---\r?\n[\s\S]*?\r?\n---\r?\n/;
const BLOCK = /<!-- case:start[\s\S]*?<!-- case:end -->/;

/** Our block replaced or appended; text outside it, and frontmatter that is not ours, stays. */
export function merge(old: string | undefined, skill: string = SKILL): string {
  if (!old?.trim()) return skill;
  const head = HEAD.exec(skill)?.[0] ?? "";
  const block = BLOCK.exec(skill)?.[0] ?? "";
  const mine = HEAD.exec(old)?.[0];
  const rest = old.slice(mine?.length ?? 0);
  const top = mine && !/^\s*managed-by: case\r?$/m.test(mine) ? mine : head;
  const marks = rest.match(/<!-- case:(start|end)/g) ?? [];
  if (marks.join() !== "" && marks.join() !== "<!-- case:start,<!-- case:end")
    throw new Error("broken case:start / case:end marks");
  const body = BLOCK.test(rest)
    ? rest.replace(BLOCK, () => block)
    : `${rest.trimEnd() ? `${rest.trimEnd()}\n` : ""}\n${block}\n`;
  return top + body;
}

/** Agents read skills from the top of the repo. */
async function repo(cwd: string): Promise<string> {
  for (let dir = cwd; ; dir = dirname(dir)) {
    if (existsSync(join(dir, ".git"))) return dir;
    if (dir === dirname(dir)) return findRoot(cwd);
  }
}

export async function skill(a: Args, io: Io): Promise<number> {
  const bad = a._.find((n) => !Object.hasOwn(TOOLS, n));
  if (bad) throw new Usage(`unknown tool "${bad}"`, Object.keys(TOOLS).join(" "));
  const root = await repo(io.cwd);
  const used = Object.keys(TOOLS).filter((n) => TOOLS[n]?.signs.some((s) => existsSync(join(root, s))));
  const names = a._.length ? [...new Set(a._)] : used.length ? used : ["claude"];
  const files = names.map((tool) => {
    const path = join(root, TOOLS[tool]?.dir ?? "", "skills/case/SKILL.md");
    const old = existsSync(path) ? readFileSync(path, "utf8") : undefined;
    let text: string;
    try {
      text = merge(old);
    } catch (e) {
      throw new Error(`${relative(io.cwd, path)}: ${(e as Error).message}`);
    }
    const status = old === undefined ? "add" : old === text ? "same" : "update";
    return { tool, status, path, text };
  });
  for (const f of files) {
    if (f.status === "same" || a["dry-run"]) continue;
    mkdirSync(dirname(f.path), { recursive: true });
    writeFileSync(f.path, f.text);
  }
  const done = files.map(({ tool, status, path }) => ({ tool, status, path: relative(io.cwd, path) }));
  if (!io.data(done, a))
    for (const f of done)
      io.out(`${a["dry-run"] && f.status !== "same" ? "would " : ""}${f.status} ${f.tool} ${f.path}`);
  return 0;
}
