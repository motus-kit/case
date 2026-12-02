import { expect, test } from "bun:test";
import { lint } from "./lint";

test("a control too small for a finger, by the platform's measure", () => {
  const tree = 'button "Save" 0,0 40x40\nlink "More" -2,0 30x20\ntext "Hi" 0,0 10x10';
  expect(lint(tree, "ios").split("\n")).toEqual([
    'button "Save" small 0,0 40x40',
    'link "More" small -2,0 30x20',
    'text "Hi" 0,0 10x10',
  ]);
  expect(lint(tree, "web").split("\n")[0]).toBe('button "Save" 0,0 40x40');
  expect(lint('button "Go" 0,0 48x46', "android")).toBe('button "Go" small 0,0 48x46');
});

test("a control with no name, unless words inside it give one", () => {
  const tree = [
    "button disabled 0,0 50x50",
    '  text "Save" 4,4 20x10',
    "image 0,60 50x50",
    "button 0,120 50x50",
    "  image 0,120 20x20",
    'textbox "Name" value "Ed" 0,0 50x50',
  ].join("\n");
  expect(lint(tree, "ios").split("\n")).toEqual([
    "button disabled 0,0 50x50",
    '  text "Save" 4,4 20x10',
    "image unnamed 0,60 50x50",
    "button unnamed 0,120 50x50",
    "  image unnamed 0,120 20x20",
    'textbox "Name" value "Ed" 0,0 50x50',
  ]);
});
