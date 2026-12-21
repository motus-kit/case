import { expect, test } from "bun:test";
import { readPng } from "./compare";
import { writePng } from "./image";
import { picture, stitch, TILE } from "./pixels";

const flat = (width: number, height: number, grey: number) =>
  writePng({ width, height, data: new Uint8Array(width * height * 3).fill(grey) });

const tall = async (height: number) => {
  const asked: { y: number; height: number }[] = [];
  const client = {
    call: async (_m: string, q: { rect: { y: number; height: number } }) => {
      asked.push({ y: q.rect.y, height: q.rect.height });
      return flat(30, q.rect.height * 2, asked.length * 10);
    },
  };
  const rect = { x: 0, y: 100, width: 15, height };
  const r = { rect: { x: 8, y: 108, width: -1, height: rect.height - 16 }, scale: 2, settle: 0, rev: "" };
  const app = { client, info: {} } as unknown as Parameters<typeof picture>[1];
  const take = await picture({} as never, app, { ref: { id: "A" }, name: "A", maxEdge: 1568 }, r);
  return { asked, png: readPng(take()) };
};

test("a tall picture is asked for in tiles and stitched top to bottom", async () => {
  const step = TILE / 2;
  const { asked, png } = await tall(step + 10);
  expect(asked).toEqual([
    { y: 100, height: step },
    { y: 100 + step, height: 10 },
  ]);
  expect([png.width, png.height]).toEqual([30, (step + 10) * 2]);
  expect([png.data[0], png.data.at(-2)]).toEqual([10, 20]);
});

test("a picture up to TILE pixels high is one shot", async () => {
  const step = TILE / 2;
  const { asked } = await tall(step);
  expect(asked).toEqual([{ y: 100, height: step }]);
});

test("stitched pictures take the first one's width", () => {
  const png = readPng(stitch([flat(4, 2, 0), flat(3, 1, 200)]));
  expect([png.width, png.height, png.data[(2 * 4 + 3) * 4]]).toEqual([4, 3, 200]);
});
