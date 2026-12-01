// What users write in *.doc.tsx and case.config.tsx.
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
type Slots<P> = { [K in keyof P]?: () => unknown };

export type DocSpec<P> = {
  /** What it is and when to use it. Unset, the component's own doc comment. */
  description?: string;
  props?: Partial<P>;
  variants?: Record<string, Partial<P>>;
  slots?: Slots<P>;
  canvas?: { width?: number };
  id?: string;
  platforms?: Platform[];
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
  docs?: { roots?: string[]; match?: RegExp; ignore?: string[] };
  out?: string;
  port?: number | "auto";
  /**
   * What wraps every web doc: theme, context, global styles. A component written right here, or the
   * path of a file whose default export is one. The server reads this file with packages and
   * styles stubbed, so keep top-level code in your own modules free of browser-only work.
   */
  web?: { provider?: string | ((props: { children: never }) => unknown) };
  idle?: { server?: string; browser?: string };
  pages?: number;
  browser?: string;
  prewarm?: boolean;
};

export const defineConfig = (config: UserConfig): UserConfig => config;
