import { createContext, type ReactNode, useContext } from "react";
import { colors, type Scheme } from "./tokens";

const Theme = createContext<(typeof colors)[Scheme] | null>(null);

export function ThemeProvider({ scheme, children }: { scheme: Scheme; children: ReactNode }) {
  return <Theme.Provider value={colors[scheme]}>{children}</Theme.Provider>;
}

/** The current colors. Throws outside a ThemeProvider, as real design systems do. */
export function useTheme() {
  const theme = useContext(Theme);
  if (!theme) throw new Error("useTheme needs a ThemeProvider around it");
  return theme;
}
