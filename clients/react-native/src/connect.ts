import { contract, type Handlers, Peer, type ServerMethods } from "@motus-kit/case";
import { ran } from "./ran";

export type Remote = Peer<ServerMethods, typeof contract.client>;

/** `url` is read again on each try: a server started elsewhere, say the repo's root, rewrites the registry. */
export function connect(
  url: () => string,
  handlers: Handlers<typeof contract.client, undefined>,
  onOpen: (peer: Remote) => void,
): () => void {
  let delay = 100;
  let over = false;
  let ws: WebSocket;
  let timer: ReturnType<typeof setTimeout>;
  const open = () => {
    const mine = new WebSocket(`${url().replace(/^http/, "ws")}/rpc`);
    ws = mine;
    mine.binaryType = "arraybuffer";
    const peer: Remote = new Peer(contract.client, handlers, undefined, (data) => {
      if (mine.readyState === WebSocket.OPEN) mine.send(data as string);
    });
    mine.onmessage = (e: MessageEvent<string | ArrayBuffer>) =>
      peer.receive(typeof e.data === "string" ? e.data : new Uint8Array(e.data));
    mine.onopen = async () => {
      delay = 100;
      await ran.quiet();
      ran.onQuiet((files) => peer.notify("client.reloaded", { rev: "", files }));
      const { protocol } = contract;
      const me = { target: "react-native", role: "capture", rev: "", protocol, files: ran.all() } as const;
      await peer.call("client.hello", me).then(
        () => onOpen(peer),
        () => mine.close(),
      );
    };
    mine.onclose = () => {
      peer.close();
      if (over) return;
      timer = setTimeout(open, delay);
      delay = Math.min(delay * 2, 2000);
    };
  };
  open();
  return () => {
    over = true;
    clearTimeout(timer);
    ws.close();
  };
}
