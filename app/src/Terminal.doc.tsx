import { doc } from "@motus-kit/case";
import { Terminal } from "./Terminal";

export default doc(Terminal, {
  folder: "Tour",
  description:
    "The CLI, as it prints. One line a result, the path to the PNG in it, and the same words in `--json`. Pick a session below.",
  variants: {
    inspect: { session: "inspect" },
    check: { session: "check" },
    tree: { session: "tree" },
    still: { still: true },
  },
  canvas: { align: "start" },
});
