// The root config. `casekit start` here shows every project below; each app's own config still works alone.
import { defineConfig } from "@motus-kit/case";

export default defineConfig({ web: { provider: "./case.provider.tsx" } });
