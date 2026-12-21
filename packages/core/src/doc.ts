// What users write in *.doc.tsx and case.config.tsx.
import type { Step } from "./steps";

export type Platform = "web" | "react-native";
export type Action = ((...args: unknown[]) => void) & { $action: string };

type PropsOf<C> = C extends (props: infer P, ...rest: never[]) => unknown
  ? P
  : C extends new (
        props: infer P,
        ...rest: never[]
      ) => unknown
    ? P
    : Record<string, unknown>;
/** Renders what goes in a node prop. */
export type Fill = () => unknown;
/** One fill, or several by name for the viewer to pick from; the first is used unless one is picked. */
type Slots<P> = { [K in keyof P]?: Fill | Record<string, Fill> };

/** Where a component stands. Any other word shows as it is. */
export type DocStatus = "stable" | "beta" | "experimental" | "deprecated" | (string & {});

export type DocSpec<P> = {
  /** What it is and when to use it, in Markdown. Unset, the component's own doc comment. */
  description?: string;
  status?: DocStatus;
  /** How it works with a screen reader, keyboard and larger text, in Markdown. */
  accessibility?: string;
  /** Labelled links, like Figma or an issue. A link to the doc's source on GitHub is added for you. */
  links?: Record<string, string>;
  /** Anything else to show by the name, like an owner or a version. */
  meta?: Record<string, string>;
  props?: Partial<P>;
  variants?: Record<string, Partial<P>>;
  slots?: Slots<P>;
  /**
   * `width` sets the component's width, as a page would. `height` sets its height in shots: a number,
   * `"screen"` for the device's (or browser's) height, or `"content"`, which starts there and grows until its
   * scroll view shows all it holds, so a screen is shot full length. `align` is where it sits in the viewer:
   * `"center"` (the default) or `"start"`, top left, for pages.
   */
  canvas?: { width?: number; height?: number | "screen" | "content"; align?: "center" | "start" };
  /** Done before each shot, after it renders: `[{ tap: "Open" }, { wait: 500 }]`, or a list per variant name (`default` when none). See Step. */
  steps?: Step[] | Record<string, Step[]>;
  id?: string;
  platforms?: Platform[];
  /** Where it is listed in the viewer: "Forms", or "Forms/Inputs" to nest. Unset, under Components. */
  folder?: string;
};
export type Doc<P = Record<string, unknown>> = DocSpec<P> & { component: unknown };

export function doc<C>(component: C, spec: DocSpec<PropsOf<C>> = {}): Doc<PropsOf<C>> {
  return { ...spec, component };
}

/** A callback prop. Clients report the call; the server logs it. */
export function action(name: string): Action {
  const f = (...args: unknown[]) => action.report(name, args);
  return Object.assign(f, { $action: name });
}
action.report = (_name: string, _args: unknown[]): void => {};

export type UserConfig = {
  /** Component docs, as globs from this config's folder: "src/**\/*.doc.tsx", "../../packages/ui/**\/*.doc.tsx". Default: every .doc.tsx, .doc.swift and .doc.kt below it. */
  components?: string | string[];
  /** Markdown pages for the viewer, as globs: "**\/*.md" or "docs/**\/*.md". Default: none. Front matter sets `title`, `folder` and `order`. */
  docs?: string | string[];
  /** Folder names never searched. .gitignore is honoured too. */
  ignore?: string[];
  out?: string;
  /** How Components lays out its tiles: "grid" packs them, each as wide as its component; "rows" puts one a row, as wide as the page. Default: "grid". */
  tiles?: "grid" | "rows";
  /** The page the site opens on: a Markdown page from `docs` ("docs/intro.md") or a component doc's name ("Home"). Default: Components. */
  home?: string;
  /** What the site is, in a sentence: its page's meta description, for search engines and link previews. */
  description?: string;
  /** The project's GitHub page: the header links to it. Default: no link. */
  github?: string;
  /** Wraps every web doc: a component here, or a file whose default export is one. Read with packages stubbed. */
  web?: {
    provider?: string | ((props: { children: never }) => unknown);
    /** Stylesheets every web doc loads, as paths from this folder: "src/site.css". */
    css?: string | string[];
  };
  /** Wraps every React Native doc, on the device and in the viewer. Loaded by the app's Metro. */
  reactNative?: { provider?: string | ((props: { children: never }) => unknown) };
};

export const defineConfig = (config: UserConfig): UserConfig => config;

/** A slot's fills by name. One bare fill is named "default". */
export function fillsOf(slot: unknown): Record<string, Fill> {
  if (typeof slot === "function") return { default: slot as Fill };
  return slot && typeof slot === "object" ? (slot as Record<string, Fill>) : {};
}

/** What each slot shows before anything is picked: its first fill. */
export function slotProps(slots: unknown): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries((slots ?? {}) as Record<string, unknown>).map(([k, s]) => [
      k,
      Object.values(fillsOf(s))[0]?.(),
    ]),
  );
}

/** Runs JSX the server compiled (`$js`, calling `h` and `F`) with the names a doc imports. */
export type Run = (js: string) => unknown;

/** An override as the component gets it: `$action`, `$slot` fill, or `$jsx` when `run` is given. */
export function revive(v: unknown, slot?: unknown, run?: Run): unknown {
  if (!v || typeof v !== "object" || Array.isArray(v)) return v;
  const o = v as Record<string, unknown>;
  if (typeof o.$action === "string") return action(o.$action);
  if (typeof o.$slot === "string") return fillsOf(slot)[o.$slot]?.();
  if (typeof o.$js === "string") {
    if (!run) throw new Error("JSX typed in the viewer renders on web only; pick one of the doc's fills");
    return run(o.$js);
  }
  return v;
}
