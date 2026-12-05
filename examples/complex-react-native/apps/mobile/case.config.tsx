// The package entry, which also exports a SwiftUI control: on web, only docs that use that control fail.
import { ThemeProvider } from "@acme/ui";
import { defineConfig } from "@motus-kit/case";
import type { ReactNode } from "react";

export default defineConfig({
  components: ["src/**/*.doc.tsx", "../../packages/ui/src/**/*.doc.tsx"],
  reactNative: {
    provider: ({ children }: { children: ReactNode }) => (
      <ThemeProvider scheme="light">{children}</ThemeProvider>
    ),
  },
});
