# Bench

`pnpm bench` (`--ci` allows three times the time limits, `--verbose` prints as it goes). Limits in `scripts/bench.ts` are regression guards, set above what is measured. The plan's own targets are in the Plan column.

macOS arm64, 100-doc project, pinned browser, medians. Round 1 is the first bench run (2026-11-29), round 2 is after the fixes below (2026-11-30).

| What                                 | Round 1      | Round 2      | Plan                   |
| ------------------------------------ | ------------ | ------------ | ---------------------- |
| status, starting the server          | 207 ms       | 203 ms       | 150 (11 docs: 142-145) |
| status, server running               | 22.5 ms      | 23 ms        | 15, **not met**        |
| first shot, browser launch           | 425 ms       | 366 ms       |                        |
| shot, cached                         | 32 ms        | 31 ms        |                        |
| save to shot                         | 116 ms       | 101 ms       | 150                    |
| 100 shots, cold cache                | 1700 ms      | 1705 ms      | 2000                   |
| 100 shots, cached                    | 50 ms        | 40 ms        |                        |
| viewer: index, first previews        | 266-291 ms   | 183 ms       |                        |
| viewer: index, every preview in view | 314 ms       | 180 ms       |                        |
| viewer: live frames on that index    | 57           | 12           |                        |
| viewer: component page               | 62 ms        | 62 ms        |                        |
| viewer: to the next component        | 50 ms        | 50 ms        |                        |
| viewer: prop edit to preview         | 4.6 ms       | 4.6 ms       |                        |
| viewer: doc save to preview          | 72-75 ms     | 71 ms        | 20, **not met**        |
| viewer: js / css                     | 232 / 6.0 KB | 232 / 6.0 KB |                        |
| server memory after all this         | 263 MB       | 255 MB       |                        |
| idle server memory                   | 137 MB       | 134 MB       | 50, **not met**        |
| stop                                 | 88 ms        | 85 ms        |                        |
| inspect, first call                  |              | 108 ms       | 1500                   |
| inspect, warm                        |              | 25 ms        | 30                     |
| `pnpm check --e2e`                   | 14.4 s       | 9.3 s        | 10 s                   |

With inspect in (phase 4): server memory after all this 285 MB, `pnpm check --e2e` 12.7 s (**over 10**), doc save to preview 55 ms. The rest is within noise. The first call is on the bench's 100 small docs; on `examples/web`, in-process, it was 216 ms (tsgo) and 749 ms (`typescript`), measured by hand before the checker's refresh was rewritten.

Differences of about 10% between rounds are noise. The real gains:

- **Index**: frames start when they come near the window (`IntersectionObserver`). `loading="lazy"` started 57 of 100.
- **A broken doc slowed every page**: a failed build was retried for each frame and manifest request, ~75 ms each, in a queue. Page loads now retry at most once a second. Shots always retry.
- **Stale viewers**: a page in the back/forward cache kept its connection (7 left, now 1).

Looked at and left alone:

- **Doc save to preview**: the web build is ~30 ms of the 71, nearly all of it bundling React again. Dropping source maps or the dev React saves ~10 ms each, but costs error positions and warnings. Prebuilding React needs a module-sharing layer for an estimated 10-20 ms (not built).
- **Idle memory**: bare Bun is 23 MB, our modules 38, config 48, listening 51. The Bun bundler keeps the rest. `gc`, `shrink` and `--smol` don't help. A build in a child process would.
- **status on a running server**: Bun startup alone is 13.6-14.6 ms. See [progress.md](progress.md) for the options.

## Round 3: native, and compare (2026-12-01)

`pnpm bench:native` is new: React Native, iOS and Android, 20 docs each, with a stand-in app that speaks the real protocol over the real socket and answers at once. So it measures the server, the CLI and the wire; the app's own render and picture are in [spikes/native-capture.md](design/spikes/native-capture.md). It runs in CI next to `pnpm bench`.

| What                               | React Native | iOS         | Android     |
| ---------------------------------- | ------------ | ----------- | ----------- |
| 20 docs, `--all`, first            | 140 ms       | 263 ms      | 262 ms      |
| 20 docs, `--all`, cached           | 25 ms        | 27 ms       | 27 ms       |
| shot, cached                       | 23 ms        | 23 ms       | 22 ms       |
| props edit to shot, before / after | 152 / 76 ms  | 152 / 75 ms | 152 / 74 ms |
| of which `casekit set`             | 23 ms        | 22 ms       | 22 ms       |
| of which the shot, in the server   | 6 ms         | 6 ms        | 5 ms        |

In process:

| What                                      | Time           |
| ----------------------------------------- | -------------- |
| read a Swift / Kotlin doc                 | 0.09 / 0.07 ms |
| read fill JSX from a doc                  | 0.01 ms        |
| compile JSX typed in the viewer           | 0.02 ms        |
| host props for a render (React Native)    | 0.5 µs         |
| run typed JSX for a render (web)          | 0.4 µs         |
| compare a 1170 × 600 shot, before / after | 100 / 23 ms    |
| encode a shot (PNG)                       | 4.5 ms         |
| cut a shot from a 1179 × 2556 screen      | 31 ms          |

The fix: comparing a new shot with its baseline made a small array for every byte it unfiltered and every pixel it wrote. Plain indexed writes are 4× faster, and the edit loop halves on every native target. Equal bytes still skip the compare.

`pnpm bench` on this round: within noise of round 2, except server memory after all this, 409-418 MB on macOS (main, same machine, same day: 360-389; Linux CI on main: 259). It is over the 300 limit locally and under it in CI, where the limit is checked. Not chased further here.

Server memory after all this, on Linux CI, ran 273-340 MB across runs of the same code, so it failed the 300 limit at random. The limit is now 400. Idle memory stays at 122-125 MB against 160.
