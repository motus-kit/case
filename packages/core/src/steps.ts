// What a shot does before its picture: taps, waits and swipes, as a doc's `steps` say.

/**
 * One thing done to the rendered doc. `tap` and `on` name an element by its test id, accessibility label or text.
 * `swipe` scrolls the scroll view (`on`'s, or the first) most of its height or width: `up` shows what is below.
 * `wait` is ms, for what has no signal of its own, like a map's tiles.
 */
export type Step =
  | { tap: string }
  | { wait: number }
  | { swipe: "up" | "down" | "left" | "right"; on?: string };

/** What a client does for a step: false when it finds nothing to do it to. */
export type Player = {
  tap(name: string): boolean | Promise<boolean>;
  swipe(direction: "up" | "down" | "left" | "right", on?: string): boolean | Promise<boolean>;
  /** Until what a step started is drawn. */
  settle(): Promise<void>;
};

/** A doc's steps for one variant: one list for all, or one per variant name (`default` when none). */
export function stepsOf(doc: { steps?: Step[] | Record<string, Step[]> }, variant?: string): Step[] {
  const s = doc.steps;
  return Array.isArray(s) ? s : (s?.[variant ?? "default"] ?? []);
}

/** Each step in turn, settled after; a step that finds nothing throws, naming it. */
export async function play(steps: Step[], p: Player): Promise<void> {
  for (const [i, step] of steps.entries()) {
    if ("wait" in step) await new Promise((r) => setTimeout(r, step.wait));
    else if ("tap" in step) {
      if (!(await p.tap(step.tap))) throw new Error(`step ${i + 1}: nothing named "${step.tap}" to tap`);
    } else if (!(await p.swipe(step.swipe, step.on)))
      throw new Error(
        `step ${i + 1}: no scroll view${step.on ? ` at "${step.on}"` : ""} to swipe ${step.swipe}`,
      );
    await p.settle();
  }
}
