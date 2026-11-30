import { contract } from "@motus-kit/case";
import { type Field, model, type Type, type TypeRef, upper } from "./model";

const PLAIN = {
  string: ["String", "string()"],
  number: ["Double", "number()"],
  int: ["Int", "int()"],
  bool: ["Boolean", "bool()"],
  json: ["Any?", "value"],
  bin: ["ByteArray", "bytes()"],
  void: ["Any?", "value"],
} as const;

function type(r: TypeRef): string {
  if (r.kind === "array") return `List<${type(r.of)}>`;
  if (r.kind === "record") return `Map<String, ${type(r.of)}>`;
  return r.kind === "named" ? r.name : PLAIN[r.name][0];
}

/** How a node `n` of JSON becomes the type. */
function read(r: TypeRef, n: string): string {
  if (r.kind === "array") return `${n}.list { ${read(r.of, "it")} }`;
  if (r.kind === "record") return `${n}.record { ${read(r.of, "it")} }`;
  return r.kind === "named" ? `${r.name}.read(${n})` : `${n}.${PLAIN[r.name][1]}`;
}

const param = (f: Field) => `    val ${f.name}: ${type(f.type)}${f.optional ? "? = null" : ""},\n`;

const taken = (f: Field) =>
  f.optional
    ? `n.optional("${f.name}")?.let { ${read(f.type, "it")} }`
    : read(f.type, `n.field("${f.name}")`);

function declare(d: Type): string {
  if (d.kind === "enum") {
    const cases = d.values.map((v) => `    ${upper(v)}("${v}"),\n`).join("");
    return `  enum class ${d.name}(override val json: String) : Writable {
${cases}    ;

    companion object {
      fun read(n: Node): ${d.name} = n.choice(entries) { it.json }
    }
  }
`;
  }
  const kind = d.kind === "struct" ? "Writable" : d.result ? `Call<${type(d.result)}>` : "Note";
  const method = d.kind === "struct" ? "" : `    override val method get() = METHOD\n`;
  const result = d.kind === "call" && d.result;
  const answer = result ? `    override fun answer(n: Node): ${type(result)} = ${read(result, "n")}\n` : "";
  const json = `    override val json
      get() = fields(${d.fields.map((f) => `"${f.name}" to ${f.name}`).join(", ")})\n`;
  const name = d.kind === "struct" ? "" : `      const val METHOD = "${d.method}"\n\n`;
  return `  data class ${d.name}(
${d.fields.map(param).join("")}  ) : ${kind} {
${method}${json}${answer}
    companion object {
${name}      fun read(n: Node) =
        ${d.name}(
${d.fields.map((f) => `          ${f.name} = ${taken(f)},\n`).join("")}        )
    }
  }
`;
}

export const kotlin = (): string =>
  `// Written by \`pnpm gen\` from packages/core/src/contract.ts. Do not edit.
package com.motuskit.casekit

internal object CaseRPC {
  const val PROTOCOL = ${contract.protocol}

${model().map(declare).join("\n")}}
`;
