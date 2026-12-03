# Performance

Medians on an M-series Mac, from `pnpm bench` (web) and `pnpm bench:native` (React Native, iOS, Android). Both run in CI with loose limits, so a slowdown fails the build. How these moved over time: [bench.md](bench.md).

The loop that matters is change a prop, see it.

| Change a prop, see it                   | Time   |
| --------------------------------------- | ------ |
| Web viewer, props panel to preview      | 4 ms   |
| Web viewer, doc saved to preview        | 100 ms |
| Web, doc saved to `casekit shot`        | 100 ms |
| React Native, `casekit set` then `shot` | 76 ms  |
| iOS, `casekit set` then `shot`          | 75 ms  |
| Android, `casekit set` then `shot`      | 74 ms  |

**Server and CLI**

| What                                        | Time           |
| ------------------------------------------- | -------------- |
| `casekit status`, starting the server       | 195 ms         |
| Any command on a running server             | 21-23 ms       |
| A shot already taken                        | 22-29 ms       |
| Type-check props, first call / warm         | 99 / 22 ms     |
| Read a Swift / Kotlin doc                   | 0.09 / 0.07 ms |
| Compile JSX typed in the viewer             | 0.02 ms        |
| Compare a 1170 × 600 shot with its baseline | 23 ms          |
| Cut a shot from a whole iPhone screen       | 31 ms          |
| Memory, idle / after 100 shots              | 141 / 410 MB   |

Most of a command's time is Bun starting the CLI (about 14 ms). Idle memory is mostly Bun's bundler. On Linux CI memory after the bench is 270-340 MB.

**Web**

| What                                   | Time          |
| -------------------------------------- | ------------- |
| First shot, browser launch             | 355 ms        |
| 100 shots, cold / cached               | 1.7 s / 48 ms |
| Viewer index of 100, every preview     | 190 ms        |
| Viewer component page / next component | 61 / 50 ms    |
| Viewer download, js / css              | 252 / 16 KB   |

**React Native, iOS, Android**

20 docs per platform, with a stand-in app on the real socket and protocol, so these are the server's and the wire's numbers.

| What                         | React Native | iOS    | Android |
| ---------------------------- | ------------ | ------ | ------- |
| `shot --all`, first          | 140 ms       | 263 ms | 262 ms  |
| `shot --all`, cached         | 25 ms        | 27 ms  | 27 ms   |
| `casekit set`                | 23 ms        | 22 ms  | 22 ms   |
| A new shot, in the server    | 6 ms         | 6 ms   | 5 ms    |
| Host work per render (props) | 0.5 µs       |        |         |

What the device adds, from a simulator and an emulator ([design/spikes/native-capture.md](design/spikes/native-capture.md), p50 / p90):

| Picture taken by             | iOS           | Android      |
| ---------------------------- | ------------- | ------------ |
| The app (`snapshot`)         | 67 / 109 ms   | 72 / 80 ms   |
| The device (`simctl`, `adb`) | 596 / 3957 ms | 565 / 750 ms |

On a device, add the app's ~70 ms to the edit loop above. `--capture device` is for what the app can't see, like a Compose `Dialog`.

```sh
pnpm bench             # web, server, CLI
pnpm bench:native      # React Native, iOS, Android, no device needed
```
