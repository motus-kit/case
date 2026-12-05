import { doc } from "@motus-kit/case";
import { Terminal } from "./Terminal";

export default doc(Terminal, {
  folder: "Tour",
  description:
    "The CLI, as it prints. One line a result, the path to the PNG in it, and the same words in `--json`. The playground types a session out; the variants show each one whole.",
  variants: {
    words: { words: true },
    shot: { still: true },
    inspect: { session: "inspect", still: true },
    check: { session: "check", still: true },
    tree: { session: "tree", still: true },
  },
});
