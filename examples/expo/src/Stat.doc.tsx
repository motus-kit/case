import { doc } from "@motus-kit/case";
import { Stat } from "./Stat";

export default doc(Stat, {
  props: { label: "Distance", value: "12.4", unit: "km" },
  variants: { up: { trend: 8 }, down: { trend: -3 }, bare: { unit: "", value: "7" } },
  canvas: { width: 220 },
});
