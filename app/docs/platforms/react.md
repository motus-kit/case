---
folder: Platforms
order: 1
---

# React

> All of this is in the [case skill](#/d/docs/guides/agents.md) too. `npx casekit skill` teaches it to your coding agent.

Renders in headless Chromium, which `casekit doctor --install` fetches once. Docs are `.doc.tsx` beside each component.

If components need a theme or context around them, give the config a provider. It wraps every doc:

```tsx
export default defineConfig({
  web: { provider: ({ children }) => <Theme>{children}</Theme> },
});
```

Global stylesheets go in `web.css`, as this site's do. Every preview and shot loads them:

```tsx
export default defineConfig({
  web: { css: ["src/global.css"] },
});
```
