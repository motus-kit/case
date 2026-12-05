import { doc } from "@motus-kit/case";
import { ErrorPage } from "./ErrorPage";

export default doc(ErrorPage, {
  canvas: { width: 360, align: "start" },
  props: { status: 404, message: "There's no plant called “cactus”." },
  variants: { crash: { status: 500, message: "The stock service didn't answer." } },
});
