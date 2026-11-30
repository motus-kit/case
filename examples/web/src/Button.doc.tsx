import { action, doc } from "@motus-kit/case";
import { Button } from "./Button";

export default doc(Button, {
  props: { title: "Save", disabled: false, onPress: action("onPress") },
  variants: { disabled: { disabled: true }, danger: { title: "Delete", tone: "danger" } },
});
