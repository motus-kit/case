import { expect, test } from "bun:test";
import { type Item, isToggle, items, score, search, step } from "./search";
import type { Info, Page } from "./state";

const doc = (id: string, variants = ["default"], folder?: string) =>
  ({ id, path: `${id}.doc.tsx`, platforms: ["web"], variants, folder }) as Info;
const page = (path: string, title: string, body = "") => ({ path, title, body }) as Page;
const c = (label: string, hint?: string): Item => ({ kind: "Components", label, hint });

test("score: prefix beats substring beats initials beats folder; every word must hit", () => {
  expect(score("but", c("Button"))).toBeGreaterThan(score("ton", c("Button")));
  expect(score("ton", c("Button"))).toBeGreaterThan(0);
  expect(score("dp", c("DatePicker"))).toBeGreaterThan(score("forms", c("Input", "Forms")));
  expect(score("forms", c("Input", "Forms"))).toBeGreaterThan(0);
  expect(score("button zzz", c("Button"))).toBe(0);
  expect(score("button", c("Button"))).toBeGreaterThan(score("button", c("ButtonGroup")));
  expect(score("", c("Button"))).toBe(1);
});

test("items: components once, variants but default, headings, the home doc as Home", () => {
  const all = items(
    [doc("Home"), doc("Button", ["default", "danger"], "Forms"), doc("Button")],
    [page("guide.md", "Guide", "# Guide\n\n## Install\n\ntext\n\n#### Deep")],
    "Home",
  );
  const labels = all.map((i) => `${i.kind} ${i.label}`);
  expect(labels).toEqual([
    "Components Button",
    "Variants Button:danger",
    "Pages Guide",
    "Headings Install",
    "Actions Home",
    "Actions All components",
    "Actions Theme: system",
    "Actions Theme: light",
    "Actions Theme: dark",
  ]);
  expect(all[1]?.href).toBe("#/c/Button/danger");
  expect(all[3]).toMatchObject({ href: "#/d/guide.md", anchor: "install" });
  expect(all.find((i) => i.label === "All components")?.href).toBe("#/components");
  expect(items([], [])).toContainEqual({ kind: "Actions", label: "All components", href: "#/" });
});

test("search: best group first, capped, no variants or headings without a query", () => {
  const all = items([doc("Button", ["default", "danger"]), doc("Badge")], [page("a.md", "Buttons guide")]);
  expect(search("button:dan", all).map((g) => g.kind)).toEqual(["Variants"]);
  const groups = search("but", all);
  expect(groups[0]).toEqual({ kind: "Components", items: [all[0] as Item] });
  expect(groups.map((g) => g.kind)).toEqual(["Components", "Pages", "Variants"]);
  expect(search("", all).map((g) => g.kind)).toEqual(["Components", "Pages", "Actions"]);
  expect(search("", all, 1).every((g) => g.items.length === 1)).toBe(true);
  expect(search("zzz", all)).toEqual([]);
  expect(search("dark", all)[0]?.items[0]?.mode).toBe("dark");
});

test("keys: arrows move and wrap, others pass; ⌘K and Ctrl+K toggle", () => {
  expect(step("ArrowDown", 0, 3)).toBe(1);
  expect(step("ArrowDown", 2, 3)).toBe(0);
  expect(step("ArrowUp", 0, 3)).toBe(2);
  expect(step("a", 0, 3)).toBeUndefined();
  expect(step("ArrowDown", 0, 0)).toBeUndefined();
  const k = { key: "k", metaKey: false, ctrlKey: false };
  expect(isToggle({ ...k, metaKey: true })).toBe(true);
  expect(isToggle({ ...k, key: "K", ctrlKey: true })).toBe(true);
  expect(isToggle(k)).toBe(false);
  expect(isToggle({ ...k, ctrlKey: true, altKey: true })).toBe(false);
});
