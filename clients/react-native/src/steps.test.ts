import { expect, test } from "bun:test";
import { offset, swipe, tap } from "./steps";
import type { Fiber, Host } from "./tree";

const el = (nodeName: string, props: Record<string, unknown>, up?: Fiber, ...kids: Host[]): Host => ({
  nodeType: 1,
  nodeName,
  textContent: kids.map((k) => k.textContent).join("") || String(props.children ?? ""),
  childNodes: kids,
  __internalInstanceHandle: { memoizedProps: props, return: up ?? null },
});

test("a tap presses the first onPress above the view named, by label or by its text", () => {
  const pressed: string[] = [];
  const save = { memoizedProps: { onPress: () => pressed.push("save") } };
  const root = el(
    "RN:View",
    {},
    undefined,
    el("RN:View", { accessible: true }, save, el("RN:Paragraph", { children: "Save" }, { return: save })),
    el(
      "RN:View",
      { testID: "x", accessibilityLabel: "Close" },
      { memoizedProps: { onPress: () => pressed.push("close") } },
    ),
  );
  expect([tap(root, "Save"), tap(root, "Close"), tap(root, "Nope")]).toEqual([true, true, false]);
  expect(pressed).toEqual(["save", "close"]);
});

test("a swipe up scrolls most of a screen down; one with no scroll view says so", () => {
  const to: unknown[] = [];
  const list: Host = {
    ...el("RN:ScrollView", {}),
    clientHeight: 100,
    clientWidth: 50,
    scrollTop: 10,
    scrollTo: (t) => to.push(t),
  };
  const root = el("RN:View", {}, undefined, list);
  expect([swipe(root, "up"), swipe(root, "down"), swipe(el("RN:View", {}), "up")]).toEqual([
    true,
    true,
    false,
  ]);
  expect(to).toEqual([
    { x: 0, y: 90, animated: false },
    { x: 0, y: 0, animated: false },
  ]);
});

test("a tap passes over a disabled view to the next onPress above, with an event that can be stopped", () => {
  const pressed: unknown[] = [];
  const card = { memoizedProps: { onPress: (e: unknown) => pressed.push(e) } };
  const off = { memoizedProps: { disabled: true, onPress: () => pressed.push("off") }, return: card };
  const root = el("RN:View", {}, undefined, el("RN:View", { testID: "b" }, off));
  expect(tap(root, "b")).toBe(true);
  expect(pressed).toHaveLength(1);
  const e = pressed[0] as {
    nativeEvent: object;
    stopPropagation(): void;
    persist(): void;
    preventDefault(): void;
  };
  expect(e.nativeEvent).toEqual({});
  e.stopPropagation();
  e.persist();
  e.preventDefault();
});

test("a swipe stops at the ends of the content", () => {
  expect([
    offset(10, -80),
    offset(10, 80, 500, 100),
    offset(350, 80, 500, 100),
    offset(0, 80, 50, 100),
  ]).toEqual([0, 90, 400, 0]);
  expect(offset(350, 80)).toBe(430);
  const to: unknown[] = [];
  const list: Host = {
    ...el("RN:ScrollView", {}),
    clientHeight: 100,
    scrollHeight: 150,
    clientWidth: 50,
    scrollWidth: 50,
    scrollTop: 10,
    scrollTo: (t) => to.push(t),
  };
  swipe(el("RN:View", {}, undefined, list), "up");
  swipe(list, "left");
  expect(to).toEqual([
    { x: 0, y: 50, animated: false },
    { x: 0, y: 10, animated: false },
  ]);
});
