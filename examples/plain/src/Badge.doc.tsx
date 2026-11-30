import { doc } from "@motus-kit/case";
import { Badge } from "./Badge";

export default doc(Badge, { props: { label: "open" }, variants: { counted: { count: 7 } } });
