// The two type checkers behind one shape: tsgo's async API, and `typescript` where that is missing.
// Only runs in the schema worker. Neither is a dependency of case; they come from the project.
import { readFileSync } from "node:fs";
import { dirname } from "node:path";

/** An AST node, read by shape: the two compilers number their kinds differently. */
export type Node = Record<string, unknown> & { pos: number; end: number };
export type Sym = { name: string; flags: number };
type Maybe<T> = T | undefined | Promise<T | undefined>;

/** One file's project, at one moment. Types are opaque. */
export type Checker = {
  source(file: string): Maybe<Node & { text: string }>;
  files(): Promise<readonly string[]> | readonly string[];
  symbolAt(n: Node): Maybe<Sym>;
  aliased(s: Sym): Maybe<Sym>;
  /** Its declaration, and the file that is in. */
  declaration(s: Sym): Maybe<{ node: Node; file: string; text: string }>;
  typeAt(n: Node): Maybe<unknown>;
  typeOf(s: Sym): Maybe<unknown>;
  /** The first parameter of a function type, or of a class's constructor. */
  props(t: unknown): Maybe<unknown>;
  properties(t: unknown): Maybe<readonly Sym[]>;
  callable(t: unknown): boolean | Promise<boolean>;
  parts(t: unknown): Maybe<readonly unknown[]>;
  text(t: unknown): string | Promise<string>;
  comment(s: Sym): string | Promise<string>;
  tags(s: Sym): Maybe<readonly { name: string; text: string }[]>;
};
export type Compiler = {
  /** Read the disk again, for these docs. */
  refresh(files: string[]): unknown;
  open(file: string): Promise<Checker>;
  close(): unknown;
};

const ALIAS = 2097152;
const NO_TRUNCATION = 1;
export const SPECS = ["@typescript/native-preview/unstable/async", "typescript/unstable/async", "typescript"];

export async function load(root: string, specs = SPECS): Promise<Compiler> {
  for (const spec of specs) {
    for (const from of [root, import.meta.dir]) {
      try {
        const mod = await import(Bun.resolveSync(spec, from));
        const lib = mod.API || mod.createProgram ? mod : mod.default;
        if (lib.API) return tsgo(lib.API, root);
        if (lib.createProgram) return tsc(lib);
      } catch {
        // Not installed there, or one this platform has no binary for.
      }
    }
  }
  throw new Error("no type checker; add @typescript/native-preview or typescript to the project");
}

// biome-ignore lint/suspicious/noExplicitAny: an optional peer, with no types to import.
type Any = any;

function tsgo(API: Any, root: string): Compiler {
  const api = new API({ cwd: root });
  let snap: Any;
  let opened: string[] = [];
  const projects = new Set<string>();
  return {
    close: () => api.close(),
    async refresh(files) {
      // An open file, and what it imports, is never read from disk again. So only a config's project stays open.
      if (opened.length) await api.updateSnapshot({ closeFiles: opened });
      opened = files;
      snap = await api.updateSnapshot({ openFiles: files, fileChanges: { invalidateAll: true } });
      const found: string[] = [];
      for (const f of files) {
        const config = (await snap.getDefaultProjectForFile(f))?.configFileName;
        if (config?.endsWith(".json") && !projects.has(config)) found.push(config);
      }
      for (const f of found) projects.add(f);
      if (found.length) snap = await api.updateSnapshot({ openProjects: [...new Set(found)] });
    },
    async open(file) {
      const project = await snap.getDefaultProjectForFile(file);
      if (!project) throw new Error(`no TypeScript project for ${file}`);
      const { checker: c, program } = project;
      const signature = async (t: unknown) =>
        (await c.getSignaturesOfType(t, 0))[0] ?? (await c.getSignaturesOfType(t, 1))[0];
      return {
        source: (f) => program.getSourceFile(f),
        files: () => program.getSourceFileNames(),
        symbolAt: (n) => c.getSymbolAtLocation(n),
        aliased: (s) => (s.flags & ALIAS ? c.getAliasedSymbol(s) : s),
        async declaration(s) {
          const d = (s as Any).valueDeclaration ?? (s as Any).declarations[0];
          const node = await d?.resolve(project);
          const sf = node?.getSourceFile();
          return sf && { node, file: sf.fileName, text: sf.text };
        },
        typeAt: (n) => c.getTypeAtLocation(n),
        typeOf: (s) => c.getTypeOfSymbol(s),
        async props(t) {
          const sig = await signature(t);
          return sig?.parameters.length ? c.getParameterType(sig, 0) : undefined;
        },
        properties: (t) => c.getPropertiesOfType(t),
        callable: async (t) => (await c.getSignaturesOfType(t, 0)).length > 0,
        parts: (t) => ((t as Any).isUnionType() ? (t as Any).getTypes() : undefined),
        text: (t) => c.typeToString(t, undefined, NO_TRUNCATION),
        comment: (s) => (s as Any).getDocumentationComment(c),
        tags: (s) => (s as Any).getJsDocTags(c),
      };
    },
  };
}

