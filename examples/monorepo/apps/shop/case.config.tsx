import { defineConfig } from "@motus-kit/case";
import type { ReactNode } from "react";
import { ThemeContext } from "../../packages/ui/src/theme";

const shop = { accent: "#b4380f", surface: "#fffaf5", ink: "#2a1a12", muted: "#7a6152" };

export default defineConfig({
  components: "src/**/*.doc.tsx",
  web: {
    provider: ({ children }: { children: ReactNode }) => <ThemeContext value={shop}>{children}</ThemeContext>,
  },
});
