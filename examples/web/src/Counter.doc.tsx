import { action, doc } from "@motus-kit/case";
import { Counter } from "./Counter";

export default doc(Counter, {
  props: { start: 1, onChange: action("onChange") },
  variants: { high: { start: 99 }, full: { start: 10, max: 10 } },
});
