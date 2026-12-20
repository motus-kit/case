// Schemas the contract uses, kept here so it stays one page.
import { t } from "./t";

export const Rect = t.object({ x: t.number, y: t.number, width: t.number, height: t.number });

/** A shot against its baseline. */
export const Diff = t.object({
  /** Share of pixels changed, and how many. */
  ratio: t.number,
  pixels: t.opt(t.int),
  /** The marks alone; was | now | marks; and that cut to the changed box with a margin. */
  path: t.opt(t.string),
  side: t.opt(t.string),
  crop: t.opt(t.string),
  /** One box round every change, and each region apart, biggest first. */
  box: t.opt(Rect),
  boxes: t.opt(t.array(Rect)),
  /** Picture sizes, when the baseline's isn't the shot's. */
  was: t.opt(t.array(t.int)),
  now: t.opt(t.array(t.int)),
  /** When the baseline was last written. */
  since: t.opt(t.string),
});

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

export const Timing = t.object({
  wait: t.int,
  render: t.int,
  settle: t.int,
  capture: t.int,
  encode: t.int,
});

export const Appearance = t.enum("light", "dark");

export const LogLevel = t.enum("error", "warn", "info", "debug");

export const LogLine = t.object({
  time: t.string,
  level: LogLevel,
  verb: t.string,
  text: t.string,
  req: t.opt(t.string),
  count: t.opt(t.int),
});
