import { expect, test } from "bun:test";
import { chmodSync } from "node:fs";
import { join } from "node:path";
import { project, put } from "../../../scripts/tmp";
import { loadConfig } from "./config";
import { watchFiles } from "./watch";

test("a metadata-only event is no change; an edit is", async () => {
  const root = project({ "Button.tsx": "a", "public/face.svg": "<svg/>" });
  await Bun.sleep(50);
  const seen: string[] = [];
  const stop = watchFiles(await loadConfig(root), (files) => seen.push(...files));
  // Spotlight and xattrs on macOS, chmod anywhere: the mtime stays put.
  chmodSync(join(root, "Button.tsx"), 0o600);
  chmodSync(join(root, "public"), 0o700);
  await Bun.sleep(300);
  expect(seen).toEqual([]);
  put(root, "Button.tsx", "b");
  for (let i = 0; i < 100 && !seen.length; i++) await Bun.sleep(20);
  stop();
  expect(seen).toEqual([join(root, "Button.tsx")]);
});
