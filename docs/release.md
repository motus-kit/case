# Release

Every package shares one version: `VERSION` in `packages/core/src/contract.ts`. Releases are minor or patch for now, never major. Merging to `main` releases nothing; a release is its own pull request, and it ships everything merged since the last one.

Packages, all under `@motus-kit`: `case` (the CLI and contract), `case-web`, `case-react-native`, and one binary per platform: `case-darwin-arm64`, `case-darwin-x64`, `case-linux-arm64`, `case-linux-x64`.

## Each release

1. On an up-to-date clone with no changes:

   ```sh
   pnpm release minor   # or patch
   ```

   This raises `VERSION`, adds the titles of the pull requests merged since the last tag to [CHANGELOG.md](../CHANGELOG.md), and opens a `Release x.y.z` pull request from `release/x.y.z`. Edit the changelog there if a title needs it.

2. Merge it. `.github/workflows/release.yml` runs because `CHANGELOG.md` changed:
   - it tags `vx.y.z` and makes a GitHub Release with that version's changelog section;
   - if the repo is public, it builds every platform's binary, installs the packages in a new project (`scripts/fresh.ts`), and publishes to npm, binaries first. A private repo stops after the tag.

3. Check:

   ```sh
   npm view @motus-kit/case version
   npx @motus-kit/case --help
   ```

A version already tagged is skipped, so merging other changes to `CHANGELOG.md` releases nothing twice.

## Going public

Do these once, then release a minor: it's the first one npm gets.

1. On npmjs.com, create the `motus-kit` organization.
2. Make an npm access token of type Automation, which 2FA doesn't block, and save it as the repo secret `NPM_TOKEN`:

   ```sh
   gh secret set NPM_TOKEN --repo motus-kit/case
   ```

3. Make the repo public. npm signs provenance only for a public repo.

   ```sh
   gh repo edit motus-kit/case --visibility public --accept-visibility-change-consequences
   ```

4. `pnpm release minor`, and merge it.

## Dry run

Build and check what npm would get, without publishing; the `.tgz` files are the run's `npm` artifact. `-f publish=true` publishes the current `VERSION` by hand.

```sh
gh workflow run release.yml --repo motus-kit/case
gh run watch --repo motus-kit/case
```

## By hand

If the workflow can't run, the same steps run on a Mac, where the macOS binaries are signed.

```sh
pnpm install --frozen-lockfile
pnpm pack:npm --all
bun scripts/fresh.ts
npm login
cd dist/npm && for d in case-darwin-* case-linux-* case case-web case-react-native; do npm publish "./$d"; done
```

There is no provenance from a laptop. A version once published can't be published again: release a patch.
