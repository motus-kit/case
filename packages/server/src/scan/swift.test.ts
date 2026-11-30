import { expect, test } from "bun:test";
import { lex } from "./lex";
import type { FindEnum, Scanned } from "./parse";
import { scan as read } from "./scan";
import { swift } from "./swift";

const scan = (text: string, find?: FindEnum): Scanned => read(text, swift, find);

const doc = (props: string, rest = "") =>
  `import CaseKit\nstruct ButtonDoc: CaseDoc {\n  struct Props: Codable {\n${props}\n  }\n${rest}\n  func body(_ p: Props) -> some View { Text("\\(p.title) \\(f("a)"))") }\n}`;
const props = (text: string, rest?: string) => scan(doc(text, rest)).props;
const error = (text: string, rest?: string) => {
  try {
    scan(doc(text, rest));
    return "ok";
  } catch (e) {
    return `${(e as Error).message} :${(e as { line?: number }).line}`;
  }
};

test("values, and the types Swift infers from them", () => {
  const r = scan(
    doc(`
    /// The label.
    /// Two lines.
    var title = "Save \\"it\\" \\u{1F600}"; var count = -1_000
    var ratio: CGFloat = 1.5
    var on = true
    var note: String?
    var tags = ["a", "b"] // one
    `),
  );
  expect(r.props).toEqual({
    title: 'Save "it" 😀',
    count: -1000,
    ratio: 1.5,
    on: true,
    note: null,
    tags: ["a", "b"],
  });
  expect(r.types.map((t) => [t.name, t.type, t.optional, t.accepts?.join()])).toEqual([
    ["title", "String", false, "string"],
    ["count", "Int", false, "number"],
    ["ratio", "CGFloat", false, "number"],
    ["on", "Bool", false, "boolean"],
    ["note", "String", true, "string,null"],
    ["tags", "[String]", false, "array"],
  ]);
  expect(r.types[0]?.description).toBe("The label.\nTwo lines.");
});

test("enums, nested structs, dictionaries, raw and multi-line strings", () => {
  expect(
    props(
      `enum Tone: String, Codable { case quiet, loud = "LOUD" }
       struct Item: Codable { var name: String; var tone: Tone = .quiet; let note: String? }
       var tone = Tone.loud
       var other: Tone? = .quiet
       var item = Item(name: "a", note: nil)
       var items: [Item] = [.init(name: "b", tone: .loud, note: "n")]
       var map: [String: Int] = ["a": 1]
       var none: [String: Int] = [:]
       var raw = #"a\\n"b"#
       var long = """
         one
           two
         """`,
    ),
  ).toEqual({
    tone: "LOUD",
    other: "quiet",
    item: { name: "a", tone: "quiet", note: null },
    items: [{ name: "b", tone: "LOUD", note: "n" }],
    map: { a: 1 },
    none: {},
    raw: 'a\\n"b',
    long: "one\n  two",
  });
});

test("id, variants, deprecation, attributes, computed properties", () => {
  const r = scan(
    doc(
      `public var title = "a"
       @available(*, deprecated, message: "Use title") var label: String? = nil
       /* var no = 1 /* nested */ */ var long: Bool { title.count > 9 }`,
      `@State private var f: (Int) -> Void = { _ in }
       static let id = "button"
       static let variants: [String: Props] = ["big": .init(title: "Big"), "old": Props(label: "x")]`,
    ),
  );
  expect(r.id).toBe("button");
  expect(r.variants).toEqual({ big: { title: "Big" }, old: { label: "x" } });
  expect(r.types.map((t) => [t.name, t.deprecated])).toEqual([
    ["title", undefined],
    ["label", "Use title"],
  ]);
});

test("enums from other files", () => {
  const find: FindEnum = (n) =>
    n === "Style" ? lex(`extension B { enum Style: String { case a = "A" } }`, "swift") : undefined;
  const r = scan(doc("var s: B.Style = .a\n var t: Far = .b"), find);
  expect(r.props).toEqual({ s: "A", t: "b" });
  expect(r.types.map((t) => t.accepts)).toEqual([['"A"'], undefined]);
});

test("what is not data is an error, with its line", () => {
  expect(error("var a: Int")).toBe("a needs a default :4");
  expect(error("let a = 1")).toBe("let a = … is never decoded; use var :4");
  expect(error("var t = 1\nvar a = make()")).toBe("make is not a struct in this file :5");
  expect(error('var a = "x\\(1)"')).toBe("x\\(1) is not a literal case can read :4");
  expect(error("var a = 1 + 2")).toBe("a is not a literal :4");
  expect(error("var a = []")).toBe("give a a type :4");
  expect(error("var a = 1, b = 2")).toBe("one property per var :4");
  expect(error("var a: Double = .infinity")).toBe("Double.infinity is not a literal :4");
  expect(error("enum E: Int { case a }\nvar a: E = .a")).toBe("enum E must be a String enum :5");
  expect(error("enum E: String { case a }\nvar a: E = .b")).toBe("E has no case b :5");
  expect(error("var a = 1\ninit() {}")).toBe("Props must not have an init; case writes it as data :5");
  expect(error("var a = 1", "static var id: String { x }")).toBe("write static let id = … :6");
  expect(error("var a = 1", `static let variants: [String: Props] = ["x": .init(b: 1)]`)).toBe(
    "Props has no b :6",
  );
});

test("values and variants need no rebuild, types and code do", () => {
  const one = scan(doc(`var a = "x"`, `static let variants: [String: Props] = [:]`));
  const value = scan(
    doc(`/// why\nvar a = "y"`, `static let variants: [String: Props] = ["b": .init(a: "z")]`),
  );
  const type = scan(doc(`var a: String? = "x"`, `static let variants: [String: Props] = [:]`));
  const code = scan(doc(`var a = "x"`, `static let variants: [String: Props] = [:]; func f() {}`));
  expect([value.schema, value.code]).toEqual([one.schema, one.code]);
  expect(type.schema).not.toBe(one.schema);
  expect(code.schema).toBe(one.schema);
  expect(code.code).not.toBe(one.code);
});
