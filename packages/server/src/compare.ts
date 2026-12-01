// A shot against its baseline: how much changed, and a picture of where.
import { inflateSync } from "node:zlib";
import { writePng } from "./image";

/** Changed when more than this share of pixels differ. */
export const THRESHOLD = 0.001;
/** A channel this close still matches: anti-aliasing and font hinting move by a little. */
const NEAR = 24;

type Rgba = { width: number; height: number; data: Uint8Array };

/** 8-bit RGB or RGBA, not interlaced: what browsers, simulators and our own writer make. */
export function readPng(png: Uint8Array): Rgba {
  const v = new DataView(png.buffer, png.byteOffset, png.byteLength);
  const parts: Uint8Array[] = [];
  let [width, height, type] = [0, 0, 0];
  for (let at = 8; at < png.length; ) {
    const size = v.getUint32(at);
    const name = String.fromCharCode(...png.subarray(at + 4, at + 8));
    const body = png.subarray(at + 8, at + 8 + size);
    if (name === "IHDR") {
      [width, height] = [v.getUint32(at + 8), v.getUint32(at + 12)];
      type = body[9] ?? 0;
      if (body[8] !== 8 || body[12] || (type !== 2 && type !== 6)) throw new Error("unsupported PNG");
    } else if (name === "IDAT") parts.push(body);
    at += size + 12;
  }
  const raw = inflateSync(Buffer.concat(parts));
  const bpp = type === 6 ? 4 : 3;
  const stride = width * bpp;
  const px = new Uint8Array(height * stride);
  // Unfiltered a row at a time, with no allocation per byte: this runs for every pixel of both pictures.
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)] ?? 0;
    const src = y * (stride + 1) + 1;
    const row = y * stride;
    for (let i = 0; i < stride; i++) {
      const x = raw[src + i] ?? 0;
      const a = i >= bpp ? (px[row + i - bpp] as number) : 0;
      const b = y ? (px[row + i - stride] as number) : 0;
      let add = 0;
      if (filter === 1) add = a;
      else if (filter === 2) add = b;
      else if (filter === 3) add = (a + b) >> 1;
      else if (filter === 4) {
        const c = y && i >= bpp ? (px[row + i - stride - bpp] as number) : 0;
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        add = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      px[row + i] = x + add;
    }
  }
  if (bpp === 4) return { width, height, data: px };
  const data = new Uint8Array(width * height * 4);
  for (let i = 0, j = 0; i < px.length; i += 3, j += 4) {
    data[j] = px[i] as number;
    data[j + 1] = px[i + 1] as number;
    data[j + 2] = px[i + 2] as number;
    data[j + 3] = 255;
  }
  return { width, height, data };
}

export type Box = { x: number; y: number; width: number; height: number };
type Diff = { ratio: number; png: Uint8Array; side: Uint8Array; box?: Box };
const GAP = 8;

/**
 * The share of pixels that differ, the box around them, the baseline faded with them in red, and
 * one picture of all three side by side: baseline, shot, marks. One image for an agent to read.
 */
export function diff(baseline: Uint8Array, shot: Uint8Array): Diff {
  const a = readPng(baseline);
  const b = readPng(shot);
  const width = Math.max(a.width, b.width);
  const height = Math.max(a.height, b.height);
  const out = new Uint8Array(width * height * 3);
  const wide = width * 3 + GAP * 2;
  const side = new Uint8Array(wide * height * 3).fill(160);
  let changed = 0;
  let [x0, y0, x1, y1] = [width, height, -1, -1];
  const at = (img: Rgba, x: number, y: number) =>
    x < img.width && y < img.height ? (y * img.width + x) * 4 : -1;
  // A pixel over white, as a viewer would see it.
  const paint = (img: Rgba, i: number, o: number) => {
    const alpha = i < 0 ? 0 : (img.data[i + 3] as number) / 255;
    for (let k = 0; k < 3; k++) side[o + k] = 255.5 - (255 - ((img.data[i + k] as number) | 0)) * alpha;
  };
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = at(a, x, y);
      const j = at(b, x, y);
      const o = (y * width + x) * 3;
      const s = (y * wide + x) * 3;
      paint(a, i, s);
      paint(b, j, s + (width + GAP) * 3);
      let same = i >= 0 && j >= 0;
      for (let k = 0; same && k < 4; k++)
        same = Math.abs((a.data[i + k] ?? 0) - (b.data[j + k] ?? 0)) <= NEAR;
      if (!same) {
        changed++;
        out[o] = 230;
        out[o + 1] = out[o + 2] = 40;
        const m = s + (width + GAP) * 6;
        side[m] = 230;
        side[m + 1] = side[m + 2] = 40;
        // Plain writes: an array, fill or set per pixel doubles a compare's time.
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        y1 = y;
        continue;
      }
      // Faded toward white, weighted by alpha, so the red reads on any background.
      const alpha = (a.data[i + 3] ?? 0) / 255;
      const grey = ((a.data[i] ?? 0) + (a.data[i + 1] ?? 0) + (a.data[i + 2] ?? 0)) / 3;
      const g = Math.round(255 - (255 - (grey * 0.35 + 255 * 0.65)) * alpha);
      out[o] = out[o + 1] = out[o + 2] = g;
      const m = s + (width + GAP) * 6;
      side[m] = side[m + 1] = side[m + 2] = g;
    }
  return {
    ratio: changed / (width * height || 1),
    png: writePng({ width, height, data: out }),
    side: writePng({ width: wide, height, data: side }),
    ...(changed ? { box: { x: x0, y: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 } } : {}),
  };
}

/** Lines gone (`- `) and added (`+ `) between two texts, in order, at most `max` then a count. */
export function lineChanges(was: string, now: string, max = 20): string[] {
  const [a, b] = [was.trimEnd().split("\n"), now.trimEnd().split("\n")];
  // Longest common subsequence from each pair on, so the walk below goes forward.
  const w = b.length + 1;
  const lcs = new Int32Array((a.length + 1) * w);
  const at = (i: number, j: number) => lcs[i * w + j] ?? 0;
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      lcs[i * w + j] = a[i] === b[j] ? at(i + 1, j + 1) + 1 : Math.max(at(i + 1, j), at(i, j + 1));
  const out: string[] = [];
  let [i, j] = [0, 0];
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) [i, j] = [i + 1, j + 1];
    else if (j < b.length && (i === a.length || at(i, j + 1) > at(i + 1, j))) out.push(`+ ${b[j++]}`);
    else out.push(`- ${a[i++]}`);
  }
  return out.length > max ? [...out.slice(0, max), `… ${out.length - max} more`] : out;
}
