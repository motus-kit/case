import { defineConfig } from "@motus-kit/case";
import type { ReactNode } from "react";
import "./src/site.css";

export default defineConfig({
  docs: "docs/**/*.md",
  // The frame loads this file, and so site.css, only through a provider.
  web: { provider: ({ children }: { children: ReactNode }) => children },
});
