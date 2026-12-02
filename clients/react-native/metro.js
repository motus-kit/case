// Wraps an app's Metro config: where the docs are, and proof of which text of each file the app ran.
const { existsSync, mkdirSync, writeFileSync } = require("node:fs");
const { join, resolve } = require("node:path");

const REGISTRY = "@motus-kit/case/registry";
// One copy each, the app's, whoever imports them.
const SHARED = /^(react|react-native)(\/|$)/;
/** Used when the app has it, and an empty module when not. */
const OPTIONAL = new Set(["react-native-view-shot"]);

/** `root` is the folder of case.config.tsx, when it isn't the app's. */
exports.withCase = (config, { root = "." } = {}) => {
  const { projectRoot, resolver = {}, transformer = {} } = config;
  const dir = join(resolve(projectRoot, root), ".case");
  const registry = join(dir, "registry.ts");
  mkdirSync(dir, { recursive: true });
  if (!existsSync(registry)) writeFileSync(registry, 'export const url = "";\nexport const docs = {};\n');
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
  return {
    ...config,
    watchFolders: [...(config.watchFolders ?? []), dir],
    resolver: { ...resolver, resolveRequest },
    transformer: { ...transformer, babelTransformerPath: wrapped },
  };
};
