import { expect, test } from "bun:test";
import { swipe, tap } from "./steps";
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
