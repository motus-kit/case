import { doc } from "@motus-kit/case";
import { Stat } from "./Stat";

export default doc(Stat, {
  canvas: { width: 180 },
  props: { label: "Orders", value: "1,284", change: 12 },
  variants: { falling: { label: "Refunds", value: "37", change: -4 }, plain: { change: undefined } },
});
