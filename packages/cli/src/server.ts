import { spawn } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { VERSION } from "@motus-kit/case";
import { type Args, Usage } from "./args";
import { launch, readState, running, stop as stopServer } from "./client";
import { span } from "./format";
import type { Io } from "./main";

const url = (port: number) => `http://127.0.0.1:${port}`;
const PASS = ["port", "out", "pages", "idle-server", "idle-browser", "browser", "log-level", "config"];

export async function start(a: Args, io: Io): Promise<number> {
  const on = await running(io.client.root);
  if (on) {
    const up = span(Date.now() - on.started);
    if (!io.data(on, a)) io.out(`running ${url(on.port)} pid ${on.pid} up ${up}`);
    return 0;
  }
  if (a.detach) {
    const t = performance.now();
    const flags = PASS.filter((f) => a[f] !== undefined).map((f) => `--${f}=${a[f]}`);
    if (a.prewarm === false) flags.push("--no-prewarm");
    const s = await launch(io.client.root, flags);
    if (io.data(s, a)) return 0;
    const docs = await io.client.call("docs.list", {});
    io.out(`ready ${url(s.port)} docs ${docs.length} ${Math.round(performance.now() - t)}ms`);
    return 0;
  }
  const server = await import("@motus-kit/case-server");
  const port = a.port === undefined ? {} : { port: a.port === "auto" ? ("auto" as const) : Number(a.port) };
  const ran = await server.start({
    cwd: io.client.root,
    ...(a.config ? { config: String(a.config) } : {}),
    ...(a["log-level"] ? { level: a["log-level"] as "info" } : {}),
    ...(a.log === "json" ? { json: true } : {}),
    ...(a.quiet ? {} : { print: io.out }),
    ...(a.color === false ? {} : { color: true }),
    // Someone at a terminal wants to see it. The server other commands start (--quiet) doesn't.
    ...(a.quiet || a.open === false ? {} : { ready: (at: string) => browse(`${at}/`) }),
    flags: {
      ...port,
      ...(a.pages === undefined ? {} : { pages: Number(a.pages) }),
      ...(a.out ? { out: String(a.out) } : {}),
      ...(a.browser ? { browser: String(a.browser) } : {}),
      ...(a["idle-server"] ? { idleServer: String(a["idle-server"]) } : {}),
      ...(a["idle-browser"] ? { idleBrowser: String(a["idle-browser"]) } : {}),
      ...(a.prewarm === false ? { prewarm: false } : {}),
    },
  });
  const other = ran ? undefined : await readState(io.client.root);
  if (other) io.out(`running ${url(other.port)} pid ${other.pid}`);
  return 0;
}

export async function stop(a: Args, io: Io): Promise<number> {
  const s = await running(io.client.root);
  if (s) await stopServer(s);
  const up = s ? ` pid ${s.pid} up ${span(Date.now() - s.started)}` : "";
  if (!io.data({ stopped: Boolean(s) }, a)) io.out(`stopped${up}`);
  return 0;
}

export async function config(a: Args, io: Io): Promise<number> {
  const c = await io.client.call("config.get", {});
  if (io.data(c, a)) return 0;
  for (const [k, v] of Object.entries(c)) io.out(`${k} ${typeof v === "string" ? v : JSON.stringify(v)}`);
  return 0;
}

export async function logs(a: Args, io: Io): Promise<number> {
  const m = /^(\d+)(s|m|h)$/.exec(String(a.since ?? ""));
  if (a.since && !m) throw new Usage(`--since takes 30s, 5m or 1h, got "${a.since}"`);
  const unit = { s: 1000, m: 60_000, h: 3_600_000 }[(m?.[2] ?? "s") as "s" | "m" | "h"];
  let since = m ? Date.now() - Number(m[1]) * unit : undefined;
  const { formatLine } = await import("@motus-kit/case-server/log");
  for (let first = true; first || a.follow; first = false) {
    const lines = await io.client.call("logs.list", {
      limit: a.req ? 200 : Number(a.limit ?? 50),
      ...(since ? { since } : {}),
      ...(a.level ? { level: a.level as "info" } : {}),
      ...(a.grep ? { grep: String(a.grep) } : {}),
      ...(a.req ? { req: String(a.req) } : {}),
    });
    for (const l of lines) io.out(a.json ? JSON.stringify(l) : formatLine(l));
    const last = lines.at(-1);
    if (last) since = Date.parse(last.time) + 1;
    if (a.follow) await Bun.sleep(250);
  }
  return 0;
}

