import { expect, test } from "bun:test";
import { rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { postText } from "./http";

let n = 0;
const socket = () => join(tmpdir(), `case-http-${process.pid}-${n++}.sock`);

test("bodies larger than the socket buffer, with text split between chunks", async () => {
  const unix = socket();
  // A late reply on a kept connection, as from a shot.
  const fetch = async (req: Request) => {
    const body = await req.json();
    await Bun.sleep(20);
    return Response.json(body);
  };
  const server = Bun.serve({ unix, fetch });
  const body = { text: "é漢🙂".repeat(200_000) };
  expect(JSON.parse(await postText(unix, body))).toEqual(body);
  await server.stop(true);
});

test("a server that hangs up or is gone is an error", async () => {
  const unix = socket();
  for (const reply of ["", "HTTP/1.1 200 OK\r\ncontent-length: 9\r\n\r\n{}"]) {
    const server = Bun.listen({ unix, socket: { data: (s) => void s.end(reply) } });
    await expect(postText(unix, {})).rejects.toThrow("closed the connection");
    server.stop(true);
    rmSync(unix, { force: true });
  }
  await expect(postText(unix, {})).rejects.toThrow();
});
