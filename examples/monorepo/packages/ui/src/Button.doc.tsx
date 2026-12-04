import { action, doc } from "@motus-kit/case";
import { Button } from "./Button";

// No config in packages/ui: the root's config owns these docs.
export default doc(Button, {
  props: { children: "Save", onClick: action("onClick") },
  variants: { outline: { kind: "outline", children: "Cancel" } },
});
