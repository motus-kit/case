---
folder: Platforms
order: 1
---

# React

Renders in headless Chromium, which `casekit doctor --install` fetches once. Docs are `.doc.tsx` beside each component.

If components need a theme or context around them, give the config a provider. It wraps every doc:

```tsx
export default defineConfig({
  web: { provider: ({ children }) => <Theme>{children}</Theme> },
});
```

Import your global CSS in `case.config.tsx`, as this site does, and every preview and shot has it.
