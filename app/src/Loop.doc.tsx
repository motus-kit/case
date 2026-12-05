import { doc } from "@motus-kit/case";
import { Loop } from "./Loop";

export default doc(Loop, {
  folder: "Tour",
  description:
    "case is made for coding agents first. An agent edits a component, shoots it, looks at the PNG and checks every doc against its baseline, without a person opening a browser.",
  variants: { still: { still: true } },
  canvas: { align: "start" },
});
