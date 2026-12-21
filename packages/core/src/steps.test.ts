import { expect, test } from "bun:test";
import { play, stepsOf } from "./steps";

test("steps for a variant: one list for all, or by name", () => {
  expect(stepsOf({ steps: [{ wait: 1 }] }, "big")).toEqual([{ wait: 1 }]);
  const by = { steps: { default: [{ tap: "A" }], open: [{ tap: "B" }] } };
  expect([stepsOf(by), stepsOf(by, "open"), stepsOf(by, "x"), stepsOf({})]).toEqual([
    [{ tap: "A" }],
    [{ tap: "B" }],
    [],
    [],
  ]);
});

test("plays each step, settling after; one that finds nothing says which", async () => {
  const did: string[] = [];
  const p = {
    tap: (n: string) => did.push(`tap ${n}`) > 0 && n !== "Gone",
    swipe: (d: string, on?: string) => did.push(`swipe ${d} ${on}`) > 0 && !on,
    settle: async () => void did.push("settle"),
  };
  await play([{ tap: "Open" }, { wait: 5 }, { swipe: "up" }], p);
  expect(did).toEqual(["tap Open", "settle", "settle", "swipe up undefined", "settle"]);
  await expect(play([{ wait: 0 }, { tap: "Gone" }], p)).rejects.toThrow(
    'step 2: nothing named "Gone" to tap',
  );
  await expect(play([{ swipe: "left", on: "List" }], p)).rejects.toThrow(
    'step 1: no scroll view at "List" to swipe left',
  );
});
