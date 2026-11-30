import { expect, test } from "bun:test";
import { relative } from "node:path";
import { project } from "../../../scripts/tmp";
import { Shots } from "./shots";

test("two refs never share a file, and none leaves the folder", () => {
  const root = project();
  const shots = new Shots(root, `${root}/.case`);
  const save = (ref: string) => {
    const file = shots.file("web", ref);
    const path = relative(root, file);
    shots.save({ ref, target: "web", status: "shot", path }, "k", { file, data: new Uint8Array([1]) });
    return path;
  };
  const refs = ["A", "A:a b", "A:a_b", "A:Big", "A:big", "..:.."];
  const paths = refs.map(save);
  expect(paths[0]).toBe(".case/shots/web/A/default.png");
  expect(new Set(paths.map((p) => p.toLowerCase())).size).toBe(refs.length);
  expect(paths.every((p) => p.startsWith(".case/shots/web/") && !p.includes(".."))).toBe(true);
  // Shooting again keeps every name.
  expect(refs.map(save)).toEqual(paths);
  shots.flush();
});
