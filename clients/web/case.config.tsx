// The viewer's own parts, shot by case: `pnpm exec casekit shot --all` here. Not on the site.
import { defineConfig } from "@motus-kit/case";

export default defineConfig({
  components: "case/*.doc.tsx",
  web: { css: ["src/viewer/viewer.css", "src/viewer/controls.css"] },
});
