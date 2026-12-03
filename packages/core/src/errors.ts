import type { Json } from "./t";

/** Error codes on the wire. Documented in docs/design/plan.md, Interface. */
export const Code = {
  parse: -32700,
  invalidRequest: -32600,
  unknownMethod: -32601,
  invalidParams: -32602,
  internal: -32603,
  noClient: -32001,
  noDoc: -32002,
  renderTimeout: -32003,
  protocol: -32004,
  notFresh: -32005,
  staleSchema: -32006,
  renderThrew: -32007,
  ambiguous: -32008,
  capture: -32009,
  /** The caller went away, so what hadn't started was dropped. */
  cancelled: -32010,
} as const;

export class RpcError extends Error {
  constructor(
    readonly code: number,
    message: string,
    readonly data?: Json,
  ) {
    super(message);
  }
}
