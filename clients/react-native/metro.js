// Wraps an app's Metro config: where the docs are, and proof of which text of each file the app ran.
const { existsSync, mkdirSync, writeFileSync } = require("node:fs");
const { join, relative, resolve, sep } = require("node:path");

const REGISTRY = "@motus-kit/case/registry";
// One copy each, the app's, whoever imports them.
const SHARED = /^(react|react-native)(\/|$)/;
/** Where the app's dev server serves the page a React Native doc previews in, on web. */
const PAGE = "/case.html";
/** Used when the app has it, and an empty module when not. */
const OPTIONAL = new Set(["react-native-view-shot"]);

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
  const from = JSON.stringify([require.resolve("./transformer"), upstream, resolve(dir, "..")]);
  writeFileSync(
    wrapped,
    `const [ours, theirs, root] = ${from};\nmodule.exports = require(ours)(require(theirs), root);\n`,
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
  // The page on web: CaseHost alone, without the app's routes or root layout, so a doc whose imports
  // can't run on web fails alone. Served by the app's own dev server, so its hot reload works.
  const entry = join(dir, "web.js");
  writeFileSync(entry, `require(${JSON.stringify(join(__dirname, "src/web.tsx"))});\n`);
  const path = relative(config.server?.unstable_serverRoot ?? projectRoot, entry)
    .split(sep)
    .join("/");
  const src = `/${path.replace(/\.js$/, ".bundle")}?platform=web&dev=true&hot=false&lazy=true`;
  // Beside the viewer's host page (named case-host), a page loads nothing: the host draws into it.
  // Its messages go through post, so the viewer sees them come from this page, not the host.
  const load = `const s=document.createElement("script");s.src=${JSON.stringify(src)};document.body.append(s)`;
  const script = `window.post=(m,o)=>parent.postMessage(m,o);const h=!new URLSearchParams(location.search).has("host")&&parent!==window&&parent["case-host"];if(!h){${load}}else(function w(){try{if(h.caseHost)return h.caseHost(window)}catch{}setTimeout(w,30)})()`;
  const page = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body,#root{height:100%;margin:0}#root{display:flex}</style><div id="root"></div><script>${script}</script>`;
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
