// A doc's steps on a web page: a tap is a click, a swipe scrolls.
import type { Player } from "@motus-kit/case";

/** The element named so: by test id, label or id, else the innermost whose text it is. */
function named(box: HTMLElement, name: string): HTMLElement | undefined {
  const all = [...box.querySelectorAll<HTMLElement>("*")];
  const by = (e: HTMLElement) => [e.dataset.testid, e.getAttribute("aria-label"), e.id].includes(name);
  return all.find(by) ?? all.findLast((e) => e.textContent?.trim() === name);
}

const scrolls = (e: Element) =>
  /auto|scroll/.test(getComputedStyle(e).overflowY + getComputedStyle(e).overflowX) &&
  (e.scrollHeight > e.clientHeight || e.scrollWidth > e.clientWidth);

export function player(box: HTMLElement, settle: () => Promise<void>): Player {
  return {
    tap(name) {
      const e = named(box, name);
      e?.click();
      return Boolean(e);
    },
    swipe(direction, on) {
      const from = on ? named(box, on) : undefined;
      if (on && !from) return false;
      let e: Element | null | undefined = from;
      while (e && !scrolls(e)) e = e.parentElement;
      e ??= [...box.querySelectorAll("*")].find(scrolls) ?? document.scrollingElement;
      if (!e) return false;
      const [x, y] = [e.clientWidth * 0.8, e.clientHeight * 0.8];
      const [left, top] = { up: [0, y], down: [0, -y], left: [x, 0], right: [-x, 0] }[direction] as [
        number,
        number,
      ];
      e.scrollBy({ left, top, behavior: "instant" });
      return true;
    },
    settle,
  };
}
