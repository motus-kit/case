import { doc } from "@motus-kit/case";
import { Sparkline } from "./Sparkline";

export default doc(Sparkline, {
  props: { points: [12, 18, 15, 22, 28, 26, 34, 41] },
  variants: { flat: { points: [20, 20, 20, 20] }, empty: { points: [] } },
});
