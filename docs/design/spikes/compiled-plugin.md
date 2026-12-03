# Spike: does a compiled binary load user `.tsx` with `Bun.plugin`?

Bun 1.3.14, macOS arm64, 2026-11-29. Linux not tried.

**No.** A runtime `Bun.plugin` never sees bare specifiers: `react/jsx-dev-runtime` fails to resolve before `onResolve` runs, both with `bun run` and compiled. A re-`import()` also leaks modules.

**Fallback (chosen):** `Bun.build({ format: "cjs", plugins: [stub] })` in memory, then evaluate the output with `new Function`.

- Works the same under `bun run` and in a `--compile` binary run from `/`.
- Stubs are CJS modules holding a Proxy, so any named, default or namespace import works.
- JSX compiles to classic calls on a no-op factory, so React isn't needed.
- First build 15 ms, then 0.6 to 1.2 ms per doc. RSS 48 MB in the spike (includes the bundler).
- No module registry entry per eval, so nothing leaks. The worker stays only for the timeout.
- `new Worker("./x.ts")` with the worker as a second `--compile` entry point starts in the binary. A `new URL(..., import.meta.url)` path does not.
- `Bun.build` with `splitting` also runs in the binary, which the web bundle needs.
