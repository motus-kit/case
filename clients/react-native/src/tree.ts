// What rendered, as text, in the lines every client writes: `role "name" [flags] x,y wxh`, indented
// by nesting. It reads the host tree through the DOM node APIs React Native has had since 0.82;
// an older app sends no tree.
type Box = { x: number; y: number; width: number; height: number };
export type Host = {
  nodeType?: number;
  nodeName?: string;
  textContent?: string | null;
  childNodes?: ArrayLike<Host>;
  getBoundingClientRect?(): Box;
  __internalInstanceHandle?: { memoizedProps?: Record<string, unknown> } | null;
};

const ROLES: Record<string, string> = {
  header: "heading",
  imagebutton: "button",
  adjustable: "slider",
  togglebutton: "button",
};

const roleOf = (p: Record<string, unknown>, kind: string): string | undefined => {
  const r = (p.role ?? p.accessibilityRole) as string | undefined;
  if (r === "none" || r === "text") return undefined;
  if (r) return ROLES[r] ?? r;
  if (/Image/.test(kind)) return "image";
  if (/TextInput|EditText/.test(kind)) return "textbox";
  if (/Switch/.test(kind)) return "switch";
  return undefined;
};

export function tree(root: Host): string | undefined {
  if (!root.childNodes || !root.getBoundingClientRect) return undefined;
  const o = root.getBoundingClientRect();
  const at = (n: Host) => {
    const r = n.getBoundingClientRect?.() ?? { x: 0, y: 0, width: 0, height: 0 };
    return `${Math.round(r.x - o.x)},${Math.round(r.y - o.y)} ${Math.round(r.width)}x${Math.round(r.height)}`;
  };
  const out: string[] = [];
  const walk = (n: Host, depth: number): void => {
    // Raw strings sit inside a Text, which says them.
    if (n.nodeType !== 1) return;
    const p = n.__internalInstanceHandle?.memoizedProps ?? {};
    const state = (p.accessibilityState ?? {}) as Record<string, unknown>;
    if (
      p["aria-hidden"] === true ||
      p.accessibilityElementsHidden === true ||
      p.importantForAccessibility === "no-hide-descendants"
    )
      return;
    const kind = n.nodeName ?? "";
    const pad = "  ".repeat(depth);
    const role = roleOf(p, kind);
    if (role) {
      const name = [p["aria-label"], p.accessibilityLabel, p.placeholder, p.alt].find((v) => v);
      const said = (p.accessibilityValue ?? {}) as { text?: string; now?: number };
      const value =
        role === "textbox"
          ? (p.value ?? p.defaultValue)
          : role === "slider"
            ? (said.text ?? said.now ?? p["aria-valuenow"] ?? p.value)
            : undefined;
      const flags = [
        p["aria-disabled"] === true || state.disabled === true ? "disabled" : "",
        p["aria-checked"] === true || state.checked === true || (role === "switch" && p.value === true)
          ? "checked"
          : "",
        p["aria-selected"] === true || state.selected === true ? "selected" : "",
        p["aria-expanded"] === true || state.expanded === true ? "expanded" : "",
        value !== undefined && value !== "" ? `value ${JSON.stringify(String(value))}` : "",
      ].filter(Boolean);
      out.push(`${pad}${[role, name && JSON.stringify(name), ...flags, at(n)].filter(Boolean).join(" ")}`);
    }
    // A Text says its words in one line; an image's insides are its picture. Fabric names an outer
    // Text a Paragraph, and a Text inside it a Text with no box of its own.
    if (/(Text|Paragraph)$/.test(kind)) {
      const text = n.textContent?.replace(/\s+/g, " ").trim();
      if (text) out.push(`${pad}${role ? "  " : ""}text ${JSON.stringify(text)} ${at(n)}`);
      return;
    }
    if (role === "image") return;
    for (const c of Array.from(n.childNodes ?? [])) walk(c, role ? depth + 1 : depth);
  };
  for (const c of Array.from(root.childNodes)) walk(c, 0);
  return out.join("\n");
}
