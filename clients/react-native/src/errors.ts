import type { Infer, RenderError } from "@motus-kit/case";

type Failure = Infer<typeof RenderError>;
type Frame = { file: string; lineNumber: number; column: number; methodName: string };

const LINE = /^\s*at (?:(.*?) \()?(https?:\/\/.*):(\d+):(\d+)\)?$/;

function frames(stack: string): Frame[] {
  return stack.split("\n").flatMap((l) => {
    const m = LINE.exec(l);
    return m
      ? [{ methodName: m[1] ?? "", file: m[2] ?? "", lineNumber: Number(m[3]), column: Number(m[4]) }]
      : [];
  });
}

/** Metro knows where bundled lines came from. Without it the stack stays as it is. */
async function mapped(stack: string | undefined): Promise<string | undefined> {
  const raw = frames(stack ?? "");
  const origin = /^https?:\/\/[^/]+/.exec(raw[0]?.file ?? "")?.[0];
  if (!origin) return stack;
  try {
    const r = await fetch(`${origin}/symbolicate`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ stack: raw }),
    });
    const { stack: out } = (await r.json()) as { stack: Frame[] };
    return out.map((f) => `    at ${f.methodName} (${f.file}:${f.lineNumber}:${f.column})`).join("\n");
  } catch {
    return stack;
  }
}

export async function explain(e: Error, componentStack?: string): Promise<Failure> {
  const message = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
  const [stack, where] = await Promise.all([mapped(e?.stack), mapped(componentStack)]);
  return { message, ...(stack ? { stack } : {}), ...(where ? { componentStack: where } : {}) };
}
