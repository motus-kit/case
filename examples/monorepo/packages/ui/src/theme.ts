import { createContext, use } from "react";

/** Each app picks its theme; the shared components read it. */
export type Theme = { accent: string; surface: string; ink: string; muted: string };

export const light: Theme = { accent: "#2b59c3", surface: "#ffffff", ink: "#16181d", muted: "#626875" };
export const ThemeContext = createContext<Theme>(light);
export const useTheme = (): Theme => use(ThemeContext);
