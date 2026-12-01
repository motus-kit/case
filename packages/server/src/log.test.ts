import { expect, test } from "bun:test";
import { Log } from "./log";

test("the terminal skips the same verbs before and after it starts tailing", () => {
  const log = new Log();
  const seen: string[] = [];
  log.info("same", "web Button");
  log.info("shot", "web Card");
  log.tail((s) => seen.push(s.replace(/^\S+\s+/, "")), ["same"]);
  log.info("same", "web Field");
  log.info("reload", "viewer-1 rev 2");
  expect(seen).toEqual(["info   [shot]       web Card", "info   [reload]     viewer-1 rev 2"]);
});

test("our own capture pages log at debug; viewers and apps at info", () => {
  const log = new Log({ level: "debug" });
  log.client({ target: "web", role: "capture" }, "reload", "web-1");
  log.client({ target: "web", role: "viewer" }, "reload", "viewer-2");
  log.client({ target: "react-native", role: "capture" }, "reload", "rn-3");
  expect(log.lines.map((l) => l.level)).toEqual(["debug", "info", "info"]);
});
