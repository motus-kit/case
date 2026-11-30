import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expectGolden } from "../../../scripts/golden";
import { type ClientMethods, contract, type ServerMethods } from "./contract";
import { dispatch, type Handlers, Peer, type Wire } from "./peer";

const DIR = join(import.meta.dir, "../../../fixtures/rpc");
const PNG = new Uint8Array([137, 80, 78, 71]);

const clientHandlers: Handlers<ClientMethods, undefined> = {
  render: ({ ref }) => {
    if (ref.id === "Boom") throw new Error("boom");
    return { rect: { x: 0, y: 0, width: 1, height: 1 }, scale: 2, rev: "1", settle: 3 };
  },
  snapshot: () => PNG,
};

function pair() {
  let client: Peer<ServerMethods, ClientMethods>;
  const server = new Peer<ClientMethods, ServerMethods>(
    contract.server,
    { "props.set": ({ props }) => props ?? {} },
    undefined,
    (d: Wire) => void client.receive(d),
  );
  client = new Peer(contract.client, clientHandlers, undefined, (d) => void server.receive(d));
  return { server, client };
}

test("calls go both ways on one connection", async () => {
  const { server, client } = pair();
  expect(await client.call("props.set", { ref: { id: "B" }, props: { a: 1 } })).toEqual({ a: 1 });
  expect((await server.call("render", { ref: { id: "B" } })).scale).toBe(2);
});

test("binary results arrive as bytes", async () => {
  const { server } = pair();
  const rect = { x: 0, y: 0, width: 1, height: 1 };
  expect(await server.call("snapshot", { rect, maxEdge: 10 })).toEqual(PNG);
});

test("errors carry code and message; bad params name the field", async () => {
  const { server, client } = pair();
  expect(server.call("render", { ref: { id: "Boom" } })).rejects.toMatchObject({ message: "boom" });
  expect(client.call("props.set", { ref: { id: 1 as never } })).rejects.toMatchObject({
    code: -32602,
    message: "props.set ref.id: expected string",
  });
});

test("a call times out, and close rejects what is pending", async () => {
  const peer = new Peer<ClientMethods, object>({}, {}, undefined, () => {});
  expect(peer.call("render", { ref: { id: "B" } }, 5)).rejects.toMatchObject({ code: -32003 });
  const p = peer.call("render", { ref: { id: "B" } });
  peer.close();
  expect(p).rejects.toMatchObject({ code: -32001 });
});

test("prototype keys are not methods", async () => {
  const r = await dispatch({}, {}, { id: 1, method: "toString" }, undefined);
  expect(r?.error).toMatchObject({ code: -32601 });
});

// Every Peer, in every language, must give these replies to these messages.
test("rpc fixtures round-trip", async () => {
  const out: string[] = [];
  for (const file of readdirSync(DIR).sort()) {
    const { side, message } = JSON.parse(readFileSync(join(DIR, file), "utf8"));
    const methods = side === "server" ? contract.server : contract.client;
    const sent: string[] = [];
    const echo = new Proxy({}, { get: () => () => ({ ok: true }) });
    const peer = new Peer(methods, echo, undefined, (d) =>
      sent.push(typeof d === "string" ? d : `bin ${d.length}`),
    );
    await peer.receive(JSON.stringify(message));
    out.push(`${file} → ${sent.join(" ") || "-"}`);
  }
  expectGolden(import.meta.dir, "fixtures", `${out.join("\n")}\n`);
});