const CONFIG = `import { defineConfig } from "@motus-kit/case";

export default defineConfig({});
`;
const WITH_PROVIDER = `import { defineConfig } from "@motus-kit/case";
import type { ReactNode } from "react";
// import "./src/styles.css";

export default defineConfig({
  web: {
    /** Wraps every doc: theme, query client, global styles. */
    provider: ({ children }: { children: ReactNode }) => <>{children}</>,
  },
});
`;

export async function init(a: Args, io: Io): Promise<number> {
  const root = io.cwd;
  const made: string[] = [];
  const put = (name: string, text: string) => {
    if (existsSync(join(root, name))) return;
    if (!a["dry-run"]) writeFileSync(join(root, name), text);
    made.push(name);
  };
  put("case.config.tsx", a.provider ? WITH_PROVIDER : CONFIG);
  // .case/ keeps its own .gitignore, so baselines are committed. A whole-folder entry would hide them.
  const ignore = join(root, ".gitignore");
  const old = existsSync(ignore) ? readFileSync(ignore, "utf8") : "";
  if (/^\/?\.case\/?$/m.test(old)) {
    if (!a["dry-run"]) writeFileSync(ignore, old.replace(/^\/?\.case\/?$/m, ".case/*\n!.case/baseline/"));
    made.push(".gitignore");
  }
  if (!io.data({ made }, a))
    io.out(made.length ? `${a["dry-run"] ? "would " : ""}init ${made.join(" ")}` : "init nothing to do");
  return 0;
}

export async function open(a: Args, io: Io): Promise<number> {
  const s = await io.client.state();
  const [id, variant] = (a._[0] ?? "").split(":");
  const at = `${url(s.port)}/${id ? `#/c/${encodeURIComponent(id)}${variant ? `/${encodeURIComponent(variant)}` : ""}` : ""}`;
  if (a.launch !== false) browse(at);
  if (!io.data({ url: at }, a)) io.out(`open ${at}`);
  return 0;
}

function browse(at: string) {
  const cmd = process.platform === "darwin" ? "open" : "xdg-open";
  spawn(cmd, [at], { stdio: "ignore", detached: true })
    .on("error", () => {})
    .unref();
}

export async function build(a: Args, io: Io): Promise<number> {
  const { staticBuild } = await import("@motus-kit/case-server");
  const out = String(a.out ?? "dist");
  const r = await staticBuild(io.client.root, out);
  if (!io.data({ out, ...r }, a)) io.out(`build ${out} docs ${r.docs} files ${r.files}`);
  return 0;
}

export async function doctor(a: Args, io: Io): Promise<number> {
  const { findAdb, findBrowser, hasWeb, install, loadConfig } = await import("@motus-kit/case-server");
  const c = await loadConfig(io.client.root);
  let found = findBrowser(c.browser);
  if (!found && a.install && c.browser === "pinned") {
    io.err("downloading chrome-headless-shell");
    found = await install();
  }
  const web = await hasWeb(c);
  const react = ["react", "react-dom", "@motus-kit/case-web"].map((name) => {
    try {
      Bun.resolveSync(name === "@motus-kit/case-web" ? `${name}/frame` : name, c.root);
      return [name, true] as const;
    } catch {
      return [name, false] as const;
    }
  });
  const result = {
    version: VERSION,
    root: c.root,
    browser: found?.name ?? null,
    adb: findAdb() ?? null,
    ...Object.fromEntries(react),
  };
  if (io.data(result, a)) return found || !web ? 0 : 1;
  io.out(`case ${VERSION} root ${c.root} config ${c.path ?? "none"}`);
  if (found) io.out(`browser ${found.name} ${found.path}`);
  else if (web) io.out("error browser not installed\nhint: casekit doctor --install");
  io.out(`adb ${findAdb() ?? "not found, for Android only"}`);
  if (!web) return 0;
  for (const [name, ok] of react) io.out(ok ? `ok ${name}` : `error ${name} not found from ${c.root}`);
  return found && react.every(([, ok]) => ok) ? 0 : 1;
}
