import { defineConfig } from "@motus-kit/case";

export default defineConfig({
  docs: "docs/**/*.md",
  overview: "rows",
  web: { css: "src/site.css" },
});
