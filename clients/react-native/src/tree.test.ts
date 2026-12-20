import { expect, test } from "bun:test";
import { type Host, overflow, tree } from "./tree";

const el = (nodeName: string, x: number, props: Record<string, unknown> = {}, ...kids: Host[]): Host => ({
  nodeType: 1,
  nodeName,
  textContent: kids.length ? kids.map((k) => k.textContent).join("") : String(props.children ?? ""),
  childNodes: kids,
  getBoundingClientRect: () => ({ x: 100 + x, y: 50 + x, width: 40, height: 20 }),
  __internalInstanceHandle: { memoizedProps: props },
});
const raw = (s: string): Host => ({ nodeType: 3, textContent: s });

test("the host tree as the lines every client writes", () => {
  const root = el(
    "RN:View",
    0,
    {},
    el(
      "RN:View",
      4,
      { accessibilityRole: "button", accessibilityState: { disabled: true } },
      el("RN:Text", 8, {}, raw("Save "), raw(" all")),
    ),
    el("RN:View", 0, {}, el("RN:Text", 2, { role: "header" }, raw("Title"))),
    el("RCTImageView", 1, { alt: "logo" }, el("RN:Text", 1, {}, raw("never"))),
    el("AndroidTextInput", 3, { placeholder: "Name", value: "Ed" }),
    el("RN:View", 0, { "aria-hidden": true }, el("RN:Text", 1, {}, raw("hidden"))),
    el("RN:Switch", 5, { value: true, accessibilityLabel: "Wifi" }),
    el("RN:Text", 6, {}, raw("  ")),
  );
  expect(tree(root)?.split("\n")).toEqual([
    "button disabled 4,4 40x20",
    '  text "Save all" 8,8 40x20',
    "heading 2,2 40x20",
    '  text "Title" 2,2 40x20',
    'image "logo" 1,1 40x20',
    'textbox "Name" value "Ed" 3,3 40x20',
    'switch "Wifi" checked 5,5 40x20',
  ]);
});

test("selected, expanded and a slider's value, in the words every client uses", () => {
  const root = el(
    "RN:View",
    0,
    {},
    el("RN:View", 1, { role: "tab", accessibilityLabel: "Home", accessibilityState: { selected: true } }),
    el("RN:View", 2, { role: "button", accessibilityLabel: "More", "aria-expanded": true }),
    el("RN:View", 3, { role: "adjustable", accessibilityLabel: "Volume", accessibilityValue: { now: 40 } }),
  );
  expect(tree(root)?.split("\n")).toEqual([
    'tab "Home" selected 1,1 40x20',
    'button "More" expanded 2,2 40x20',
    'slider "Volume" value "40" 3,3 40x20',
  ]);
});

test("an app before the node APIs sends no tree", () => {
  expect(tree({})).toBeUndefined();
});

test("Fabric's Paragraph is a Text, nested Texts and all", () => {
  const root = el("RN:View", 0, {}, el("RN:Paragraph", 2, {}, raw("12.4"), el("RN:Text", 0, {}, raw(" km"))));
  expect(tree(root)).toBe('text "12.4 km" 2,2 40x20');
});

test("a screen's overflow is its tallest scroll view's hidden part", () => {
  const scroll = (scrollHeight: number, clientHeight: number, ...kids: Host[]): Host => ({
    ...el("RN:RCTScrollView", 0, {}, ...kids),
    scrollHeight,
    clientHeight,
  });
  expect(overflow(el("RN:View", 0, {}, scroll(2400, 800, scroll(300, 300))))).toBe(1600);
  expect(overflow(el("RN:View", 0, {}, { ...el("RN:View", 0), scrollHeight: 900, clientHeight: 10 }))).toBe(
    0,
  );
  expect(overflow(undefined)).toBe(0);
});
