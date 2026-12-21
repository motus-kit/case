import { expect, test } from "bun:test";
import { existsSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { project } from "../../../scripts/tmp";
import { lineChanges, readPng } from "./compare";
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
  expect(paths[0]).toBe(".case/shots/A/web/default.png");
  expect(new Set(paths.map((p) => p.toLowerCase())).size).toBe(refs.length);
  expect(paths.every((p) => p.startsWith(".case/shots/") && !p.includes(".."))).toBe(true);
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
  expect(changed.diff?.path).toBe(".case/shots/A/web/default.diff.png");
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
  expect(existsSync(join(root, ".case/shots/A/web/default.diff.png"))).toBe(false);
  expect(existsSync(join(root, ".case/shots/A/web/default.side.png"))).toBe(false);
  expect(take(picture(7)).diff).toBeUndefined();

  // A cached shot is held against its baseline again, which may have moved under it.
  writeFileSync(join(root, ".case/baseline/A/web/default.png"), picture());
  const cached = shots.save(
    { ref: "A", target: "web", status: "cached", path: ".case/shots/A/web/default.png" },
    "k",
  );
  expect(cached.diff).toMatchObject({
    ratio: 1 / 200,
    pixels: 1,
    crop: ".case/shots/A/web/default.crop.png",
  });
  expect(cached.diff?.since).toBe(
    statSync(join(root, ".case/baseline/A/web/default.png")).mtime.toISOString(),
  );
  // Same capture, same baseline: the last diff stands, no compare.
  rmSync(join(root, ".case/shots/A/web/default.crop.png"));
  expect(shots.save({ ...cached, status: "cached" }, "k")).toEqual({ ...cached, status: "cached" });
  expect(existsSync(join(root, ".case/shots/A/web/default.crop.png"))).toBe(false);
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
    ".case/shots/A/web@x/default.png",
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
  rmSync(join(root, ".case/shots/A/ios-tablet/default.png"));
  expect(shots.accept([])).toEqual([]);
  shots.flush();
});

test("the tree: kept beside the shot, its changed lines said, accepted with it", () => {
  const root = project();
  const shots = new Shots(root, `${root}/.case`);
  const take = (tree: string, session?: string) => {
    const file = shots.file(folder({ target: "web", ...(session ? { session } : {}) }), "A");
    const shot = { ref: "A", target: "web" as const, status: "shot" as const, path: relative(root, file) };
    return shots.save({ ...shot, ...(session ? { session } : {}) }, "k", { file, data: picture() }, tree);
  };
  const was = 'button "Save" 0,0 61x37\n  text "Save" 8,4 45x29';
  expect(take(was).tree).toEqual({ path: ".case/shots/A/web/default.tree.txt" });
  expect(readFileSync(join(root, ".case/baseline/A/web/default.tree.txt"), "utf8")).toBe(`${was}\n`);
  // Same pixels, other words: the tree says so.
  const now = was.replace(/Save/g, "Go");
  const changed = take(now);
  expect(changed.tree?.changes).toEqual([
    '- button "Save" 0,0 61x37',
    '-   text "Save" 8,4 45x29',
    '+ button "Go" 0,0 61x37',
    '+   text "Go" 8,4 45x29',
  ]);
  // A session's tree is held against the one baseline, and never makes it.
  expect(take(now, "s").tree?.changes).toHaveLength(4);
  expect(shots.accept([]).map((s) => s.tree)).toEqual([{ path: ".case/shots/A/web/default.tree.txt" }]);
  expect(readFileSync(join(root, ".case/baseline/A/web/default.tree.txt"), "utf8")).toBe(`${now}\n`);
  expect(take(now).tree?.changes).toBeUndefined();
  shots.flush();
});

test("lineChanges: what went and came, in order, and a count past the limit", () => {
  expect(lineChanges("a\nb\nc", "a\nx\nc")).toEqual(["- b", "+ x"]);
  expect(lineChanges("a", "a\nb")).toEqual(["+ b"]);
  expect(lineChanges("a\nb", "b")).toEqual(["- a"]);
  expect(lineChanges("", "")).toEqual([]);
  const many = Array.from({ length: 30 }, (_, i) => `l${i}`).join("\n");
  expect(lineChanges("", many, 3)).toEqual(["- ", "+ l0", "+ l1", "… 28 more"]);
});

test("shots from another environment skip until it becomes the baselines'", () => {
  const root = project();
  const mac = { os: "darwin" };
  const linux = { os: "linux" };
  const skip = (r: { skip?: string }) => r.skip;
  expect(
    skip(new Shots(root, `${root}/.case`).env("web", linux, { newEnv: true, session: "s" })),
  ).toBeUndefined();
  expect(existsSync(`${root}/.case/baseline/env.json`)).toBe(false);
  expect(skip(new Shots(root, `${root}/.case`).env("web", mac))).toBeUndefined();
  const shots = new Shots(root, `${root}/.case`);
  expect(skip(shots.env("web", mac))).toBeUndefined();
  expect(skip(shots.env("web", linux))).toContain("os darwin → linux");
  expect(skip(shots.env("web", linux))).toContain("--add-env gives it baselines of its own");
  expect(skip(shots.env("web", linux, { newEnv: true, session: "s" }))).toContain("os darwin → linux");
  expect(skip(shots.env("ios", linux))).toBeUndefined();
  expect(skip(shots.env("web", linux, { newEnv: true }))).toBeUndefined();
  expect(skip(new Shots(root, `${root}/.case`).env("web", mac))).toContain("os linux → darwin");
  expect(shots.env("web", {})).toEqual({});
});

test("--add-env gives a device baselines of its own, which its later shots find", () => {
  const root = project();
  const a = { device: "iPhone 17", os: "iOS 27.2" };
  const b = { device: "iPhone 16 Pro", os: "iOS 27.2" };
  const shots = new Shots(root, `${root}/.case`);
  expect(shots.env("react-native", a)).toEqual({});
  expect(shots.env("react-native", b, { addEnv: true, session: "s" }).skip).toContain(
    "iPhone 17 → iPhone 16 Pro",
  );
  expect(shots.env("react-native", b, { addEnv: true })).toEqual({ env: "iphone-16-pro-ios-27.2" });
  const again = new Shots(root, `${root}/.case`);
  expect([again.env("react-native", b), again.env("react-native", a)]).toEqual([
    { env: "iphone-16-pro-ios-27.2" },
    {},
  ]);
  expect(folder({ target: "react-native", env: "iphone-16-pro-ios-27.2" })).toBe(
    "react-native~iphone-16-pro-ios-27.2",
  );
});
