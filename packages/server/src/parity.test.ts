import { expect, test } from "bun:test";
import { parity, type Side } from "./parity";

const side = (name: string, props: Record<string, string[] | undefined>, variants: string[] = []): Side => ({
  name,
  variants,
  props: Object.entries(props).map(([n, accepts]) => ({
    name: n,
    type: accepts?.join(" | ") ?? "Far",
    optional: false,
    kind: "value",
    ...(accepts ? { accepts } : {}),
  })),
});

test("says what one platform lacks, renames, or types otherwise", () => {
  const web = side(
    "web",
    { title: ["string"], disabled: ["boolean"], tone: ['"a"', '"b"'], n: ["number"], far: undefined },
    ["big"],
  );
  const ios = side("ios", {
    title: ["string", "null"],
    enabled: ["boolean"],
    tone: ['"a"', '"c"'],
    n: ["string"],
  });
  expect(parity(web, ios)).toEqual([
    "ios enabled ↔ web disabled",
    "ios missing far :big",
    `ios missing tone: "b"`,
    `web missing tone: "c"`,
    "ios n: string ↔ web number",
  ]);
  expect(parity(web, web)).toEqual([]);
});

test("two that could be the same are not guessed", () => {
  expect(parity(side("web", { a: ["string"], b: ["string"] }), side("ios", { c: ["string"] }))).toEqual([
    "ios missing a b",
    "web missing c",
  ]);
});
