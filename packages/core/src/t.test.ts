import { expect, test } from "bun:test";
import { type Infer, t } from "./t";

const User = t.object({ name: t.string, age: t.opt(t.int), tags: t.array(t.enum("a", "b")) });

test("valid values pass and infer", () => {
  const u: Infer<typeof User> = { name: "x", tags: ["a"] };
  expect(User.check(u, "u")).toBeNull();
});

test.each([
  [{ tags: [] }, "u.name: expected string"],
  [{ name: "x", tags: ["c"] }, "u.tags[0]: expected a|b"],
  [{ name: "x", tags: [], age: 1.5 }, "u.age: expected int"],
  [{ name: "x", tags: [], zip: 1 }, "u.zip: unknown field"],
  [null, "u: expected object"],
])("%p fails", (v, message) => {
  expect(User.check(v, "u")).toBe(message);
});

test("json rejects functions and NaN, at any depth", () => {
  expect(t.record(t.json).check({ a: [1, { b: null }] }, "p")).toBeNull();
  expect(t.record(t.json).check({ a: [Number.NaN] }, "p")).toBe("p.a: expected json");
  expect(t.record(t.json).check({ a: () => {} }, "p")).toBe("p.a: expected json");
});

test("dump is plain data for codegen", () => {
  expect(t.object({ a: t.opt(t.array(t.int)) }).dump).toEqual({
    type: "object",
    fields: { a: { type: "array", of: { type: "int" }, optional: true } },
  });
});
