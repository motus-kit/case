import { doc } from "@motus-kit/case";
import { Field } from "./Field";

export default doc(Field, {
  props: { label: "Work email", placeholder: "you@company.com" },
  variants: { error: { value: "you@", error: "Enter a full address." } },
});
