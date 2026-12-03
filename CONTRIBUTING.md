# Contributing

1. Set up from a fresh clone with [SETUP.md](SETUP.md).
2. Read [ARCH.md](ARCH.md) for how the server, viewer and clients connect.
3. Make the change on a branch. Keep it small: less code, plain code.
4. Run `pnpm check`. It lints, types and tests, and prints only failures. `pnpm fix` formats.
5. Open a pull request against `main`. Its title goes into the changelog, so write it for someone using case: what changed for them.

Merging to `main` doesn't release anything. Releases are their own pull request; see [docs/release.md](docs/release.md).

## Try it from a clone

```sh
pnpm install
pnpm binary --install      # once: puts casekit in ~/.local/bin, which must be on your PATH
cd examples/web
casekit open               # the viewer
casekit shot --all         # every variant as a PNG; run again and it's cached
casekit shot Button --watch   # edit src/Button.tsx and each save lands as a new shot
```

`casekit` is one file and needs no Bun or Node to run. After `pnpm binary --install` again, run `casekit stop` in projects whose server is up.

## Commands

```sh
pnpm check         # lint, types and tests; prints failures only
pnpm check --e2e   # the same, and fails if the browser isn't installed
pnpm fix           # format
pnpm test -u       # update goldens
pnpm bench         # timings; bench:native for React Native, iOS, Android
pnpm binary        # dist/casekit
pnpm pack:npm      # what npm gets, in dist/npm; then bun scripts/fresh.ts installs it in a new project
```

## Layout

| Path                   | What it is                                                                 |
| ---------------------- | -------------------------------------------------------------------------- |
| `packages/core`        | The doc API and the protocol, published as `@motus-kit/case`               |
| `packages/server`      | Finds docs, builds them, drives the browser, caches shots                  |
| `packages/cli`         | The `casekit` command and the agent skill                                  |
| `packages/gen`         | Writes the Swift and Kotlin RPC types from the protocol (`pnpm gen`)       |
| `clients/web`          | What renders a component, and the viewer                                   |
| `clients/react-native` | `CaseHost` and the Metro plugin for React Native                           |
| `clients/swift`        | The `CaseKit` Swift package and `CasePlugin` (`Package.swift` at the root) |
| `clients/kotlin`       | `case-android` and `case-ksp` for Compose                                  |
| `examples`             | Projects using case, all built and shot by the tests                       |
| `docs`                 | User guides, design notes, benchmarks and the release process              |
