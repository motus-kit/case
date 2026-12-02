import { expect, test } from "bun:test";
import { bytes, viewShot } from "./snapshot";

test("base64 from view-shot is the PNG's bytes", () => {
  expect([...bytes(Buffer.from([137, 80, 0, 255]).toString("base64"))]).toEqual([137, 80, 0, 255]);
});

test("an app without view-shot takes no picture of its own", () => {
  expect(viewShot()).toBeUndefined();
});
