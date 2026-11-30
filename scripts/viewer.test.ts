// The viewer in the pinned browser: page outlines against goldens, editing, modes, and layout at two widths.
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { symlinkSync } from "node:fs";
import { join } from "node:path";
import { Browser } from "../packages/server/src/browser";
import { loadConfig } from "../packages/server/src/config";
import { findBrowser } from "../packages/server/src/install";
import { Log } from "../packages/server/src/log";
import { type Running, serve } from "../packages/server/src/server";
import { expectGolden } from "./golden";
import { project } from "./tmp";

setDefaultTimeout(60_000);

const files = {
  "case.config.tsx": "export default { prewarm: false, pages: 1 };",
  "Button.tsx": `export const Button = (p: { title: string; count?: number; off?: boolean; onPress?: () => void }) =>
    <button disabled={p.off} onClick={() => p.onPress?.()}>{p.title} {p.count}</button>;`,
  "Button.doc.tsx": `import { action, doc } from "@motus-kit/case"; import { Button } from "./Button";
    export default doc(Button, { props: { title: "Save", count: 1, off: false, onPress: action("onPress") },
      variants: { off: { off: true }, long: { title: "x".repeat(400) } } });`,
  "Throws.doc.tsx": `import { doc } from "@motus-kit/case";
    function Throws(): null { throw new Error("no luck"); }
    export default doc(Throws, {});`,
  "Bad.doc.tsx": "const = ;",
};

// What a person sees, one line per element that says something, without layout wrappers.
const OUTLINE = `(() => {
  const lines = [];
  const walk = (e, deep) => {
    if (/^(SCRIPT|STYLE)$/.test(e.tagName) || !e.getClientRects().length) return;
    const own = [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.data.trim()).filter(Boolean).join(" ");
    let text = own;
    if (e.tagName === "IFRAME") text = "[" + e.title + "] " + e.contentDocument.body.innerText.slice(0, 40).trim();
    if (e.tagName === "INPUT") text = e.type + " " + (e.type === "checkbox" ? e.checked : JSON.stringify(e.value));
    if (e.tagName === "OPTION") text = "";
    if (e.tagName === "PRE" && own) text = own.split("\\n")[0].replace(/\\S*\\/(?=\\w+\\.doc)/, "");
    if (e.tagName === "CODE") {
      lines.push("  ".repeat(deep) + "code " + e.innerText.replaceAll("\\n", " "));
      return;
    }
    const says = text || /^(SECTION|ARTICLE|NAV)$/.test(e.tagName);
    if (says) lines.push("  ".repeat(deep) + e.tagName.toLowerCase() + (text ? " " + text : ""));
    for (const c of e.children) walk(c, says ? deep + 1 : deep);
  };
  walk(document.body, 0);
  return lines.join("\\n") + "\\n";
})()`;

