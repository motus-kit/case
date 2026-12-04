# Release

All packages share one version: `VERSION` in `packages/core/src/contract.ts`. Releases are **minor** or **patch**; there is no major yet, and the script refuses one. Merging to `main` releases nothing. A release is its own pull request and ships everything merged since the last tag.

## Steps

1. From a clean, up-to-date clone:

   ```sh
   pnpm release minor   # or: pnpm release patch
   ```

   This branches `release/x.y.z` from `main`, raises `VERSION`, and drafts `## x.y.z (date)` in [CHANGELOG.md](CHANGELOG.md): the titles of the pull requests merged since the last tag, under a `<!-- draft: … -->` line.

2. Write the notes. This is the only step that isn't scripted, and the only one to give an agent. Edit just that section of `CHANGELOG.md`:
   - Group as **Added**, **Changed**, **Fixed**; leave out empty groups.
   - One line per change, for someone using case: what they can now do, or what's different. Keep the `(#123)` links.
   - Drop internal changes (CI, refactors, tests) unless they change behaviour.
   - Delete the `<!-- draft: … -->` line.

   Prompt for an agent: _"Rewrite the draft section of CHANGELOG.md as release notes following RELEASE.md step 2. Read the PRs with `gh pr view <n>`. Change nothing else."_

3. Open the pull request:

   ```sh
   pnpm release open
   ```

   It checks the version is a minor or patch on the last tag, the notes exist and aren't a draft, and only `VERSION` and `CHANGELOG.md` changed. It also runs the example gate (below). Then it commits, pushes and opens `Release x.y.z`.

4. Merge it. `.github/workflows/release.yml` runs the same checks (`pnpm release verify`), tags `vx.y.z`, and makes a GitHub Release from the notes. If the repo is public, it also builds, tests in a new project, and publishes to npm.

## The example gate

The web examples (`app`, `web`, `react-router`, `monorepo`, `plain`) are the release baseline. Every variant in them must shoot without error, have a committed baseline, and match it. On a Mac, where the baselines were taken, pixels and trees must match exactly. On Linux (CI), fonts differ, so the trees must have the same roles and text. A release is good to go when `pnpm test examples` passes on a Mac and the release PR's `check` is green.

A change that is meant to change how an example looks: shoot it and accept it in that example, then commit the baseline.

```sh
cd examples/web
casekit shot --all
casekit accept Button   # or Accept in the viewer
```

The native examples (`expo`, `swiftui`, `compose`) need a simulator or emulator; CI only reads their docs. Shoot them by hand before a release that touches their client.

## When something fails

- Dry run of the npm build, no publish: `gh workflow run release.yml`. Add `-f publish=true` to publish the current `VERSION` by hand.
- A published version can't be published again: release a patch.
