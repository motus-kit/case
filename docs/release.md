# Release

How case goes public on GitHub and out to npm. The work is done by `.github/workflows/release.yml`, run by hand. It builds every platform's binary (`pnpm pack:npm --all`), installs the packages in a new project (`scripts/fresh.ts`), and publishes only when asked.

Packages, all under `@motus-kit`: `case` (the CLI and contract), `case-web`, `case-react-native`, and one binary per platform: `case-darwin-arm64`, `case-darwin-x64`, `case-linux-arm64`, `case-linux-x64`. They are built into `dist/npm/`, one folder each.

## Once

1. Make the repo public. Do this before the first publish: npm signs provenance only for a public repo.

   ```sh
   gh repo edit motus-kit/case --visibility public --accept-visibility-change-consequences
   ```

2. On npmjs.com, create the `motus-kit` organization.
3. Make an npm access token of type Automation, which 2FA doesn't block, and save it as the repo secret `NPM_TOKEN`:

   ```sh
   gh secret set NPM_TOKEN --repo motus-kit/case
   ```

## Each release

1. Raise `VERSION` in `packages/core/src/contract.ts`. Every package takes its version from there. Merge to `main`.
2. Dry run: build, check in a new project, and upload the `.tgz` files as the run's `npm` artifact. Nothing is published.

   ```sh
   gh workflow run release.yml --repo motus-kit/case
   gh run watch --repo motus-kit/case
   ```

3. Publish. The platform binaries go first, so an install made between two publishes doesn't miss one. Then `case`, `case-web` and `case-react-native`.

   ```sh
   gh workflow run release.yml --repo motus-kit/case -f publish=true
   gh run watch --repo motus-kit/case
   ```

4. Check:

   ```sh
   npm view @motus-kit/case version
   npx @motus-kit/case --help
   ```

## By hand

If the workflow can't run, the same steps can be run on a Mac. The macOS binaries are signed there.

```sh
pnpm install --frozen-lockfile
pnpm pack:npm --all
bun scripts/fresh.ts
npm login
cd dist/npm && for d in case-darwin-* case-linux-* case case-web case-react-native; do npm publish "./$d"; done
```

There is no provenance from a laptop. A version once published can't be published again: raise `VERSION` and redo.
