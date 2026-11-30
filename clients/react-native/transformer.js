// Each module says which text it was made from once it has run; see src/ran.ts.
const { createHash } = require("node:crypto");
const { relative, resolve } = require("node:path");

const SOURCE = /\.[cm]?[jt]sx?$/;

module.exports = (theirs, root) => ({
  ...theirs,
  getCacheKey: (...args) => `case1${theirs.getCacheKey?.(...args) ?? ""}`,
  transform(props) {
    const { src, filename, options } = props;
    const file = resolve(options.projectRoot ?? root, filename);
    const skip = !options.dev || !SOURCE.test(file) || /\/(node_modules|\.case)\//.test(file);
    if (skip) return theirs.transform(props);
    const sha = createHash("sha256").update(src).digest("hex").slice(0, 12);
    const ran = `\n;(globalThis.__case??={})[${JSON.stringify(relative(root, file))}]="${sha}";`;
    return theirs.transform({ ...props, src: src + ran });
  },
});