describe.skipIf(!findBrowser("pinned"))("viewer", () => {
  let run: Running;
  let browser: Browser;
  let session = "";

  const evaluate = async (expression: string): Promise<unknown> => {
    const r = await browser.send("Runtime.evaluate", { expression, returnByValue: true }, session);
    if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails));
    return (r.result as { value?: unknown }).value;
  };
  const until = async (what: string) => {
    const end = Date.now() + 10_000;
    while (!(await evaluate(`!!(${what})`))) {
      if (Date.now() > end) throw new Error(`never: ${what}\n${await evaluate("document.body.innerText")}`);
      await Bun.sleep(10);
    }
  };
  const SETTLED = `!document.querySelector("[data-wait]") && document.querySelector("main > *") &&
    !/Connecting/.test(document.body.innerText)`;
  const go = async (hash: string, width = 1280) => {
    // Tall, so every preview is in view and loads.
    await browser.viewport(session, width, 3000);
    // From another page, so no state is left from the test before.
    await evaluate(`location.hash = "#/shots"`);
    await until(`/Screenshots|Shoot/.test(document.querySelector("main").innerText)`);
    await evaluate(`location.hash = ${JSON.stringify(hash)}`);
    await Bun.sleep(50);
    await until(SETTLED);
  };
  const fill = async (label: string, text: string) => {
    await evaluate(
      `(() => { const e = document.querySelector('[aria-label="${label}"]'); e.focus(); e.select(); })()`,
    );
    await browser.send("Input.insertText", { text }, session);
  };
  const click = (name: string) =>
    evaluate(`[...document.querySelectorAll("button")].find((b) => b.innerText === "${name}").click()`);
  const FRAME = `document.querySelector("iframe").contentDocument`;

  beforeAll(async () => {
    const root = project(files);
    symlinkSync(join(import.meta.dir, "../examples/web/node_modules"), join(root, "node_modules"));
    run = await serve(await loadConfig(root), new Log());
    await run.app.start();
    const found = findBrowser("pinned");
    if (!found) throw new Error("no browser");
    browser = new Browser(found, join(root, "profile"));
    ({ session } = await browser.open(run.app.url));
    await until(SETTLED);
  });
  afterAll(async () => {
    await browser?.close();
    await run?.stop();
  });

  for (const [name, hash] of [
    ["index", "#/"],
    ["component", "#/c/Button"],
    ["variant", "#/c/Button/off"],
    ["throws", "#/c/Throws"],
    ["bad-doc", "#/c/Bad"],
    ["missing", "#/c/Nope"],
    ["compare", "#/compare/Button"],
    ["shots", "#/shots"],
  ] as const)
    test(`outline: ${name}`, async () => {
      await go(hash);
      if (name === "throws") await until(`/no luck/.test(document.querySelector("main").innerText)`);
      expectGolden(import.meta.dir, `viewer-${name}`, String(await evaluate(OUTLINE)));
    });

  test("an edited prop reaches the preview and the code, and Reset undoes it", async () => {
    await go("#/c/Button");
    await fill("title", "Edited");
    await until(
      `/Edited/.test(${FRAME}.body.innerText) && /"Edited"/.test(document.querySelector(".code").innerText)`,
    );
    await click("Reset");
    await until(`/Save/.test(${FRAME}.body.innerText) && !/Reset/.test(document.body.innerText)`);
  });

  test("half-typed numbers are not sent", async () => {
    await go("#/c/Button");
    await fill("count", "7");
    await until(`/Save 7/.test(${FRAME}.body.innerText)`);
    await fill("count", "");
    await until(`document.querySelector('[aria-label=count]').ariaInvalid === "true"`);
    expect(await evaluate(`${FRAME}.body.innerText`)).toContain("Save 7");
    await evaluate("document.activeElement.blur()");
    await click("Reset");
    await until(`/Save 1/.test(${FRAME}.body.innerText)`);
  });

  test("actions are counted", async () => {
    await go("#/c/Button");
    await evaluate(`${FRAME}.querySelector("button").click()`);
    await until(`/called 1×/.test(document.querySelector(".fields").innerText)`);
  });

  test("variant code is hidden until asked for", async () => {
    await go("#/c/Button");
    expect(await evaluate(`document.querySelectorAll(".code").length`)).toBe(1);
    await click("Code");
    await until(`document.querySelectorAll(".code").length === 2`);
  });

  test("the mode reaches the frames and is kept", async () => {
    await go("#/c/Button");
    for (const mode of ["Dark", "Light"]) {
      await click(mode);
      await until(`${FRAME}.documentElement.dataset.theme === "${mode.toLowerCase()}"`);
      expect(await evaluate("localStorage['case.mode']")).toBe(mode.toLowerCase());
    }
    await click("System");
  });

  test("nothing scrolls sideways, on a phone or a desktop", async () => {
    for (const width of [390, 1280]) {
      for (const hash of ["#/", "#/c/Button", "#/c/Button/long", "#/compare/Button", "#/shots"]) {
        await go(hash, width);
        const over = `[...document.querySelectorAll("main, main *")].filter((e) => !e.closest(".scroll")
          && e.getBoundingClientRect().right > ${width + 1}).map((e) => e.outerHTML.slice(0, 80))`;
        expect([hash, width, await evaluate(over)]).toEqual([hash, width, []]);
      }
    }
  });
});
