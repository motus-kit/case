import { action, doc } from "@motus-kit/case";
import { Avatar } from "./Avatar";
import { Badge } from "./Badge";
import { Button } from "./Button";
import { ListItem } from "./ListItem";
import { Switch } from "./Switch";

export default doc(ListItem, {
  description:
    "Fill `leading` and `trailing` with other components. Pick a fill in the viewer, or type your own.",
  props: { title: "Ada Lovelace", detail: "ada@company.com" },
  slots: {
    leading: {
      Picture: () => <Avatar name="Ada Lovelace" src="/face.svg" size={36} />,
      Initials: () => <Avatar name="Ada Lovelace" size={36} />,
    },
    trailing: {
      Badge: () => <Badge tone="good">Admin</Badge>,
      Switch: () => <Switch label="Notify" on onChange={action("onChange")} />,
      Button: () => <Button title="Remove" tone="quiet" onPress={action("onPress")} />,
    },
  },
  variants: { "one line": { detail: undefined } },
  canvas: { width: 360 },
});
