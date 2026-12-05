import { defineConfig } from "@motus-kit/case";
import type { ReactNode } from "react";
import { ThemeContext } from "../../packages/ui/src/theme";

const night = { accent: "#7aa2ff", surface: "#1b1e26", ink: "#eef1f7", muted: "#98a0b3" };

export default defineConfig({
  components: "src/**/*.doc.tsx",
  web: {
    provider: ({ children }: { children: ReactNode }) => (
      <ThemeContext value={night}>
        <div style={{ background: "#11131a", padding: 16 }}>{children}</div>
      </ThemeContext>
    ),
  },
});
