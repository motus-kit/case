// A doc's steps on the device: a tap calls the nearest onPress, a swipe scrolls a scroll view.
import type { Player } from "@motus-kit/case";
import type { Fiber, Host } from "./tree";

const all = (root: Host): Host[] => {
  const out: Host[] = [];
  const walk = (n: Host): void => {
    if (n.nodeType !== 1) return;
    out.push(n);
    for (const c of Array.from(n.childNodes ?? [])) walk(c);
  };
  for (const c of Array.from(root.childNodes ?? [])) walk(c);
  return out;
};

/** The view named so: by test id or label, else the innermost Text that says it. */
export function named(root: Host, name: string): Host | undefined {
  const nodes = all(root);
  const by = (n: Host) => {
    const p = n.__internalInstanceHandle?.memoizedProps ?? {};
    return [p.testID, p.accessibilityLabel, p["aria-label"]].includes(name);
  };
  const says = (n: Host) => /(Text|Paragraph)$/.test(n.nodeName ?? "") && n.textContent?.trim() === name;
  return nodes.find(by) ?? nodes.findLast(says);
}

/** Presses the view named so, as a finger would end a touch: the first onPress above it. */
export function tap(root: Host, name: string): boolean {
  for (let f: Fiber | null | undefined = named(root, name)?.__internalInstanceHandle; f; f = f.return) {
    const press = f.memoizedProps?.onPress;
    if (typeof press === "function" && !f.memoizedProps?.disabled) {
      press({ nativeEvent: {}, stopPropagation() {}, persist() {}, preventDefault() {} });
      return true;
    }
  }
  return false;
}

/** The scroll offset `by` from `at`, kept between 0 and the most the content can scroll, when its size is known. */
export function offset(at: number, by: number, content?: number, shown?: number): number {
  const most = content && shown ? Math.max(0, content - shown) : Infinity;
  return Math.min(most, Math.max(0, at + by));
}

const scrolls = (n: Host) => /ScrollView/.test(n.nodeName ?? "") && typeof n.scrollTo === "function";

/** Scrolls the scroll view at `on` (or the first in the tree) most of a screen, as a swipe that way does. */
export function swipe(root: Host, direction: "up" | "down" | "left" | "right", on?: string): boolean {
  const from = on ? named(root, on) : root;
  if (!from) return false;
  const view = scrolls(from) ? from : (all(from).find(scrolls) ?? (on ? undefined : all(root).find(scrolls)));
  if (!view) return false;
  const [w, h] = [(view.clientWidth ?? 0) * 0.8, (view.clientHeight ?? 0) * 0.8];
  const by = { up: [0, h], down: [0, -h], left: [w, 0], right: [-w, 0] }[direction];
  const x = offset(view.scrollLeft ?? 0, by[0] ?? 0, view.scrollWidth, view.clientWidth);
  const y = offset(view.scrollTop ?? 0, by[1] ?? 0, view.scrollHeight, view.clientHeight);
  view.scrollTo?.({ x, y, animated: false });
  return true;
}

export const player = (root: () => Host | null | undefined, settle: () => Promise<void>): Player => ({
  tap: (name) => Boolean(root() && tap(root() as Host, name)),
  swipe: (direction, on) => Boolean(root() && swipe(root() as Host, direction, on)),
  settle,
});
