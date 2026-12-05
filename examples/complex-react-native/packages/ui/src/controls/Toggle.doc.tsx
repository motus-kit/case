import { action, doc } from "@motus-kit/case";
import { Toggle } from "./Toggle";

// On web this shows "Didn't render"; on the simulator it is the real switch.
export default doc(Toggle, {
  props: { label: "Kilometres", value: true, onChange: action("onChange") },
  variants: { off: { value: false } },
});
