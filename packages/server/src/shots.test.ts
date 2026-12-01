import { expect, test } from "bun:test";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { project } from "../../../scripts/tmp";
import { readPng } from "./compare";
import { writePng } from "./image";
import { folder, Shots } from "./shots";

/** A flat picture, one pixel in `odd` painted black. */
const picture = (odd = -1) => {
  const data = new Uint8Array(20 * 10 * 3).fill(200);
  if (odd >= 0) data.fill(0, odd * 3, odd * 3 + 3);
  return writePng({ width: 20, height: 10, data });
};

test("two refs never share a file, and none leaves the folder", () => {
  const root = project();
  const shots = new Shots(root, `${root}/.case`);
  const save = (ref: string) => {
    const file = shots.file("web", ref);
    const path = relative(root, file);
    shots.save({ ref, target: "web", status: "shot", path }, "k", { file, data: picture() });
    return path;
  };
  const refs = ["A", "A:a b", "A:a_b", "A:Big", "A:big", "..:.."];
  const paths = refs.map(save);
  expect(paths[0]).toBe(".case/compare/A/web/default.png");
  expect(new Set(paths.map((p) => p.toLowerCase())).size).toBe(refs.length);
  expect(paths.every((p) => p.startsWith(".case/compare/") && !p.includes(".."))).toBe(true);
  // Shooting again keeps every name.
  expect(refs.map(save)).toEqual(paths);
  shots.flush();
});

test("the first shot is the baseline, a changed one gets a diff until it is accepted", () => {
  const root = project();
  const shots = new Shots(root, `${root}/.case`);
  const take = (data: Uint8Array) => {
    const file = shots.file("web", "A");
    return shots.save({ ref: "A", target: "web", status: "shot", path: relative(root, file) }, "k", {
      file,
      data,
    });
  };
  const first = take(picture());
  expect(first).toMatchObject({ baseline: ".case/baseline/A/web/default.png" });
  expect(first.diff).toBeUndefined();
  expect(readFileSync(join(root, ".case/.gitignore"), "utf8")).toContain("/*\n!/.gitignore\n!/baseline/");
  // One pixel in two hundred is over the threshold.
  const changed = take(picture(7));
  expect(changed.diff?.ratio).toBe(1 / 200);
  expect(changed.diff?.path).toBe(".case/compare/A/web/default.diff.png");
  const marks = readPng(readFileSync(join(root, changed.diff?.path ?? "")));
  expect([...marks.data.subarray(7 * 4, 7 * 4 + 3)]).toEqual([230, 40, 40]);
  expect(changed.diff?.box).toEqual({ x: 7, y: 0, width: 1, height: 1 });
  // Was, now and the marks, 8 pixels apart.
  const side = readPng(readFileSync(join(root, changed.diff?.side ?? "")));
  const px = (x: number) => [...side.data.subarray(x * 4, x * 4 + 3)];
  expect([side.width, px(7), px(35), px(63)]).toEqual([76, [200, 200, 200], [0, 0, 0], [230, 40, 40]]);
  expect(shots.list()[0]?.diff).toBeDefined();
  expect(shots.accept([], undefined, undefined, true).map((s) => s.ref)).toEqual(["A"]);
  expect(shots.list()[0]?.diff).toBeDefined();

  expect(shots.accept([]).map((s) => s.ref)).toEqual(["A"]);
  expect(shots.list()[0]?.diff).toBeUndefined();
  expect(existsSync(join(root, ".case/compare/A/web/default.diff.png"))).toBe(false);
  expect(existsSync(join(root, ".case/compare/A/web/default.side.png"))).toBe(false);
  expect(take(picture(7)).diff).toBeUndefined();

  // A cached shot is held against its baseline again, which may have moved under it.
  writeFileSync(join(root, ".case/baseline/A/web/default.png"), picture());
  const cached = shots.save(
    { ref: "A", target: "web", status: "cached", path: ".case/compare/A/web/default.png" },
    "k",
  );
  expect(cached.diff?.ratio).toBe(1 / 200);
  shots.flush();
});

test("a session's shot has its own file, is held against the baseline, and is never accepted", () => {
  const root = project();
  const shots = new Shots(root, `${root}/.case`);
  const take = (data: Uint8Array, session?: string) => {
    const s = { target: "web" as const, ...(session ? { session } : {}) };
    const file = shots.file(folder(s), "A");
    const shot = { ref: "A", ...s, status: "shot" as const, path: relative(root, file) };
    return shots.save(shot, "k", { file, data });
  };
  // No baseline yet: a session doesn't make one.
  expect(take(picture(3), "x").baseline).toBeUndefined();
  expect(existsSync(join(root, ".case/baseline/A/web/default.png"))).toBe(false);
  take(picture());
  const s = take(picture(7), "x");
  expect([s.path, s.baseline]).toEqual([
    ".case/compare/A/web@x/default.png",
    ".case/baseline/A/web/default.png",
  ]);
  expect(s.diff?.ratio).toBe(1 / 200);
  expect(shots.accept([])).toEqual([]);
  expect(readFileSync(join(root, ".case/baseline/A/web/default.png"))).toEqual(Buffer.from(picture()));
  shots.flush();
});

test("a PNG read back has the pixels written", () => {
  const p = readPng(picture(3));
  expect([p.width, p.height]).toEqual([20, 10]);
  expect([...p.data.subarray(12, 16)]).toEqual([0, 0, 0, 255]);
  expect([...p.data.subarray(0, 4)]).toEqual([200, 200, 200, 255]);
});

test("accepting one device leaves another's diff, and a lost capture is skipped", () => {
  const root = project();
  const shots = new Shots(root, `${root}/.case`);
  const take = (device: string, data: Uint8Array) => {
    const s = { ref: "A", target: "ios" as const, device, status: "shot" as const };
    const file = shots.file(`ios-${device}`, "A");
    return shots.save({ ...s, path: relative(root, file) }, "k", { file, data });
  };
  for (const d of ["phone", "tablet"]) take(d, picture());
  for (const d of ["phone", "tablet"]) take(d, picture(3));
  expect(shots.accept(["A"], ["ios"], ["phone"]).map((s) => s.device)).toEqual(["phone"]);
  expect(shots.list().map((s) => [s.device, Boolean(s.diff)])).toEqual([
    ["phone", false],
    ["tablet", true],
  ]);
  rmSync(join(root, ".case/compare/A/ios-tablet/default.png"));
  expect(shots.accept([])).toEqual([]);
  shots.flush();
});
