import { doc } from "@motus-kit/case";
import { Avatar } from "./Avatar";

export default doc(Avatar, {
  props: { name: "Ada Lovelace", src: "/face.svg" },
  variants: { large: { size: 96 }, initials: { src: undefined }, small: { src: undefined, size: 28 } },
});
