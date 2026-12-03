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

   It checks the version is a minor or patch on the last tag, the notes exist and aren't a draft, and only `VERSION` and `CHANGELOG.md` changed. Then it commits, pushes and opens `Release x.y.z`.

4. Merge it. `.github/workflows/release.yml` runs the same checks (`pnpm release verify`), tags `vx.y.z`, and makes a GitHub Release from the notes. If the repo is public, it also builds, tests in a new project, and publishes to npm.

## Going public (once)

1. On npmjs.com, create the `motus-kit` organization.
2. Save an npm Automation token as a repo secret: `gh secret set NPM_TOKEN --repo motus-kit/case`.
3. Make the repo public: `gh repo edit motus-kit/case --visibility public --accept-visibility-change-consequences`.
4. `pnpm release minor` and follow the steps: the first version npm gets.

## When something fails

- Dry run of the npm build, no publish: `gh workflow run release.yml`. Add `-f publish=true` to publish the current `VERSION` by hand.
- A published version can't be published again: release a patch.
