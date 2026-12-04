import { expect, test } from "bun:test";
import { rootOf, settle } from "./settle";

const tree = () => {
  const root: { current: object; pendingLanes: number } = { current: {}, pendingLanes: 0 };
  const view = {
    __internalInstanceHandle: { tag: 5, return: { tag: 1, return: { tag: 3, stateNode: root } } },
  };
  return { root, view };
};

test("a view finds its React root", () => {
  const { root, view } = tree();
  expect(rootOf(view)).toBe(root);
  expect(rootOf(null)).toBeUndefined();
});

test("waits while React commits or has work, and stops at the limit", async () => {
  const { root, view } = tree();
  let frames = 0;
  // Commits for 4 frames (a layout pass that sets state), then has work for 1.
  const frame = async () => {
    frames++;
    if (frames <= 4) root.current = {};
    root.pendingLanes = frames === 5 ? 1 : 0;
  };
  await settle(view, frame);
  expect(frames).toBe(7);

  let ticks = 0;
  const start = Date.now();
  await settle(
    view,
    async () => {
      ticks++;
      root.current = {};
      await Bun.sleep(5);
    },
    50,
  );
  expect(Date.now() - start).toBeLessThan(200);
  expect(ticks).toBeGreaterThan(2);
});
