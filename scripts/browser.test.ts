// A browser of our own, and what it leaves behind; skipped without the pinned browser.
import { test } from "bun:test";
import { closeSync, openSync } from "node:fs";
import { Browser } from "../packages/server/src/browser";
import { type Found, findBrowser } from "../packages/server/src/install";
import { project } from "./tmp";

test.skipIf(!findBrowser("pinned"))("a closed browser leaves other files open", async () => {
  // In a function, so the browser can be collected.
  const visit = async () => {
    const browser = new Browser(findBrowser("pinned") as Found, project());
    await browser.open("about:blank");
    await browser.close();
  };
  await visit();
  // These take the numbers its pipes had.
  const files = Array.from({ length: 8 }, () => openSync("/dev/null", "r"));
  for (let i = 0; i < 5; i++) {
    Bun.gc(true);
    await Bun.sleep(5);
  }
  for (const f of files) closeSync(f);
});
