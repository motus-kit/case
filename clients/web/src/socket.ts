import { contract, type Handlers, Peer, type ServerMethods } from "@motus-kit/case";

export type Remote = Peer<ServerMethods, typeof contract.client>;
type Role = "capture" | "viewer";

/** Connects, says hello, reconnects with backoff. */
export function connect(
  role: Role,
  handlers: Handlers<typeof contract.client, undefined>,
  on: {
    open(peer: Remote, hello: { id: string; rev: string }): void;
    close?(): void;
    rev(): Promise<string>;
  },
  device?: string,
): void {
  let delay = 100;
  let ws: WebSocket;
  // A page kept for the back button must not stay connected. Its timers stop, so it reconnects when shown again.
  addEventListener("pagehide", () => ws.close());
  const open = () => {
    ws = new WebSocket(`ws://${location.host}/rpc`);
    ws.binaryType = "arraybuffer";
    const mine = ws;
    const peer: Remote = new Peer(contract.client, handlers, undefined, (data) => {
      if (mine.readyState === WebSocket.OPEN) mine.send(data as string);
    });
    ws.onmessage = (e: MessageEvent<string | ArrayBuffer>) =>
      peer.receive(typeof e.data === "string" ? e.data : new Uint8Array(e.data));
    ws.onopen = async () => {
      delay = 100;
      const params = { target: "web" as const, role, rev: await on.rev(), protocol: contract.protocol };
      on.open(peer, await peer.call("client.hello", { ...params, ...(device ? { device } : {}) }));
    };
    ws.onclose = () => {
      peer.close();
      on.close?.();
      setTimeout(open, delay);
      delay = Math.min(delay * 2, 2000);
    };
  };
  open();
}
