import { doc } from "@motus-kit/case";
import { Speed } from "./Speed";

export default doc(Speed, {
  folder: "Tour",
  description: "A shot that hasn't changed isn't taken again, and the browser stays warm between commands.",
  variants: { words: { words: true }, still: { still: true } },
});
