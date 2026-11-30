/** POST JSON over a unix socket, give back the body. `fetch` costs 5 ms to start; a bare socket costs 1. */
export async function postText(unix: string, body: object): Promise<string> {
  const data = Buffer.from(JSON.stringify(body));
  const head = `POST /rpc HTTP/1.1\r\nhost: localhost\r\ncontent-length: ${data.length}\r\n\r\n`;
  let rest = Buffer.concat([Buffer.from(head), data]);
  const chunks: Buffer[] = [];
  let [size, end] = [0, 0];
  const { promise, resolve, reject } = Promise.withResolvers<string>();
  // A socket takes what fits; `drain` says when there is room again.
  const push = (s: { write(b: Buffer): number }) => {
    if (rest.length) rest = rest.subarray(Math.max(0, s.write(rest)));
  };
  const socket = await Bun.connect({
    unix,
    socket: {
      open: push,
      drain: push,
      // The server keeps the connection open, so the length says where the reply ends.
      data(_, d) {
        chunks.push(Buffer.from(d));
        size += d.length;
        if (end && size < end) return;
        const got = Buffer.concat(chunks);
        const start = got.indexOf("\r\n\r\n") + 4;
        const length = /\r\ncontent-length: (\d+)/i.exec(got.toString("latin1", 0, start))?.[1];
        if (!length) return;
        end = start + Number(length);
        if (size >= end) resolve(got.toString("utf8", start, end));
      },
      close: () => reject(new Error("the server closed the connection; see casekit logs")),
      error: (_, e) => reject(e),
    },
  });
  try {
    return await promise;
  } finally {
    socket.end();
  }
}
