import { defineConfig } from "@motus-kit/case";
import type { ReactNode } from "react";
import { Theme } from "./src/theme";
import "./src/app.css";

export default defineConfig({
  docs: "docs/**/*.md",
  web: {
    provider: ({ children }: { children: ReactNode }) => (
      <Theme.Provider value="light">{children}</Theme.Provider>
    ),
  },
});
