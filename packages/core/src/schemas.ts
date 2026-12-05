// Schemas the contract uses, kept here so it stays one page.
import { t } from "./t";

const Provider = t.object({ file: t.string, read: t.string });
export const Config = t.object({
  root: t.string,
  path: t.opt(t.string),
  components: t.array(t.string),
  docs: t.array(t.string),
  ignore: t.array(t.string),
  out: t.string,
  port: t.json,
  providers: t.object({ web: t.opt(Provider), "react-native": t.opt(Provider) }),
  projects: t.opt(t.array(t.string)),
  idle: t.object({ server: t.string, browser: t.string }),
  browser: t.string,
});

/** A Markdown page from the `docs` globs, listed in the viewer by its folder. */
export const DocPage = t.object({
  /** From the root, and its address in the viewer. */
  path: t.string,
  title: t.string,
  /** "Guides", or "Guides/Setup" to nest. Unset, above every folder. */
  folder: t.opt(t.string),
  order: t.opt(t.number),
  body: t.string,
});
