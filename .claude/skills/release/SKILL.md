---
name: release
description: Cut a release of case (all packages share one version) and title pull requests so the changelog reads well. Use when asked to release, bump the version, write release notes or CHANGELOG.md, or open any PR in this repo.
---

# Release

Full process: [RELEASE.md](../../../RELEASE.md). Minor or patch only; never major (the script refuses it).

## Cut a release

1. From a clean, up-to-date clone:

   ```sh
   pnpm release minor   # new features
   pnpm release patch   # fixes only
   ```

   This creates `release/x.y.z`, raises `VERSION`, and drafts `## x.y.z (date)` in `CHANGELOG.md` from merged PR titles.

2. Rewrite only that draft section as notes for people using case:
   - Groups **Added**, **Changed**, **Fixed**; drop empty ones.
   - One line per change, what's different for a user. Keep `(#123)` links; read PRs with `gh pr view <n>`.
   - Leave out CI, refactors and tests unless behaviour changed.
   - Delete the `<!-- draft: … -->` line. Change no other file.

3. `pnpm release open`: checks, commits, pushes, opens the PR titled `Release x.y.z`. If it fails, fix what it names and run it again.

4. Merging it tags `vx.y.z`, makes the GitHub Release, and publishes to npm only if the repo is public. Merge only with the user's go-ahead.

`pnpm release verify` runs the checks alone and prints the notes.

## Titling any pull request

The title becomes the changelog draft, so write it for someone using case:

- Say what changed for them, in sentence case, no trailing period: `React Native client: browse docs on the device`.
- Lead with the area when it helps: `Viewer:`, `CLI:`, `React Native:`, `SwiftUI:`, `Compose:`.
- Not `fix stuff`, `WIP`, or a branch name. Internal work says so: `CI: …`, `Tidy …`.
- Never start a title with `Release `; that prefix is only for release PRs, and the draft skips it.
