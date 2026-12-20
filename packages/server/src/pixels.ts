// A native shot's pixels: from the app itself, or from the screen of its device.
import { type ClientMethods, Code, type Result, RpcError } from "@motus-kit/case";
import { type Job, PAD, RENDER_MS } from "./capture";
import { readPng } from "./compare";
import type { Devices } from "./devices";
import { type Bitmap, clip, crop, shrink, writePng } from "./image";
import type { Client } from "./pool";

type Rendered = Result<ClientMethods["render"]>;
/** Takes the picture. What it gives back encodes it, which needs no device. */
export type Picture = () => Uint8Array;

export async function picture(
  devices: Devices,
  app: { client: Client; info: { device?: string } },
  job: Job,
  r: Rendered,
): Promise<Picture> {
  if (job.capture !== "device") {
    const png = await tiles(app.client, padded(r.rect), r.scale, job.maxEdge).catch((e: RpcError) => e);
    if (!(png instanceof Error)) return () => fit(png, job.maxEdge);
    // React Native, and old Android, can't take their own picture.
    if (png.code !== Code.unknownMethod) throw png;
    if (job.capture) throw new RpcError(Code.capture, "this app can't take its own picture");
  }
  const bmp = await devices.screen(app.info.device ?? "");
  return () => cut(bmp, r, job.maxEdge);
}

/** The most pixels high one picture is taken in: past 8192 a device's renderer gives up. */
export const TILE = 4096;

/** The app's own picture, in tiles of TILE pixels high stitched top to bottom when it is taller. */
async function tiles(client: Client, rect: Rendered["rect"], scale: number, maxEdge: number) {
  const step = Math.floor(TILE / (scale || 1));
  if (rect.height <= step * 2) return client.call("snapshot", { rect, maxEdge }, RENDER_MS);
  const parts: Uint8Array[] = [];
  for (let y = 0; y < rect.height; y += step) {
    const tile = { ...rect, y: rect.y + y, height: Math.min(step, rect.height - y) };
    parts.push(await client.call("snapshot", { rect: tile, maxEdge }, RENDER_MS));
  }
  return stitch(parts);
}

/** Pictures one above the next, at the first one's width. */
export function stitch(pngs: Uint8Array[]): Uint8Array {
  const all = pngs.map(readPng);
  const width = all[0]?.width ?? 0;
  const height = all.reduce((n, p) => n + p.height, 0);
  const data = new Uint8Array(width * height * 3);
  let at = 0;
  for (const p of all)
    for (let y = 0; y < p.height; y++)
      for (let x = 0; x < width; x++, at += 3) {
        const i = (y * p.width + Math.min(x, p.width - 1)) * 4;
        data[at] = p.data[i] as number;
        data[at + 1] = p.data[i + 1] as number;
        data[at + 2] = p.data[i + 2] as number;
      }
  return writePng({ width, height, data });
}

const padded = (r: Rendered["rect"]) => ({
  x: r.x - PAD,
  y: r.y - PAD,
  width: r.width + 2 * PAD,
  height: r.height + 2 * PAD,
});

function cut(bmp: Bitmap, { rect, scale }: Rendered, maxEdge: number): Uint8Array {
  const p = padded(rect);
  const box = { x: p.x * scale, y: p.y * scale, width: p.width * scale, height: p.height * scale };
  const on = clip(box, bmp.width, bmp.height);
  if (!on.width || !on.height) throw new RpcError(Code.capture, "rendered off the screen");
  return writePng(crop(bmp, on, maxEdge));
}

/** A client's picture, shrunk by `shrink`: React Native's view-shot can't be told. */
export function fit(png: Uint8Array, maxEdge: number): Uint8Array {
  const v = new DataView(png.buffer, png.byteOffset, png.byteLength);
  if (png.length < 24 || shrink(v.getUint32(16), v.getUint32(20), maxEdge) === 1) return png;
  const { width, height, data } = readPng(png);
  const bitmap: Bitmap = { width, height, data, row: (y) => y * width * 4, order: [0, 1, 2] };
  return writePng(crop(bitmap, { x: 0, y: 0, width, height }, maxEdge));
}
