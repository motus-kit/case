import { expect, test } from "bun:test";
import { kotlin } from "./kotlin";
import { lex } from "./lex";
import type { FindEnum } from "./parse";
import { scan } from "./scan";

const doc = (props: string, rest = "") =>
  `package a.b
import com.motuskit.casekit.CaseDoc

/** Shows a button. */
@CaseDoc
internal object ButtonDoc : Base<Int>("x"), Other {
  data class Props(
${props}
  ) { enum class Near { A, B } }
${rest}
  @Composable fun Render(p: Props) { Button(onClick = { caseAction("a)") }) { Text("\${p.title} \${f("}")}") } }
}`;
const read = (text: string, rest?: string, find?: FindEnum) => scan(doc(text, rest), kotlin, find);
const props = (text: string, rest?: string) => read(text, rest).props;
const error = (text: string, rest?: string) => {
  try {
    read(text, rest);
    return "ok";
  } catch (e) {
    return `${(e as Error).message} :${(e as { line?: number }).line}`;
  }
};

test("values and their types", () => {
  const r = read(`
    /** The label. */
    @Stable val title: String = "Save \\"it\\" \\u0041 \\$5",
    val count: Int = -1_000, // one
    // two
    val ratio: Float = 1.5f, val big: Long = 2L, val mask: Int = 0xFF,
    val letter: Char = '"',
    val on: Boolean = true,
    val note: String? = null,
    val tags: List<String> = listOf("a", "b"),
    val none: List<String> = emptyList<String>(),
    val map: Map<String, List<Int>> = mapOf<String, List<Int>>("a" to listOf(1)),
    val raw: String = """a\\n"b"""",
  `);
  expect(r.props).toEqual({
    title: 'Save "it" A $5',
    count: -1000,
    ratio: 1.5,
    big: 2,
    mask: 255,
    letter: '"',
    on: true,
    note: null,
    tags: ["a", "b"],
    none: [],
    map: { a: [1] },
    raw: 'a\\n"b"',
  });
  expect(r.types.map((t) => [t.name, t.type, t.optional, t.accepts?.join()])).toEqual([
    ["title", "String", false, "string"],
    ["count", "Int", false, "number"],
    ["ratio", "Float", false, "number"],
    ["big", "Long", false, "number"],
    ["mask", "Int", false, "number"],
    ["letter", "Char", false, "string"],
    ["on", "Boolean", false, "boolean"],
    ["note", "String", true, "string,null"],
    ["tags", "List<String>", false, "array"],
    ["none", "List<String>", false, "array"],
    ["map", "Map<String, List<Int>>", false, "object"],
    ["raw", "String", false, "string"],
  ]);
  expect(r.types[0]?.description).toBe("The label.");
});

test("enums and nested data classes", () => {
  const r = read(
    `val tone: Tone = Tone.Quiet, val other: ButtonDoc.Tone? = ButtonDoc.Tone.VERY_LOUD, val near: Near = Near.B,
     val bare: Tone = Quiet,
     val item: Item = Item("a", tone = Tone.Quiet), val items: List<Item> = listOf(Item(name = "b", note = "n"))`,
    `enum class Tone(val n: Int) { @Old Quiet(1), /** Loud. */ VERY_LOUD(2) { override fun f() = 1 }; fun g() = 2 }
     data class Item(val name: String, val tone: Tone = Tone.VERY_LOUD, val note: String? = null)`,
  );
  expect(r.props).toEqual({
    tone: "quiet",
    other: "veryLoud",
    near: "b",
    bare: "quiet",
    item: { name: "a", tone: "quiet", note: null },
    items: [{ name: "b", tone: "veryLoud", note: "n" }],
  });
  expect(r.types[0]?.type).toBe('"quiet" | "veryLoud"');
});

test("id, variants, deprecation", () => {
  const r = read(
    `val title: String = "a", @Deprecated("Use title") val label: String? = null`,
    `const val id = "button"
     val variants: Map<String, Props> = mapOf("big" to Props("Big"), "old" to ButtonDoc.Props(label = "x"),)
     private val f = object : Runnable { override fun run() {} }
     val other = listOf(1).map { it::class }`,
  );
  expect(r.id).toBe("button");
  expect(r.variants).toEqual({ big: { title: "Big" }, old: { label: "x" } });
  expect(r.types.map((t) => t.deprecated)).toEqual([undefined, "Use title"]);
});

test("enums from other files", () => {
  const find: FindEnum = (n) =>
    n === "Style" ? lex(`object B { enum class Style { PRIMARY } }`, "kotlin") : undefined;
  const r = read("val s: B.Style = B.Style.PRIMARY, val t: Far = Far.NearBy", "", find);
  expect(r.props).toEqual({ s: "primary", t: "nearBy" });
  expect(r.types.map((t) => t.accepts)).toEqual([['"primary"'], undefined]);
});

test("what is not data is an error, with its line", () => {
  expect(error("val a: Int")).toBe("a needs a default :8");
  expect(error("val a: Int?")).toBe("a needs a default :8");
  expect(error("val t: Int = 1,\nval a: Int = make()")).toBe("make is not a data class in this file :9");
  expect(error('val a: String = "x$b"')).toBe("x$b is not a literal case can read :8");
  expect(error("val a: Int = 1 + 2")).toBe("a is not a literal :8");
  expect(error("val a: Float = Float.NaN")).toBe("Float.NaN is not a literal :8");
  expect(error("val a: () -> Unit = {}")).toBe("not a type case can read :8");
  expect(error("val a: Int = 1", "val id = x")).toBe("id must be a plain string :10");
  expect(error("val a: Int = 1", "val id get() = x")).toBe("write val id = … :10");
  expect(error("val a: Int = 1", `val variants = mapOf("x" to Props(b = 1))`)).toBe("Props has no b :10");
  expect(error("val a: Int = 1", `val variants = mapOf("x" to Props(a = 2)) + more`)).toBe(
    "variants must be one literal :10",
  );
  expect(error("val a: Int = 1", "val variants = make()")).toBe("variants must be one literal :10");
  expect(() => scan("object A", kotlin)).toThrow("no @CaseDoc object");
});

test("values and variants need no rebuild, types and code do", () => {
  const one = read(`val a: String = "x"`, "val variants = emptyMap<String, Props>()");
  const value = read(`/** why */ val a: String = "y"`, `val variants = mapOf("b" to Props(a = "z"))`);
  const type = read(`val a: String? = "x"`, "val variants = emptyMap<String, Props>()");
  const code = read(`val a: String = "x"`, "val variants = emptyMap<String, Props>(); fun f() {}");
  expect([value.schema, value.code]).toEqual([one.schema, one.code]);
  expect(type.schema).not.toBe(one.schema);
  expect(code.schema).toBe(one.schema);
  expect(code.code).not.toBe(one.code);
});
