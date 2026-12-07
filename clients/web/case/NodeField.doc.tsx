import { doc } from "@motus-kit/case";
import { useLayoutEffect, useRef } from "react";
import { NodeField } from "../src/viewer/node";
import { fills } from "./fixtures";

/**
 * A slot's field in the props panel, and the editor it opens: on a wide screen under the field,
 * on a narrow one as a sheet. `open` and `error` press the field, and then Apply, as a reader would.
 */
function Field(p: { jsx?: string; none?: boolean; open?: boolean; error?: string }) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!p.open && !p.error) return;
    const at = box.current;
    if (!at) return;
    at.querySelector<HTMLElement>(".input.node")?.click();
    if (!p.error) return;
    // The editor opens on the next render: press Apply once it is there.
    const seen = new MutationObserver(() => {
      const apply = at.querySelector<HTMLElement>(".sheet .primary");
      if (!apply) return;
      seen.disconnect();
      apply.click();
    });
    seen.observe(at, { childList: true, subtree: true });
    return () => seen.disconnect();
  }, [p.open, p.error]);
  return (
    <div ref={box} className="fields" style={{ minHeight: p.open || p.error ? 340 : 0 }}>
      <div className="field">
        <span>footer</span>
        <NodeField
          name="footer"
          type="ReactNode"
          fills={p.none ? [] : fills}
          value={p.jsx ? { $jsx: p.jsx } : p.none ? null : undefined}
          editable
          apply={async () => {
            if (p.error) throw new Error(p.error);
          }}
        />
      </div>
    </div>
  );
}

export default doc(Field, {
  variants: {
    typed: { jsx: '<Button title="Invite" />' },
    none: { none: true },
    open: { open: true },
    error: { jsx: "<Button title=", error: "footer: Parse error" },
  },
  canvas: { width: 800 },
});
