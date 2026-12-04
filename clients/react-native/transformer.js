// Each module says which text it was made from once it has run; see src/ran.ts.
const { createHash } = require("node:crypto");
const { relative, resolve } = require("node:path");

const SOURCE = /\.[cm]?[jt]sx?$/;

/** `entry` is the app's main module; `launch` runs first there. */
module.exports = (theirs, root, entry, launch) => ({
  ...theirs,
  getCacheKey: (...args) => `case2${theirs.getCacheKey?.(...args) ?? ""}`,
  transform(props) {
    const { src, filename, options } = props;
    const file = resolve(options.projectRoot ?? root, filename);
    if (options.dev && launch && file === entry)
      return theirs.transform({ ...props, src: `import ${JSON.stringify(launch)};\n${src}` });
    const skip = !options.dev || !SOURCE.test(file) || /\/(node_modules|\.case)\//.test(file);
    if (skip) return theirs.transform(props);
    const sha = createHash("sha256").update(src).digest("hex").slice(0, 12);
    const ran = `\n;(globalThis.__case??={})[${JSON.stringify(relative(root, file))}]="${sha}";`;
    return theirs.transform({ ...props, src: src + ran });
  },
});
