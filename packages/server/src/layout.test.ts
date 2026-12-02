import { expect, test } from "bun:test";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { project, put } from "../../../scripts/tmp";
import { tidy } from "./layout";

const OLD = [
  "compare/A/web/default.png",
  "browser-profile/x",
  "server.json",
  "server 2.json",
  "server.log.1",
];

test("tidy: a README, and what an older case left cleared", () => {
  const root = project({});
  for (const f of [...OLD, "baseline/A/web/default.png", "cache/shots.json"]) put(root, `.case/${f}`, "x");
  tidy(root);
  expect(readdirSync(join(root, ".case")).sort()).toEqual(["README.md", "baseline", "cache"]);
});

test("tidy: an older server still running keeps its files", () => {
  const root = project({});
  put(root, ".case/server.lock", String(process.pid));
  put(root, ".case/compare/A/web/default.png", "x");
  tidy(root);
  expect(existsSync(join(root, ".case/compare/A/web/default.png"))).toBe(true);
});
