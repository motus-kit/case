import { doc } from "@motus-kit/case";
import { RunCard } from "./RunCard";

export default doc(RunCard, {
  props: { runner: "Ada Park", distance: 12.4, minutes: 64 },
  variants: { short: { distance: 3.1, minutes: 17 } },
  canvas: { width: 340 },
});
