// JSX typed in the viewer, compiled here so the host only has to run it.
import { Code, type Json, RpcError } from "@motus-kit/case";

const transpiler = new Bun.Transpiler({
  loader: "tsx",
  tsconfig: { compilerOptions: { jsx: "react", jsxFactory: "h", jsxFragmentFactory: "F" } },
});
const HEAD = "export default (";

/** `{ $jsx }` gains `$js`: one expression calling `h` and `F`. Throws what is wrong with the JSX. */
export function compile(name: string, v: Json): Json {
  if (!v || typeof v !== "object" || Array.isArray(v) || typeof v.$jsx !== "string") return v;
  try {
    const js = transpiler.transformSync(`${HEAD}${v.$jsx}\n);`).trim();
    return { $jsx: v.$jsx, $js: js.replace(/^export default /, "").replace(/;$/, "") };
  } catch (e) {
    const { message = String(e), position } = e as { message?: string; position?: { line: number } };
    // The line after the typed ones is the wrapper's: what is wrong there is that the JSX ended too soon.
    const lines = v.$jsx.split("\n").length;
    const where = !position ? "" : position.line > lines ? " at the end" : ` on line ${position.line}`;
    throw new RpcError(Code.invalidParams, `${name}: ${message}${where}`);
  }
}
