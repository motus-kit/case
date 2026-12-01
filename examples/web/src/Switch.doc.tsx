import { action, doc } from "@motus-kit/case";
import { Switch } from "./Switch";

export default doc(Switch, {
  props: { label: "Email me", on: true, onChange: action("onChange") },
  variants: { off: { on: false }, disabled: { label: "Managed by your admin", disabled: true } },
});
