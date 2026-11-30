import { doc } from "@motus-kit/case";
import { Badge } from "./Badge";

export default doc(Badge, {
  props: { children: "Draft" },
  variants: { good: { children: "Published", tone: "good" } },
});
