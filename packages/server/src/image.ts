// Device screenshots: read a bitmap, cut a piece out, shrink it, write a PNG.
import { deflateSync } from "node:zlib";

export type Box = { x: number; y: number; width: number; height: number };
/** `rows` finds the first byte of a row; four bytes a pixel, `order` says where red, green and blue are. */
export type Bitmap = {
  width: number;
  height: number;
  data: Uint8Array;
  row(y: number): number;
  order: readonly [number, number, number];
};

export function readBmp(data: Uint8Array): Bitmap {
  const v = new DataView(data.buffer, data.byteOffset, data.byteLength);
  if (data.length < 54 || v.getUint16(0) !== 0x424d || v.getUint16(28, true) !== 32)
    throw new Error("the device gave no 32-bit BMP");
  const start = v.getUint32(10, true);
  const width = v.getInt32(18, true);
  const tall = v.getInt32(22, true);
  const height = Math.abs(tall);
  if (data.length < start + width * height * 4) throw new Error("the device gave half a BMP");
  // A negative height means the first row is the top one.
  const row = (y: number) => start + (tall < 0 ? y : height - 1 - y) * width * 4;
  return { width, height, data, row, order: [2, 1, 0] };
}

/** What Android's `screencap` writes: width, height, format and color space, then RGBA. */
export function readRaw(data: Uint8Array): Bitmap {
  const v = new DataView(data.buffer, data.byteOffset, data.byteLength);
  if (data.length < 16 || v.getUint32(8, true) !== 1) throw new Error("the device gave no RGBA image");
  const [width, height] = [v.getUint32(0, true), v.getUint32(4, true)];
  if (data.length < 16 + width * height * 4) throw new Error("the device gave half an image");
  return { width, height, data, row: (y) => 16 + y * width * 4, order: [0, 1, 2] };
}

/** The part of the box that is on the bitmap. */
export function clip(b: Box, width: number, height: number): Box {
  const x = Math.min(width, Math.max(0, Math.floor(b.x)));
  const y = Math.min(height, Math.max(0, Math.floor(b.y)));
  const right = Math.min(width, Math.ceil(b.x + b.width));
  const bottom = Math.min(height, Math.ceil(b.y + b.height));
  return { x, y, width: Math.max(0, right - x), height: Math.max(0, bottom - y) };
}

/** The tallest picture kept at full width: past it a viewer can't open the PNG. */
export const TALLEST = 16384;

/** How much a picture shrinks: to `maxEdge` wide, so a tall one stays sharp, and no taller than TALLEST. */
export function shrink(width: number, height: number, maxEdge: number): number {
  return Math.max(1, width / maxEdge, height / TALLEST);
}

/** RGB rows of the box, shrunk by `shrink`. Each pixel is the mean of those it covers. */
export function crop(b: Bitmap, box: Box, maxEdge: number) {
  const scale = shrink(box.width, box.height, maxEdge);
  const width = Math.max(1, Math.floor(box.width / scale));
  const height = Math.max(1, Math.floor(box.height / scale));
  const out = new Uint8Array(width * height * 3);
  const span = (i: number, from: number, max: number) => {
    const a = Math.floor(i * scale);
    return [from + a, from + Math.min(max, Math.max(a + 1, Math.floor((i + 1) * scale)))] as const;
  };
  const columns = Array.from({ length: width }, (_, i) => span(i, box.x, box.width));
  const [r, g, bl] = b.order;
  let at = 0;
  for (let j = 0; j < height; j++) {
    const [top, bottom] = span(j, box.y, box.height);
    for (const [left, right] of columns) {
      let [red, green, blue] = [0, 0, 0];
      for (let y = top; y < bottom; y++) {
        const row = b.row(y);
        for (let p = row + left * 4; p < row + right * 4; p += 4) {
          red += b.data[p + r] ?? 0;
          green += b.data[p + g] ?? 0;
          blue += b.data[p + bl] ?? 0;
        }
      }
      const n = (bottom - top) * (right - left);
      out[at++] = red / n + 0.5;
      out[at++] = green / n + 0.5;
      out[at++] = blue / n + 0.5;
    }
  }
  return { width, height, data: out };
}

export function writePng(rgb: { width: number; height: number; data: Uint8Array }): Uint8Array {
  const { width, height, data } = rgb;
  const stride = width * 3;
  // Each row as its difference from the one above: UI is mostly flat, so mostly zeros.
  const raw = new Uint8Array(height * (stride + 1));
  for (let y = 0; y < height; y++) {
    const to = y * (stride + 1);
    const from = y * stride;
    raw[to] = 2;
    for (let i = 0; i < stride; i++)
      raw[to + 1 + i] = (data[from + i] ?? 0) - (y ? (data[from + i - stride] ?? 0) : 0);
  }
  const head = new Uint8Array(13);
  const v = new DataView(head.buffer);
  v.setUint32(0, width);
  v.setUint32(4, height);
  head.set([8, 2], 8);
  const idat = deflateSync(raw, { level: 2 });
  return Buffer.concat([
    Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10),
    chunk("IHDR", head),
    chunk("IDAT", idat),
    chunk("IEND", new Uint8Array()),
  ]);
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const v = new DataView(out.buffer);
  v.setUint32(0, data.length);
  out.set(Buffer.from(type), 4);
  out.set(data, 8);
  v.setUint32(8 + data.length, Bun.hash.crc32(out.subarray(4, 8 + data.length)));
  return out;
}
