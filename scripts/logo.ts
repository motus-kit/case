// The case mark: a component in a case. Draws the SVG and every PNG and ICO from one shape list.
// bun scripts/logo.ts  (writes assets/brand and the example apps' icons)
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { deflateSync } from "node:zlib";

const ROOT = join(import.meta.dir, "..");
type Box = { x: number; y: number; size: number; r: number; fill?: string; stroke?: [string, number] };

/** On a 64 grid. `full` drops the tile's corners, for icons the platform rounds itself. */
const shapes = (full: boolean): Box[] => [
  { x: 0, y: 0, size: 64, r: full ? 0 : 14, fill: "#18181a" },
  { x: 15, y: 15, size: 34, r: 9, stroke: ["#ffffff", 5] },
  { x: 25, y: 25, size: 14, r: 3.5, fill: "#7cc7ff" },
];

export function svg(full = false): string {
  const el = (b: Box) => {
    const paint = b.fill
      ? `fill="${b.fill}"`
      : `fill="none" stroke="${b.stroke?.[0]}" stroke-width="${b.stroke?.[1]}"`;
    return `<rect x="${b.x}" y="${b.y}" width="${b.size}" height="${b.size}" rx="${b.r}" ${paint}/>`;
  };
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><title>case</title>${shapes(full).map(el).join("")}</svg>\n`;
}

const rgb = (hex: string) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));

/** Signed distance from a point to a rounded square. */
function distance(b: Box, px: number, py: number): number {
  const h = b.size / 2;
  const qx = Math.abs(px - (b.x + h)) - (h - b.r);
  const qy = Math.abs(py - (b.y + h)) - (h - b.r);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - b.r;
}

/** RGBA pixels, edges smoothed over one pixel. */
function draw(px: number, full = false): Uint8Array {
  const out = new Uint8Array(px * px * 4);
  const unit = 64 / px;
  for (let y = 0; y < px; y++)
    for (let x = 0; x < px; x++) {
      const gx = (x + 0.5) * unit;
      const gy = (y + 0.5) * unit;
      let [r, g, b, a] = [0, 0, 0, 0];
      for (const s of shapes(full)) {
        const d = distance(s, gx, gy);
        const edge = s.stroke ? Math.abs(d) - s.stroke[1] / 2 : d;
        const cover = Math.min(1, Math.max(0, 0.5 - edge / unit));
        if (!cover) continue;
        const [sr = 0, sg = 0, sb = 0] = rgb(s.fill ?? s.stroke?.[0] ?? "#000000");
        const na = cover + a * (1 - cover);
        r = (sr * cover + r * a * (1 - cover)) / na;
        g = (sg * cover + g * a * (1 - cover)) / na;
        b = (sb * cover + b * a * (1 - cover)) / na;
        a = na;
      }
      out.set([r, g, b, a * 255].map(Math.round), (y * px + x) * 4);
    }
  return out;
}

const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function chunk(type: string, data: Uint8Array): Uint8Array {
  const body = new Uint8Array([...new TextEncoder().encode(type), ...data]);
  let c = 0xffffffff;
  for (const byte of body) c = (CRC[(c ^ byte) & 0xff] ?? 0) ^ (c >>> 8);
  const out = new Uint8Array(body.length + 8);
  const v = new DataView(out.buffer);
  v.setUint32(0, data.length);
  out.set(body, 4);
  v.setUint32(body.length + 4, (c ^ 0xffffffff) >>> 0);
  return out;
}

export function png(px: number, full = false): Uint8Array {
  const pixels = draw(px, full);
  const rows = new Uint8Array(px * (px * 4 + 1));
  for (let y = 0; y < px; y++) rows.set(pixels.subarray(y * px * 4, (y + 1) * px * 4), y * (px * 4 + 1) + 1);
  const head = new Uint8Array(13);
  const v = new DataView(head.buffer);
  v.setUint32(0, px);
  v.setUint32(4, px);
  head.set([8, 6, 0, 0, 0], 8);
  const parts = [
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", head),
    chunk("IDAT", deflateSync(rows)),
    chunk("IEND", new Uint8Array()),
  ];
  return new Uint8Array(parts.flatMap((p) => [...p]));
}

/** An ICO that holds PNGs, which every current browser and Windows read. */
export function ico(sizes: number[]): Uint8Array {
  const images = sizes.map((s) => png(s));
  const head = new DataView(new ArrayBuffer(6 + 16 * sizes.length));
  head.setUint16(2, 1, true);
  head.setUint16(4, sizes.length, true);
  let offset = head.byteLength;
  sizes.forEach((s, i) => {
    const at = 6 + 16 * i;
    head.setUint8(at, s % 256);
    head.setUint8(at + 1, s % 256);
    head.setUint16(at + 4, 1, true);
    head.setUint16(at + 6, 32, true);
    head.setUint32(at + 8, images[i]?.length ?? 0, true);
    head.setUint32(at + 12, offset, true);
    offset += images[i]?.length ?? 0;
  });
  return new Uint8Array([...new Uint8Array(head.buffer), ...images.flatMap((p) => [...p])]);
}

if (import.meta.main) {
  const put = (path: string, data: string | Uint8Array) => {
    mkdirSync(dirname(join(ROOT, path)), { recursive: true });
    writeFileSync(join(ROOT, path), data);
    console.log(path);
  };
  put("assets/brand/logo.svg", svg());
  put(
    "clients/web/src/viewer/logo.ts",
    `// Made by scripts/logo.ts.\nexport const LOGO = ${JSON.stringify(svg().trim())};\n`,
  );
  put("assets/brand/favicon.ico", ico([16, 32, 48]));
  put("assets/brand/icon-512.png", png(512));
  put("assets/brand/icon-1024.png", png(1024, true));
  put("examples/expo/assets/icon.png", png(1024, true));
  const android = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
  for (const [d, s] of Object.entries(android))
    put(`examples/compose/app/src/main/res/mipmap-${d}/ic_launcher.png`, png(s));
}
