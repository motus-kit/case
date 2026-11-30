import { action, doc } from "@motus-kit/case";
import { Button } from "./Button";

export default doc(Button, {
  props: { title: "Start run", onPress: action("onPress") },
  variants: { quiet: { title: "Later", tone: "quiet" }, disabled: { disabled: true } },
});
