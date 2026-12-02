// A native shot's pixels: from the app itself, or from the screen of its device.
import { type ClientMethods, Code, type Result, RpcError } from "@motus-kit/case";
import { type Job, PAD, RENDER_MS } from "./capture";
import { readPng } from "./compare";
import type { Devices } from "./devices";
import { type Bitmap, clip, crop, writePng } from "./image";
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
    const png = await app.client
      .call("snapshot", { rect: padded(r.rect), maxEdge: job.maxEdge }, RENDER_MS)
      .catch((e: RpcError) => e);
    if (!(png instanceof Error)) return () => fit(png, job.maxEdge);
    // React Native, and old Android, can't take their own picture.
    if (png.code !== Code.unknownMethod) throw png;
    if (job.capture) throw new RpcError(Code.capture, "this app can't take its own picture");
  }
  const bmp = await devices.screen(app.info.device ?? "");
  return () => cut(bmp, r, job.maxEdge);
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

/** A client's picture, no edge longer than `maxEdge`: React Native's view-shot can't be told. */
export function fit(png: Uint8Array, maxEdge: number): Uint8Array {
  const v = new DataView(png.buffer, png.byteOffset, png.byteLength);
  if (png.length < 24 || Math.max(v.getUint32(16), v.getUint32(20)) <= maxEdge) return png;
  const { width, height, data } = readPng(png);
  const bitmap: Bitmap = { width, height, data, row: (y) => y * width * 4, order: [0, 1, 2] };
  return writePng(crop(bitmap, { x: 0, y: 0, width, height }, maxEdge));
}
