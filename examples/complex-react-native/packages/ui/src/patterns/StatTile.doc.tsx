import { doc } from "@motus-kit/case";
import { StatTile } from "./StatTile";

export default doc(StatTile, {
  props: { label: "Distance", value: "12.4", unit: "km" },
  variants: { noUnit: { label: "Runs", value: "48", unit: undefined } },
  canvas: { width: 160 },
});
