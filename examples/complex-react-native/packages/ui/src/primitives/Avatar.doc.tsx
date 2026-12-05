import { doc } from "@motus-kit/case";
import { Avatar } from "./Avatar";

export default doc(Avatar, {
  props: { name: "Ada Park" },
  variants: { large: { size: 72 }, oneName: { name: "Cher" } },
});
