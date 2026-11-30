import { doc } from "@motus-kit/case";
import { Avatar } from "./Avatar";

export default doc(Avatar, { props: { src: "/face.svg" }, variants: { large: { size: 96 } } });
