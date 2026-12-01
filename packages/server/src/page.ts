// What a doc says beyond props: a `.doc.md` beside it, for any platform, and where its source lives.
import { realpathSync } from "node:fs";
import { relative } from "node:path";

export type Page = {
  description?: string;
  status?: string;
  accessibility?: string;
  links?: Record<string, string>;
  meta?: Record<string, string>;
  guide?: string;
};

/** `Button.doc.tsx`, `.swift` or `.kt` → `Button.doc.md`. */
export const pageFile = (doc: string): string => doc.replace(/\.doc\.[^.]+$/, ".doc.md");

const FIELDS = ["description", "status", "accessibility"] as const;

/**
 * Front matter, then Markdown. A line is `key: value`; a key with nothing after it holds the indented
 * lines below it (`links:`, `meta:`). Any other key shows by the name, like `meta`.
 */
export function readPage(text: string): Page {
  const head = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text);
  const out: Page = {};
  const meta: Record<string, string> = {};
  let open: Record<string, string> | undefined;
  for (const line of head?.[1]?.split(/\r?\n/) ?? []) {
    const kv = /^(\s*)([^:#\s][^:]*?)\s*:\s*(.*)$/.exec(line);
    if (!kv) continue;
    const [, indent = "", key = "", raw = ""] = kv;
    const value = raw.trim().replace(/^(["'])(.*)\1$/, "$2");
    if (indent) {
      if (open) open[key] = value;
      continue;
    }
    open = undefined;
    if (!value && (key === "links" || key === "meta")) open = out[key] = {};
    else if ((FIELDS as readonly string[]).includes(key)) out[key as (typeof FIELDS)[number]] = value;
    else meta[key] = value;
  }
  if (Object.keys(meta).length) out.meta = { ...meta, ...out.meta };
  const guide = (head ? text.slice(head[0].length) : text).trim();
  return guide ? { ...out, guide } : out;
}

type Remote = { web: string; root: string };
const bin = Bun.which("git");
// No env: a git hook's GIT_DIR would point every folder at the hook's repo.
const git = (cwd: string, ...args: string[]) => {
  if (!bin) return "";
  const r = Bun.spawnSync([bin, ...args], { cwd, env: {}, stderr: "ignore" });
  return r.success ? r.stdout.toString().trim() : "";
};

/** The web address files are at, from the origin remote: GitHub or GitLab, at HEAD. */
export function remoteOf(cwd: string): Remote | undefined {
  const url = git(cwd, "remote", "get-url", "origin");
  const m = /^(?:https:\/\/|ssh:\/\/)?(?:git@)?(github\.com|gitlab\.com)[:/](.+?)(?:\.git)?\/?$/.exec(url);
  const top = m && git(cwd, "rev-parse", "--show-toplevel");
  if (!m || !top) return undefined;
  return {
    web: `https://${m[1]}/${m[2]}/${m[1] === "gitlab.com" ? "-/" : ""}blob/HEAD`,
    root: realpathSync(top),
  };
}

export function sourceLink(remote: Remote | undefined, file: string): string | undefined {
  if (!remote) return undefined;
  const path = relative(remote.root, realpathSync(file));
  return path.startsWith("..") ? undefined : `${remote.web}/${path.split("\\").join("/")}`;
}
