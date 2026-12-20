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
type Diff = {
  ratio: number;
  pixels: number;
  png: Uint8Array;
  side: Uint8Array;
  box?: Box;
  boxes?: Box[];
  crop?: Uint8Array;
  sizes: [number, number, number, number];
};
const GAP = 8;
/** Changes in tiles this big, touching, are one region. */
const TILE = 16;
/** Space kept around the changed box in the crop. */
const MARGIN = 16;

/** Differing pixel share and count, where, and pictures of it: was, now and marks side by side, whole and cropped to the change. */
export function diff(baseline: Uint8Array, shot: Uint8Array): Diff {
  const [a, b] = alike(readPng(baseline), readPng(shot));
  const width = Math.max(a.width, b.width);
  const height = Math.max(a.height, b.height);
  const out = new Uint8Array(width * height * 3);
  const wide = width * 3 + GAP * 2;
  const side = new Uint8Array(wide * height * 3).fill(160);
  let changed = 0;
  let [x0, y0, x1, y1] = [width, height, -1, -1];
  // Each tile's own changed box, so regions are exact, not rounded to tiles.
  const tw = Math.ceil(width / TILE);
  const tiles = new Int32Array(tw * Math.ceil(height / TILE) * 4).fill(-1);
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
        const t = (((y / TILE) | 0) * tw + ((x / TILE) | 0)) * 4;
        if (tiles[t] === -1 || x < (tiles[t] as number)) tiles[t] = x;
        if (x > (tiles[t + 1] as number)) tiles[t + 1] = x;
        if (tiles[t + 2] === -1) tiles[t + 2] = y;
        tiles[t + 3] = y;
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
  const box = { x: x0, y: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
  return {
    ratio: changed / (width * height || 1),
    pixels: changed,
    png: writePng({ width, height, data: out }),
    side: writePng({ width: wide, height, data: side }),
    sizes: [a.width, a.height, b.width, b.height],
    ...(changed ? { box, boxes: regions(tiles, tw), crop: crop(side, width, height, box) } : {}),
  };
}

/** The two at one scale: a shot taken with another --max-edge is the same picture, not a change. */
function alike(a: Rgba, b: Rgba): [Rgba, Rgba] {
  if (a.width === b.width && a.height === b.height) return [a, b];
  const [big, small] = a.width > b.width ? [a, b] : [b, a];
  if (Math.abs((big.height * small.width) / big.width - small.height) > 1) return [a, b];
  const less = shrunk(big, small.width, small.height);
  return big === a ? [less, b] : [a, less];
}

/** Each pixel the mean of those it covers. */
function shrunk(img: Rgba, width: number, height: number): Rgba {
  const data = new Uint8Array(width * height * 4);
  const [sx, sy] = [img.width / width, img.height / height];
  for (let y = 0; y < height; y++) {
    const [top, bottom] = [Math.floor(y * sy), Math.max(Math.floor(y * sy) + 1, Math.floor((y + 1) * sy))];
    for (let x = 0; x < width; x++) {
      const [left, right] = [Math.floor(x * sx), Math.max(Math.floor(x * sx) + 1, Math.floor((x + 1) * sx))];
      const sum = [0, 0, 0, 0];
      for (let j = top; j < Math.min(bottom, img.height); j++)
        for (let i = left; i < Math.min(right, img.width); i++)
          for (let k = 0; k < 4; k++)
            sum[k] = (sum[k] as number) + (img.data[(j * img.width + i) * 4 + k] as number);
      const n = (Math.min(bottom, img.height) - top) * (Math.min(right, img.width) - left);
      for (let k = 0; k < 4; k++) data[(y * width + x) * 4 + k] = (sum[k] as number) / n + 0.5;
    }
  }
  return { width, height, data };
}

/** Touching changed tiles joined into boxes, biggest first, at most `max`. */
function regions(tiles: Int32Array, tw: number, max = 8): Box[] {
  const seen = new Uint8Array(tiles.length / 4);
  const boxes: Box[] = [];
  for (let start = 0; start < seen.length; start++) {
    if (seen[start] || tiles[start * 4] === -1) continue;
    let [x0, y0, x1, y1] = [Infinity, Infinity, -1, -1];
    const todo = [start];
    seen[start] = 1;
    for (let n = todo.pop(); n !== undefined; n = todo.pop()) {
      const t = n * 4;
      x0 = Math.min(x0, tiles[t] as number);
      x1 = Math.max(x1, tiles[t + 1] as number);
      y0 = Math.min(y0, tiles[t + 2] as number);
      y1 = Math.max(y1, tiles[t + 3] as number);
      const [cx, cy] = [n % tw, Math.floor(n / tw)];
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const m = (cy + dy) * tw + cx + dx;
          if (cx + dx < 0 || cx + dx >= tw || m < 0 || m >= seen.length || seen[m]) continue;
          if (tiles[m * 4] === -1) continue;
          seen[m] = 1;
          todo.push(m);
        }
    }
    boxes.push({ x: x0, y: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 });
  }
  return boxes.sort((p, q) => q.width * q.height - p.width * p.height).slice(0, max);
}

/** The side-by-side picture cut to the changed box and a margin, in each of its three panels: a small picture to read. */
function crop(side: Uint8Array, width: number, height: number, box: Box): Uint8Array {
  const x = Math.max(0, box.x - MARGIN);
  const y = Math.max(0, box.y - MARGIN);
  const w = Math.min(width, box.x + box.width + MARGIN) - x;
  const h = Math.min(height, box.y + box.height + MARGIN) - y;
  const [wide, cut] = [width * 3 + GAP * 2, w * 3 + GAP * 2];
  const data = new Uint8Array(cut * h * 3).fill(160);
  for (let r = 0; r < h; r++)
    for (let p = 0; p < 3; p++) {
      const from = ((y + r) * wide + p * (width + GAP) + x) * 3;
      data.set(side.subarray(from, from + w * 3), (r * cut + p * (w + GAP)) * 3);
    }
  return writePng({ width: cut, height: h, data });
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
