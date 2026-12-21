import { expect, test } from "bun:test";
import { inflateSync } from "node:zlib";
import { bmp } from "../../../scripts/bmp";
import { clip, crop, readBmp, shrink, TALLEST, writePng } from "./image";

const pixels = (d: Uint8Array) =>
  Array.from({ length: d.length / 3 }, (_, i) => Buffer.from(d.slice(i * 3, i * 3 + 3)).readUIntBE(0, 3));

const four = [
  [0xff0000, 0x00ff00, 1],
  [0x0000ff, 0xffffff, 2],
];

test.each([false, true])("reads and crops, flipped %p", (flip) => {
  const b = readBmp(bmp(four, flip));
  expect([b.width, b.height]).toEqual([3, 2]);
  const all = crop(b, { x: 0, y: 0, width: 3, height: 2 }, 100);
  expect(pixels(all.data)).toEqual(four.flat());
  expect(pixels(crop(b, { x: 1, y: 1, width: 2, height: 1 }, 100).data)).toEqual([0xffffff, 2]);
});

test("shrinks to the width, by the mean", () => {
  const b = readBmp(bmp([[0, 0x646464, 0x000000, 0xc8c8c8]]));
  const out = crop(b, { x: 0, y: 0, width: 4, height: 1 }, 2);
  expect([out.width, out.height]).toEqual([2, 1]);
  expect(pixels(out.data)).toEqual([0x323232, 0x646464]);
});

test("a tall picture keeps its width, up to the tallest a viewer opens", () => {
  expect(shrink(1179, 9000, 1568)).toBe(1);
  expect(shrink(3136, 100, 1568)).toBe(2);
  expect(shrink(1000, TALLEST * 3, 1568)).toBe(3);
});

test("clips to the screen", () => {
  expect(clip({ x: -8, y: 2.5, width: 20, height: 3 }, 10, 5)).toEqual({ x: 0, y: 2, width: 10, height: 3 });
  expect(clip({ x: 50, y: 0, width: 5, height: 5 }, 10, 5).width).toBe(0);
});

test("writes a PNG others can read", () => {
  const png = writePng(crop(readBmp(bmp(four)), { x: 0, y: 0, width: 3, height: 2 }, 100));
  const v = new DataView(png.buffer, png.byteOffset);
  expect([v.getUint32(16), v.getUint32(20)]).toEqual([3, 2]);
  const raw = inflateSync(png.slice(41, 41 + v.getUint32(33)));
  expect([...raw.slice(0, 10)]).toEqual([2, 255, 0, 0, 0, 255, 0, 0, 0, 1]);
  expect(v.getUint32(png.length - 4)).toBe(0xae426082);
});

test.each([
  ["no BMP", new Uint8Array(100)],
  ["half a BMP", bmp(four).slice(0, 60)],
])("refuses %s", (why, data) => expect(() => readBmp(data)).toThrow(why === "no BMP" ? "no 32-bit" : why));
