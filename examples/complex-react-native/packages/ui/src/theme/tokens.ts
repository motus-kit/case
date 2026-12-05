export type Scheme = "light" | "dark";

export const colors = {
  light: { accent: "#e4572e", text: "#14213d", muted: "#5c677d", surface: "#f3f1ec", background: "#ffffff" },
  dark: { accent: "#ff7b54", text: "#f3f1ec", muted: "#a3a9b8", surface: "#1f2433", background: "#11141c" },
} as const;