function tsc(ts: Any): Compiler {
  const kept = new Map<string, { text: string; sf: Any }>();
  const plain = (d: Any) => ts.displayPartsToString(d ?? []) as string;
  let old: Any;
  const open = async (file: string): Promise<Checker> => {
    const config = ts.findConfigFile(dirname(file), ts.sys.fileExists);
    const json = config ? ts.readConfigFile(config, ts.sys.readFile).config : {};
    const base = { jsx: 4, strict: true, skipLibCheck: true, moduleResolution: 100, module: 99, target: 99 };
    // Only this doc and what it imports: the whole project would be slow here.
    const parsed = ts.parseJsonConfigFileContent(
      { ...json, files: [file], include: [] },
      ts.sys,
      config ? dirname(config) : dirname(file),
    );
    const options = config ? parsed.options : base;
    const host = ts.createCompilerHost(options);
    host.getSourceFile = (f: string, how: unknown) => {
      let text: string;
      try {
        text = readFileSync(f, "utf8");
      } catch {
        return undefined;
      }
      const last = kept.get(f);
      if (last?.text === text) return last.sf;
      const sf = ts.createSourceFile(f, text, how, true);
      kept.set(f, { text, sf });
      return sf;
    };
    const program = ts.createProgram([file], options, host, old);
    old = program;
    const c = program.getTypeChecker();
    return {
      source: (f) => program.getSourceFile(f),
      files: () => program.getSourceFiles().map((s: Any) => s.fileName),
      symbolAt: (n) => c.getSymbolAtLocation(n),
      aliased: (s) => (s.flags & ALIAS ? c.getAliasedSymbol(s) : s),
      declaration(s) {
        const node = (s as Any).valueDeclaration ?? (s as Any).declarations?.[0];
        const sf = node?.getSourceFile();
        return sf && { node, file: sf.fileName, text: sf.text };
      },
      typeAt: (n) => c.getTypeAtLocation(n),
      typeOf: (s) => c.getTypeOfSymbol(s),
      props(t) {
        const sig = c.getSignaturesOfType(t, 0)[0] ?? c.getSignaturesOfType(t, 1)[0];
        const [p] = sig?.parameters ?? [];
        return p && c.getTypeOfSymbol(p);
      },
      properties: (t) => c.getPropertiesOfType(t),
      callable: (t) => c.getSignaturesOfType(t, 0).length > 0,
      parts: (t) => ((t as Any).isUnion() ? (t as Any).types : undefined),
      text: (t) => c.typeToString(t, undefined, NO_TRUNCATION),
      comment: (s) => plain((s as Any).getDocumentationComment(c)),
      tags: (s) => (s as Any).getJsDocTags().map((x: Any) => ({ name: x.name, text: plain(x.text) })),
    };
  };
  return { refresh: () => {}, open, close: () => {} };
}
