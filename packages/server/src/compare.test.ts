import { expect, test } from "bun:test";
import { diff, readPng } from "./compare";
import { writePng } from "./image";

/** A white picture with black squares: [x, y, size] each. */
const picture = (width: number, height: number, squares: [number, number, number][] = []) => {
  const data = new Uint8Array(width * height * 3).fill(255);
  for (const [x, y, n] of squares)
    for (let r = y; r < y + n; r++) data.fill(0, (r * width + x) * 3, (r * width + x + n) * 3);
  return writePng({ width, height, data });
};

test("a diff counts changed pixels and says each region apart, biggest first", () => {
  const d = diff(
    picture(200, 100),
    picture(200, 100, [
      [10, 10, 4],
      [150, 60, 10],
    ]),
  );
  expect(d.pixels).toBe(16 + 100);
  expect(d.ratio).toBe(116 / 20000);
  expect(d.box).toEqual({ x: 10, y: 10, width: 150, height: 60 });
  expect(d.boxes).toEqual([
    { x: 150, y: 60, width: 10, height: 10 },
    { x: 10, y: 10, width: 4, height: 4 },
  ]);
  expect(d.sizes).toEqual([200, 100, 200, 100]);
});

test("changes in touching tiles are one region", () => {
  const d = diff(
    picture(64, 64),
    picture(64, 64, [
      [14, 14, 4],
      [30, 30, 2],
    ]),
  );
  expect(d.boxes).toEqual([{ x: 14, y: 14, width: 18, height: 18 }]);
});

test("the crop is the side by side cut to the changed box and a margin", () => {
  const d = diff(picture(400, 300), picture(400, 300, [[100, 100, 10]]));
  const crop = readPng(d.crop as Uint8Array);
  // 10 wide plus 16 each side, three panels with two 8-pixel gaps.
  expect([crop.width, crop.height]).toEqual([42 * 3 + 16, 42]);
  const px = (x: number, y: number) => [
    ...crop.data.subarray((y * crop.width + x) * 4, (y * crop.width + x) * 4 + 3),
  ];
  // Was white, now black, marked red: the middle of each panel.
  expect([px(21, 21), px(50 + 21, 21), px(100 + 21, 21)]).toEqual([
    [255, 255, 255],
    [0, 0, 0],
    [230, 40, 40],
  ]);
  // Near an edge the margin stops at the picture.
  const edge = readPng(diff(picture(40, 40), picture(40, 40, [[0, 0, 4]])).crop as Uint8Array);
  expect([edge.width, edge.height]).toEqual([20 * 3 + 16, 20]);
});

test("a size change is said, and the grown part counts as changed", () => {
  const d = diff(picture(20, 10), picture(20, 12));
  expect(d.sizes).toEqual([20, 10, 20, 12]);
  expect(d.pixels).toBe(40);
  expect(d.box).toEqual({ x: 0, y: 10, width: 20, height: 2 });
});

test("no change: no box, no crop", () => {
  const d = diff(picture(20, 10), picture(20, 10));
  expect([d.pixels, d.box, d.boxes, d.crop]).toEqual([0, undefined, undefined, undefined]);
});

test("a shot at another scale is compared at the baseline's", () => {
  const big = picture(40, 80, [[0, 0, 20]]);
  const d = diff(picture(20, 40, [[0, 0, 10]]), big);
  expect([d.sizes, d.pixels]).toEqual([[20, 40, 20, 40], 0]);
  expect(diff(big, picture(20, 40, [[10, 10, 10]])).box).toEqual({ x: 0, y: 0, width: 20, height: 20 });
  expect(diff(picture(20, 40), picture(40, 40)).sizes).toEqual([20, 40, 40, 40]);
});

test("same width, a pixel apart in height: a size change, not resampled", () => {
  expect(diff(picture(20, 10), picture(20, 11)).sizes).toEqual([20, 10, 20, 11]);
  expect(diff(picture(20, 11), picture(20, 10)).sizes).toEqual([20, 11, 20, 10]);
});

test("the larger picture by area is the one resampled", () => {
  expect(diff(picture(40, 80), picture(20, 40)).sizes).toEqual([20, 40, 20, 40]);
  expect(diff(picture(20, 40), picture(40, 81)).sizes).toEqual([20, 40, 20, 40]);
});
