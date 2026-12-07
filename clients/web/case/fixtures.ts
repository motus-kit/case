// What the viewer would get from the server for a doc with a slot and a few kinds of props.
import type { Info } from "../src/viewer/state";

export const fills = [
  {
    name: "Two buttons",
    code: '<>\n  <Button title="Later" tone="quiet" />\n  <Button title="Invite" />\n</>',
  },
  { name: "One button", code: '<Button title="Invite" />' },
];

const prop = (name: string, type: string, kind: "value" | "action" | "slot" = "value") => ({
  name,
  type,
  kind,
  optional: true,
});

export const card: Info = {
  id: "Card",
  path: "src/Card.doc.tsx",
  platforms: ["web"],
  variants: ["default"],
  fills: { footer: fills },
  props: { title: "Invite team", seats: 2, wide: true, onClose: { $action: "onClose" } },
  types: [
    prop("title", "string"),
    prop("seats", "number"),
    prop("tone", '"neutral" | "danger"'),
    prop("wide", "boolean"),
    prop("footer", "ReactNode", "slot"),
    prop("onClose", "() => void", "action"),
  ],
};
