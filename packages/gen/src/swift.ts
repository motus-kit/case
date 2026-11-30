import { contract } from "@motus-kit/case";
import { type Field, model, type Type, type TypeRef, upper } from "./model";

const PLAIN = {
  string: "String",
  number: "Double",
  int: "Int",
  bool: "Bool",
  json: "JSON",
  bin: "Data",
  void: "JSON",
};

const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

function type(r: TypeRef): string {
  if (r.kind === "array") return `[${type(r.of)}]`;
  if (r.kind === "record") return `[String: ${type(r.of)}]`;
  return r.kind === "named" ? r.name : PLAIN[r.name];
}

const KEYWORDS = ["protocol", "default", "case", "class", "extension", "in", "repeat"];
const safe = (name: string) => (KEYWORDS.includes(name) ? `\`${name}\`` : name);

const field = (f: Field) => `    var ${safe(f.name)}: ${type(f.type)}${f.optional ? "?" : ""}\n`;

function declare(d: Type): string {
  if (d.kind === "enum") {
    const cases = d.values.map((v) => {
      const name = lower(upper(v));
      return `    case ${safe(name)}${name === v ? "" : ` = "${v}"`}\n`;
    });
    return `  enum ${d.name}: String, Codable {\n${cases.join("")}  }\n`;
  }
  const fields = d.fields.map(field).join("");
  if (d.kind === "struct") return `  struct ${d.name}: Codable {\n${fields}  }\n`;
  const result = d.result ? `    typealias Result = ${type(d.result)}\n` : "";
  const method = `    static let method = "${d.method}"\n`;
  return `  struct ${d.name}: ${d.result ? "CaseCall" : "CaseNote"} {\n${result}${method}${fields}  }\n`;
}

export const swift = (): string =>
  `// Written by \`pnpm gen\` from packages/core/src/contract.ts. Do not edit.
import Foundation

enum CaseRPC {
  static let protocolVersion = ${contract.protocol}

${model().map(declare).join("\n")}}
`;
