import { doc } from "@motus-kit/case";
import { Case } from "./Case";

export default doc(Case, {
  folder: "Tour",
  status: "stable",
  links: {
    GitHub: "https://github.com/motus-kit/case",
    npm: "https://www.npmjs.com/package/@motus-kit/case",
  },
  description:
    "This site is case: its own viewer, built with `casekit build`. The pages on the left are Markdown; everything in the Tour is a component with a doc beside it. Try the props below: they edit the one above, live.",
  variants: {
    words: { words: true },
    still: { still: true },
    short: { words: true, title: "See every component.", children: "One command, any state, any platform." },
  },
});
