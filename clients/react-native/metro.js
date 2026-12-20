// Wraps an app's Metro config: where the docs are, and proof of which text of each file the app ran.
const { existsSync, mkdirSync, realpathSync, writeFileSync } = require("node:fs");
const { join, relative, resolve, sep } = require("node:path");

const REGISTRY = "@motus-kit/case/registry";
// One copy each, the app's, whoever imports them.
const SHARED = /^(react|react-native)(\/|$)/;
const PAGE = "/case.html";
/** Used when the app has it, and an empty module when not. */
const OPTIONAL = new Set(["react-native-view-shot", "expo-splash-screen"]);

/** The repo has the source; the published package only its build. */
const source = (name) =>
  [`src/${name}.tsx`, `src/${name}.ts`, `dist/${name}.js`].map((f) => join(__dirname, f)).find(existsSync);

/** The app's main module, as Metro names it. */
const main = (projectRoot) => {
  try {
    const { main = "index" } = require(join(projectRoot, "package.json"));
    const at = main.startsWith(".") ? resolve(projectRoot, main) : main;
    return realpathSync(require.resolve(at, { paths: [projectRoot] }));
  } catch {
    return undefined;
  }
};

/** `root` is the folder of case.config.tsx, when it isn't the app's. */
exports.withCase = (config, { root = "." } = {}) => {
  const { projectRoot, resolver = {}, transformer = {} } = config;
  const dir = join(resolve(projectRoot, root), ".case");
  const registry = join(dir, "registry.ts");
  mkdirSync(dir, { recursive: true });
  if (!existsSync(registry))
    writeFileSync(
      registry,
      'export const url = "";\nexport const docs = {};\nexport const provider = undefined;\n',
    );
  const wrapped = join(dir, "transformer.js");
  const upstream = transformer.babelTransformerPath;
  const from = JSON.stringify([
    require.resolve("./transformer"),
    upstream,
    resolve(dir, ".."),
    main(projectRoot),
    source("launch"),
  ]);
  writeFileSync(
    wrapped,
    `const [ours, theirs, root, entry, launch] = ${from};\nmodule.exports = require(ours)(require(theirs), root, entry, launch);\n`,
  );
  const app = join(projectRoot, "package.json");
  const resolveRequest = (context, name, platform) => {
    if (name === REGISTRY) return { type: "sourceFile", filePath: registry };
    const next = resolver.resolveRequest ?? context.resolveRequest;
    const shared = SHARED.test(name) && !context.originModulePath.includes("/node_modules/");
    const at = shared || OPTIONAL.has(name) ? { ...context, originModulePath: app } : context;
    if (!OPTIONAL.has(name)) return next(at, name, platform);
    try {
      return next(at, name, platform);
    } catch {
      return { type: "empty" };
    }
  };
  // The web page is CaseHost alone, served by the app's dev server, so a doc that can't run on web fails alone.
  const entry = join(dir, "web.js");
  writeFileSync(entry, `require(${JSON.stringify(source("web"))});\n`);
  const path = relative(config.server?.unstable_serverRoot ?? projectRoot, entry)
    .split(sep)
    .join("/");
  const src = `/${path.replace(/\.js$/, ".bundle")}?platform=web&dev=true&hot=false&lazy=true`;
  // Beside the viewer's case-host page, a page loads nothing and the host draws into it.
  const load = `const s=document.createElement("script");s.src=${JSON.stringify(src)};document.body.append(s)`;
  const script = `window.post=(m,o)=>parent.postMessage(m,o);const h=!new URLSearchParams(location.search).has("host")&&parent!==window&&parent["case-host"];if(!h){${load}}else(function w(){try{if(h.caseHost)return h.caseHost(window)}catch{}setTimeout(w,30)})()`;
  const page = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body,#root{height:100%;margin:0;overflow:hidden}#root{display:flex}</style><div id="root"></div><script>${script}</script>`;
  const enhance = config.server?.enhanceMiddleware;
  const enhanceMiddleware = (metro, server) => {
    const next = enhance ? enhance(metro, server) : metro;
    return (req, res, go) => {
      if (req.url?.split("?")[0] !== PAGE) return next(req, res, go);
      res.setHeader("content-type", "text/html");
      res.end(page);
    };
  };
  return {
    ...config,
    server: { ...config.server, enhanceMiddleware },
    watchFolders: [...(config.watchFolders ?? []), dir],
    resolver: { ...resolver, resolveRequest },
    transformer: { ...transformer, babelTransformerPath: wrapped },
  };
};
