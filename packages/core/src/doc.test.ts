import { expect, test } from "bun:test";
import { revive, slotProps } from "./doc";

test("a slot shows its first fill until the viewer picks another, text, or none", () => {
  const slots = { footer: { two: () => "2 buttons", one: () => "1 button" }, icon: () => "★" };
  expect(slotProps(slots)).toEqual({ footer: "2 buttons", icon: "★" });
  expect(revive({ $slot: "one" }, slots.footer)).toBe("1 button");
  expect(revive({ $slot: "default" }, slots.icon)).toBe("★");
  expect(revive({ $slot: "gone" }, slots.footer)).toBeUndefined();
  expect(revive("Hi", slots.footer)).toBe("Hi");
  expect(revive(null, slots.footer)).toBeNull();
  expect((revive({ $action: "onPress" }) as { $action: string }).$action).toBe("onPress");
});

test("JSX typed in the viewer runs where the host can run it", () => {
  const jsx = { $jsx: "<B />", $js: "h(B, null)" };
  expect(revive(jsx, undefined, (js) => `ran ${js}`)).toBe("ran h(B, null)");
  expect(() => revive(jsx)).toThrow("renders on web only");
});
