// Talking to a page in the headless browser, for tests, the bench and the README's pictures.
import type { Browser } from "../packages/server/src/browser";

/** Runs an expression in the page and gives back its value. */
export async function evaluate(browser: Browser, session: string, expression: string): Promise<unknown> {
  const r = await browser.send(
    "Runtime.evaluate",
    { expression, returnByValue: true, awaitPromise: true },
    session,
  );
  if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails));
  return (r.result as { value?: unknown }).value;
}

/** True once every preview in view has drawn. */
export const DRAWN = `(f => f.length > 0 && f.every((x) => !x.matches("[data-wait]")))(
  [...document.querySelectorAll("iframe")].filter((x) => x.getBoundingClientRect().top < innerHeight))`;
