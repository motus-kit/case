# Examples

Small projects that use case the way any project would: their own package, their own config, docs beside the components. Tests build, type and shoot all of them, so a change that breaks one shows up in `pnpm check --e2e`.

| Folder  | What it covers                                                                                       |
| ------- | ---------------------------------------------------------------------------------------------------- |
| `app`   | A runnable app. Docs for its parts and for the whole page, CSS that follows the system, a slot       |
| `web`   | A component set. Provider, context, theme, variants, actions, a portal, a doc that throws on purpose |
| `plain` | No config at all                                                                                     |

```sh
cd examples/app
pnpm dev                     # the app itself
pnpm case ls                 # what can be shot
pnpm case shot TaskRow:due   # a PNG
pnpm case open               # the viewer
```

A new example is a new folder with a `package.json` like the others. Run `pnpm install` from the root; the tests pick it up.
