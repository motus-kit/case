// pnpm release minor|patch: raises VERSION, lists the pull requests merged since the last release in
// CHANGELOG.md, and opens the release pull request. Merging it releases (.github/workflows/release.yml).
import { readFileSync, writeFileSync } from "node:fs";
import { $ } from "bun";

const CONTRACT = "packages/core/src/contract.ts";
const LOG = "CHANGELOG.md";

function fail(m: string): never {
  console.error(m);
  process.exit(2);
}

const kind = process.argv[2];
if (kind !== "minor" && kind !== "patch") fail("usage: pnpm release minor|patch");
if ((await $`git status --porcelain --untracked-files=no`.text()).trim())
  fail("commit or set aside your changes first");
await $`git fetch -q origin main --tags`;

const m = (await $`git show origin/main:${CONTRACT}`.text()).match(/VERSION = "(\d+)\.(\d+)\.(\d+)"/);
if (!m) fail(`no VERSION in ${CONTRACT}`);
const [maj, min, pat] = m.slice(1).map(Number) as [number, number, number];
const next = kind === "minor" ? `${maj}.${min + 1}.0` : `${maj}.${min}.${pat + 1}`;

// Since the last release's tag; the first release lists everything.
const last = (
  await $`git describe --tags --abbrev=0 --match "v*" origin/main`.nothrow().quiet().text()
).trim();
const since = last ? (await $`git log -1 --format=%cI ${last}`.text()).trim() : "";
type Pr = { number: number; title: string; mergedAt: string };
const prs = (
  JSON.parse(
    await $`gh pr list --state merged --base main --limit 1000 --json number,title,mergedAt`.text(),
  ) as Pr[]
)
  .filter((p) => !since || Date.parse(p.mergedAt) > Date.parse(since))
  .filter((p) => !p.title.startsWith("Release "))
  .sort((a, b) => a.mergedAt.localeCompare(b.mergedAt));
if (!prs.length) fail(`nothing merged since ${last}`);

const day = new Date().toISOString().slice(0, 10);
const section = `## ${next} (${day})\n\n${prs.map((p) => `- ${p.title} (#${p.number})`).join("\n")}\n`;

await $`git switch -q -c release/${next} origin/main`;
writeFileSync(CONTRACT, readFileSync(CONTRACT, "utf8").replace(/VERSION = "[^"]+"/, `VERSION = "${next}"`));
const log = readFileSync(LOG, "utf8");
const at = log.indexOf("\n## ");
writeFileSync(
  LOG,
  at < 0 ? `${log.trimEnd()}\n\n${section}` : `${log.slice(0, at + 1)}${section}\n${log.slice(at + 1)}`,
);

await $`git commit -q -am ${`Release ${next}`}`;
await $`git push -q -u origin release/${next}`;
await $`gh pr create --base main --title ${`Release ${next}`} --body ${section}`;
