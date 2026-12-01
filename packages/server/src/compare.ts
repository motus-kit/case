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
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const src = y * (stride + 1) + 1;
    const row = y * stride;
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? (px[row + i - bpp] ?? 0) : 0;
      const b = y ? (px[row + i - stride] ?? 0) : 0;
      const c = y && i >= bpp ? (px[row + i - stride - bpp] ?? 0) : 0;
      const p = a + b - c;
      const [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)];
      const add = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][filter ?? 0] ?? 0;
      px[row + i] = (raw[src + i] ?? 0) + add;
    }
  }
  if (bpp === 4) return { width, height, data: px };
  const data = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++)
    data.set([px[i * 3] ?? 0, px[i * 3 + 1] ?? 0, px[i * 3 + 2] ?? 0, 255], i * 4);
  return { width, height, data };
}

/** The share of pixels that differ, and the baseline faded with those pixels in red. */
export function diff(baseline: Uint8Array, shot: Uint8Array): { ratio: number; png: Uint8Array } {
  const a = readPng(baseline);
  const b = readPng(shot);
  const width = Math.max(a.width, b.width);
  const height = Math.max(a.height, b.height);
  const out = new Uint8Array(width * height * 3);
  let changed = 0;
  const at = (img: Rgba, x: number, y: number) =>
    x < img.width && y < img.height ? (y * img.width + x) * 4 : -1;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const [i, j, o] = [at(a, x, y), at(b, x, y), (y * width + x) * 3];
      let same = i >= 0 && j >= 0;
      for (let k = 0; same && k < 4; k++)
        same = Math.abs((a.data[i + k] ?? 0) - (b.data[j + k] ?? 0)) <= NEAR;
      if (!same) {
        changed++;
        out.set([230, 40, 40], o);
        continue;
      }
      // Faded toward white, weighted by alpha, so the red reads on any background.
      const alpha = (a.data[i + 3] ?? 0) / 255;
      const grey = ((a.data[i] ?? 0) + (a.data[i + 1] ?? 0) + (a.data[i + 2] ?? 0)) / 3;
      const g = Math.round(255 - (255 - (grey * 0.35 + 255 * 0.65)) * alpha);
      out.set([g, g, g], o);
    }
  return { ratio: changed / (width * height || 1), png: writePng({ width, height, data: out }) };
}
