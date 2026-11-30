import { expect, test } from "bun:test";
import { contract } from "@motus-kit/case";
import { generated } from ".";

const swift = generated()["clients/swift/Sources/CaseKit/CaseRPC.swift"] ?? "";

test("every method a client answers or calls is there, under its name", () => {
  const names = [...Object.keys(contract.client), "client.hello", "client.action", "client.log"];
  for (const name of names) expect(swift).toContain(`static let method = "${name}"`);
});

test("what Swift spells differently", () => {
  expect(swift).toContain("var `protocol`: Int");
  expect(swift).toContain("struct ClientHello: CaseCall {");
  expect(swift).toContain("typealias Result = RenderResult");
  expect(swift).toContain("var props: [String: JSON]?");
});
