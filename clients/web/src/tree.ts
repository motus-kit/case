// What rendered, as text: one line per thing a person reads or uses, indented by nesting. Every
// client writes the same lines, so an agent can read a change, and diff it, without a picture.
const ROLES: Record<string, string> = {
  A: "link",
  BUTTON: "button",
  SELECT: "combobox",
  TEXTAREA: "textbox",
  IMG: "image",
  svg: "image",
  H1: "heading",
  H2: "heading",
  H3: "heading",
  H4: "heading",
  H5: "heading",
  H6: "heading",
  UL: "list",
  OL: "list",
  LI: "listitem",
  LABEL: "label",
  DIALOG: "dialog",
};
const INPUTS: Record<string, string> = {
  checkbox: "checkbox",
  radio: "radio",
  range: "slider",
  button: "button",
  submit: "button",
};

export function tree(origin: { x: number; y: number }): string {
  const out: string[] = [];
  const at = (r: DOMRect) =>
    `${Math.round(r.left + scrollX - origin.x)},${Math.round(r.top + scrollY - origin.y)} ${Math.round(r.width)}x${Math.round(r.height)}`;
  const walk = (n: Node, depth: number): void => {
    const pad = "  ".repeat(depth);
    if (n.nodeType === Node.TEXT_NODE) {
      const text = n.textContent?.replace(/\s+/g, " ").trim();
      const range = document.createRange();
      range.selectNodeContents(n);
      if (text) out.push(`${pad}text ${JSON.stringify(text)} ${at(range.getBoundingClientRect())}`);
      return;
    }
    if (!(n instanceof Element) || /^(SCRIPT|STYLE|LINK|TEMPLATE)$/.test(n.tagName)) return;
    const style = getComputedStyle(n);
    if (n.getAttribute("aria-hidden") === "true" || style.display === "none" || style.visibility === "hidden")
      return;
    const input = n instanceof HTMLInputElement ? (INPUTS[n.type] ?? "textbox") : undefined;
    const role = n.getAttribute("role") ?? input ?? ROLES[n.tagName];
    if (role) {
      const name = ["aria-label", "alt", "placeholder", "title"].map((a) => n.getAttribute(a)).find((v) => v);
      const flags = [
        n.matches(":disabled") || n.getAttribute("aria-disabled") === "true" ? "disabled" : "",
        n.matches(":checked") || n.getAttribute("aria-checked") === "true" ? "checked" : "",
        n.getAttribute("aria-selected") === "true" ? "selected" : "",
        n.getAttribute("aria-expanded") === "true" ? "expanded" : "",
        (input === "textbox" || input === "slider") && (n as HTMLInputElement).value
          ? `value ${JSON.stringify((n as HTMLInputElement).value)}`
          : "",
      ].filter(Boolean);
      out.push(
        `${pad}${[role, name && JSON.stringify(name), ...flags, at(n.getBoundingClientRect())].filter(Boolean).join(" ")}`,
      );
    }
    // An image's insides are its picture, not more things to read.
    if (role !== "image") for (const c of n.childNodes) walk(c, role ? depth + 1 : depth);
  };
  for (const e of document.body.children) walk(e, 0);
  return out.join("\n");
}
