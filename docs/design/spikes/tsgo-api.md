# Spike: does the tsgo API resolve a component's props?

`@typescript/native-preview` 7.0.0-dev.20260707.2, Bun 1.3.14, 2026-11-29.

**Yes, with `/unstable/async`.** The sync API throws under Bun (`stdout._handle.fd`), but works in Node.

- Path: `getExportsOfModule` → `getTypeOfSymbol` → `getSignaturesOfType(_, 0)` → `getParameterType(sig, 0)` → `getPropertiesOfType`. `symbol.flags & 16777216` is optional. `typeToString` expands unions.
- Open project 44 ms, one component 7 ms (tiny project).
- **Unverified:** JSDoc text and tags came back empty in the probe. Phase 4 must check, or read them from the declaration's source text.
