import { defineConfig } from "@motus-kit/case";

export default defineConfig({
  docs: "docs/**/*.md",
  home: "Home",
  description:
    "case renders, screenshots and checks your UI components, for you and your coding agent. React, React Native, SwiftUI and Compose.",
  github: "https://github.com/motus-kit/case",
  web: { css: "src/site.css" },
});
