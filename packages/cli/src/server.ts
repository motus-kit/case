import { spawn } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Code, RpcError, VERSION } from "@motus-kit/case";
import { type Args, Usage } from "./args";
import { launch, readState, running, stop as stopServer } from "./client";
import { ref } from "./docs";
import { span } from "./format";
import type { Io } from "./main";

const url = (port: number) => `http://127.0.0.1:${port}`;
const PASS = ["port", "out", "idle-server", "idle-browser", "browser", "log-level", "config", "platform"];

export async function start(a: Args, io: Io): Promise<number> {
  const on = await running(io.client.root);
  if (on) {
    const up = span(Date.now() - on.started);
    if (a.platform && a.platform !== "web")
      await io.client.call("app.launch", { platform: String(a.platform) });
    const app = a.platform && a.platform !== "web" ? `; launched ${a.platform}` : "";
    if (!io.data(on, a)) io.out(`running ${url(on.port)} pid ${on.pid} up ${up}${app}`);
    return 0;
  }
  const given = PASS.filter((f) => a[f] !== undefined);
  if (a.detach) {
    const t = performance.now();
    const s = await launch(
      io.client.root,
      given.map((f) => `--${f}=${a[f]}`),
    );
    if (io.data(s, a)) return 0;
    const docs = await io.client.call("docs.list", {});
    io.out(`ready ${url(s.port)} docs ${docs.length} ${Math.round(performance.now() - t)}ms`);
    return 0;
  }
  const server = await import("@motus-kit/case-server");
  const ran = await server.start({
    cwd: io.client.root,
    ...(a.config ? { config: String(a.config) } : {}),
    ...(a.platform ? { platform: String(a.platform) } : {}),
    ...(a["log-level"] ? { level: a["log-level"] as "info" } : {}),
    ...(a.log === "json" ? { json: true } : {}),
    ...(a.quiet ? {} : { print: io.out }),
    ...(a.color === false ? {} : { color: true }),
    ...(a.quiet || a.open === false ? {} : { ready: (at: string) => browse(`${at}/`) }),
    flags: Object.fromEntries(given.filter((f) => f !== "platform").map((f) => [f, String(a[f])])),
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

async function ago(s: string) {
  const { duration } = await import("@motus-kit/case-server/config");
  try {
    return duration(s);
  } catch (e) {
    throw new Usage(`--since: ${(e as Error).message}`);
  }
}

export async function logs(a: Args, io: Io): Promise<number> {
  const { formatLine } = await import("@motus-kit/case-server/log");
  let since = a.since ? Date.now() - (await ago(String(a.since))) : undefined;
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
  const shown =
    id && a.launch !== false
      ? await io.client.call("docs.show", { ref: ref(a._[0]) }).then(
          () => true,
          (e) => (e instanceof RpcError && e.code === Code.noClient ? false : Promise.reject(e)),
        )
      : false;
  if (!shown && a.launch !== false) browse(at);
  if (!io.data({ url: at, shown }, a)) io.out(`${shown ? "show" : "open"} ${at}`);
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
