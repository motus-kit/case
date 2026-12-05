import { doc } from "@motus-kit/case";
import { Field } from "./Field";

export default doc(Field, {
  folder: "Forms",
  description: "A labelled text input. Put the problem in `error`, said as how to fix it.",
  props: { label: "Work email", placeholder: "you@company.com" },
  variants: {
    error: { value: "you@", error: "Enter a full address." },
    hint: { hint: "We send the invoice here." },
    disabled: { value: "ada@company.com", disabled: true },
  },
});
