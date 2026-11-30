import { doc } from "@motus-kit/case";
import { EmptyState } from "./EmptyState";

export default doc(EmptyState, {
  canvas: { width: 340 },
  props: { title: "Nothing here", hint: "Add an errand above." },
  slots: { icon: () => <span style={{ fontSize: 28 }}>✓</span> },
});
