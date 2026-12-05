// Each module says which text it was made from once it has run; see src/ran.ts.
const { createHash } = require("node:crypto");
const { readFileSync } = require("node:fs");
const { relative, resolve } = require("node:path");

const SOURCE = /\.[cm]?[jt]sx?$/;
// Metro's cache must not keep what an older copy of this file made.
const KEY = createHash("sha256").update(readFileSync(__filename)).digest("hex").slice(0, 12);

/**
 * On web, `export { a } from "./a"` loads ./a when `a` is first read, not when the re-exporting file loads.
 * Then a package entry that also exports something native-only (a SwiftUI view, say) still gives the rest:
 * only what uses the native-only export fails. Not enumerable, so Fast Refresh, which reads every export, skips them.
 */
const lazy = ({ template, types: t }) => ({
  visitor: {
    ExportNamedDeclaration(path, state) {
      const { node } = path;
      if (!node.source || node.exportKind === "type") return;
      const values = node.specifiers.filter((s) => s.exportKind !== "type");
      if (!values.every((s) => t.isExportSpecifier(s))) return;
      const name = (n) => (t.isIdentifier(n) ? n.name : n.value);
      const from = JSON.stringify(node.source.value);
      const esm = state.esm
        ? []
        : [template.statement.ast`Object.defineProperty(exports, "__esModule", { value: true });`];
      state.esm = true;
      path.replaceWithMultiple([
        ...esm,
        ...values.map((s) =>
          template.statement.ast(
            `Object.defineProperty(exports, ${JSON.stringify(name(s.exported))}, { get: () => require(${from})[${JSON.stringify(name(s.local))}] });`,
          ),
        ),
      ]);
    },
  },
});

/** `entry` is the app's main module; `launch` runs first there. */
module.exports = (theirs, root, entry, launch) => ({
  ...theirs,
  getCacheKey: (...args) => `case${KEY}${theirs.getCacheKey?.(...args) ?? ""}`,
  transform(props) {
    const { src, filename, options } = props;
    const file = resolve(options.projectRoot ?? root, filename);
    if (options.dev && launch && file === entry)
      return theirs.transform({ ...props, src: `import ${JSON.stringify(launch)};\n${src}` });
    const skip = !options.dev || !SOURCE.test(file) || /\/(node_modules|\.case)\//.test(file);
    if (skip) return theirs.transform(props);
    const sha = createHash("sha256").update(src).digest("hex").slice(0, 12);
    const ran = `\n;(globalThis.__case??={})[${JSON.stringify(relative(root, file))}]="${sha}";`;
    // Before Metro's own import/export plugin, which would otherwise take the re-exports first.
    const plugins = options.platform === "web" ? [lazy, ...(props.plugins ?? [])] : props.plugins;
    return theirs.transform({ ...props, src: src + ran, plugins });
  },
});
