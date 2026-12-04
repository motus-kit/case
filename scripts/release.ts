// pnpm release minor|patch: branches release/x.y.z from main, raises VERSION and drafts its CHANGELOG.md section.
// pnpm release open: checks the release and the examples' baselines, commits, pushes and opens the release pull request.
// pnpm release verify: the same checks, printing the notes; CI runs it before tagging. See RELEASE.md.
// Everything here is fixed steps. The only free-form part is the notes someone writes in the draft.
import { readFileSync, writeFileSync } from "node:fs";
import { $ } from "bun";

const CONTRACT = "packages/core/src/contract.ts";
const LOG = "CHANGELOG.md";
const DRAFT = "<!-- draft:";

type Version = [number, number, number];
type Pr = { number: number; title: string; mergedAt: string };

function fail(m: string): never {
  console.error(m);
  process.exit(2);
}

const show = (v: Version) => v.join(".");
const parse = (s: string): Version | undefined => {
  const m = s.match(/(\d+)\.(\d+)\.(\d+)/);
  return m ? (m.slice(1).map(Number) as Version) : undefined;
};
const version = (src: string) =>
  parse(src.match(/VERSION = "([^"]+)"/)?.[1] ?? "") ?? fail(`no VERSION in ${CONTRACT}`);
const lastTag = async (ref: string) =>
  (await $`git describe --tags --abbrev=0 --match "v*" ${ref}`.nothrow().quiet().text()).trim();

/** This version's section of the changelog, without its heading. */
function section(v: string): string | undefined {
  const lines = readFileSync(LOG, "utf8").split("\n");
  const start = lines.findIndex((l) => l.startsWith(`## ${v} `));
  if (start < 0) return undefined;
  const end = lines.findIndex((l, i) => i > start && l.startsWith("## "));
  return lines
    .slice(start + 1, end < 0 ? undefined : end)
    .join("\n")
    .trim();
}

/** Minor or patch on the last tag, never major, and written-up notes. Returns the notes. */
async function verify(): Promise<string> {
  const v = version(readFileSync(CONTRACT, "utf8"));
  const last = parse(await lastTag("HEAD"));
  if (last) {
    const [a, b, c] = last;
    const ok = [show([a, b + 1, 0]), show([a, b, c + 1])];
    if (!ok.includes(show(v)))
      fail(`VERSION ${show(v)} must be ${ok.join(" or ")}: minor or patch on v${show(last)}`);
  } else if (v[0] !== 0) fail(`VERSION ${show(v)}: no major releases yet, keep it 0.x.y`);
  const notes = section(show(v));
  if (!notes) fail(`${LOG} has no notes under "## ${show(v)} (date)"`);
  if (notes.includes(DRAFT))
    fail(`${LOG}: ${show(v)} is still a draft; write the notes and delete the ${DRAFT} line`);
  return notes;
}

async function start(kind: string) {
  if ((await $`git status --porcelain --untracked-files=no`.text()).trim())
    fail("commit or set aside your changes first");
  await $`git fetch -q origin main --tags`;
  const [a, b, c] = version(await $`git show origin/main:${CONTRACT}`.text());
  const next = show(kind === "minor" ? [a, b + 1, 0] : [a, b, c + 1]);

  // Merged since the last release's tag; the first release lists everything.
  const last = await lastTag("origin/main");
  const since = last ? Date.parse((await $`git log -1 --format=%cI ${last}`.text()).trim()) : 0;
  const prs = (
    JSON.parse(
      await $`gh pr list --state merged --base main --limit 1000 --json number,title,mergedAt`.text(),
    ) as Pr[]
  )
    .filter((p) => Date.parse(p.mergedAt) > since && !p.title.startsWith("Release "))
    .sort((x, y) => x.mergedAt.localeCompare(y.mergedAt));
  if (!prs.length) fail(`nothing merged since ${last}`);

  const day = new Date().toISOString().slice(0, 10);
  const draft = [
    `## ${next} (${day})`,
    "",
    `${DRAFT} rewrite the list below as notes for people using case (see RELEASE.md), then delete this line -->`,
    "",
    ...prs.map((p) => `- ${p.title} (#${p.number})`),
    "",
  ].join("\n");

  await $`git switch -q -c release/${next} origin/main`;
  writeFileSync(CONTRACT, readFileSync(CONTRACT, "utf8").replace(/VERSION = "[^"]+"/, `VERSION = "${next}"`));
  const log = readFileSync(LOG, "utf8");
  const at = log.indexOf("\n## ");
  writeFileSync(
    LOG,
    at < 0 ? `${log.trimEnd()}\n\n${draft}` : `${log.slice(0, at + 1)}${draft}\n${log.slice(at + 1)}`,
  );
  console.log(`release/${next}: VERSION ${next}, ${prs.length} pull requests drafted in ${LOG}.`);
  console.log(`Next: write the notes under "## ${next}", then pnpm release open.`);
}

async function open() {
  const branch = (await $`git branch --show-current`.text()).trim();
  const v = show(version(readFileSync(CONTRACT, "utf8")));
  if (branch !== `release/${v}`) fail(`on ${branch}: pnpm release open runs on release/${v}`);
  await $`git fetch -q origin main --tags`;
  const notes = await verify();
  const changed = (await $`git status --porcelain --untracked-files=no`.text()).trim().split("\n");
  const extra = changed.filter((l) => l && !l.endsWith(CONTRACT) && !l.endsWith(LOG));
  if (extra.length) fail(`a release changes only ${CONTRACT} and ${LOG}:\n${extra.join("\n")}`);
  // The gate: every example still shoots and matches its committed baselines, pixel for pixel on their OS.
  const gate = await $`bun scripts/test.ts examples`.env({ ...process.env, REQUIRE_BROWSER: "1" }).nothrow();
  if (gate.exitCode) fail("an example no longer matches its baselines: pnpm test examples");
  await $`git commit -q -m ${`Release ${v}`} -- ${CONTRACT} ${LOG}`;
  await $`git push -q -u origin release/${v}`;
  await $`gh pr create --base main --title ${`Release ${v}`} --body ${notes}`;
}

const cmd = process.argv[2] ?? "";
if (cmd === "minor" || cmd === "patch") await start(cmd);
else if (cmd === "open") await open();
else if (cmd === "verify") console.log(await verify());
else if (cmd === "major") fail("no major releases yet: pnpm release minor|patch");
else fail("usage: pnpm release minor|patch, then pnpm release open");
