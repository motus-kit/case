// Who a call came from, as handlers see it.
import type { ClientInfo } from "./native";
import type { Client } from "./pool";
import type { ShotData } from "./shots";

export type Conn = { peer?: Client; info?: ClientInfo; saved?: number; port?: number };
/** `signal` aborts when the caller goes away, like a CLI stopped with ctrl-c. */
export type Ctx = {
  conn?: Conn;
  req: string;
  onShot?: (s: ShotData, req: string) => void;
  quiet?: boolean;
  signal?: AbortSignal;
};
