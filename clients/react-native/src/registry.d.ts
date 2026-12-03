declare module "@motus-kit/case/registry" {
  export const url: string;
  export const docs: Record<string, () => { default: import("@motus-kit/case").Doc }>;
  /** What wraps every doc: `reactNative.provider` in case.config.tsx. */
  export const provider:
    | undefined
    | (() => import("react").ComponentType<{ children?: import("react").ReactNode }>);
}
