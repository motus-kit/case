/** A BMP as simctl writes it: top row first, unless `flip`. Pixels are 0xRRGGBB. */
export function bmp(rows: number[][], flip = false): Uint8Array {
  const width = rows[0]?.length ?? 0;
  const out = new Uint8Array(54 + width * rows.length * 4);
  const v = new DataView(out.buffer);
  v.setUint16(0, 0x424d);
  v.setUint32(10, 54, true);
  v.setInt32(18, width, true);
  v.setInt32(22, flip ? rows.length : -rows.length, true);
  v.setUint16(28, 32, true);
  (flip ? rows.toReversed() : rows).flat().forEach((p, i) => {
    out.set([p & 255, (p >> 8) & 255, p >> 16, 255], 54 + i * 4);
  });
  return out;
}
