# Spike: can `Bun.spawn` open extra fds for `--remote-debugging-pipe`?

Bun 1.3.14, macOS arm64, system Chrome 158, 2026-11-29. Linux not tried.

**Yes.** `stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"]` gives numbers in `proc.stdio[3]` and `[4]`.

- Write with `Bun.file(fd3).writer()`. Read with `Bun.file(fd4).stream()`.
- `fs.createReadStream({ fd })` fails with EAGAIN (the fd is non-blocking).
- Messages are `\0`-terminated JSON. Launch to first reply took 421 ms with full Chrome and a new profile.
