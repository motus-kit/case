import { action, doc } from "@motus-kit/case";
import { Tabs } from "./Tabs";

export default doc(Tabs, {
  props: { items: ["Overview", "Activity", "Settings"], onChange: action("onChange") },
  variants: {
    second: { active: "Activity" },
    counts: { counts: { Activity: 3, Settings: 12 } },
  },
  canvas: { width: 360 },
});
