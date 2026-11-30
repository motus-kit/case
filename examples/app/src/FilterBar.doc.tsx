import { action, doc } from "@motus-kit/case";
import { FilterBar } from "./FilterBar";

export default doc(FilterBar, {
  canvas: { width: 340 },
  props: { filter: "all", left: 2, onPick: action("onPick") },
  variants: { done: { filter: "done", left: 0 } },
});
