import { doc } from "@motus-kit/case";
import { Diff } from "./Diff";

export default doc(Diff, {
  folder: "Tour",
  canvas: { align: "start" },
  description:
    "The first shot of a variant is its baseline. A later one that differs gets a diff: the share of pixels changed, the box round them, and a side-by-side picture. `casekit accept` makes it the new baseline.",
  variants: { was: { view: "Was" }, diff: { view: "Diff" } },
});
