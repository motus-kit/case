import { action, doc } from "@motus-kit/case";
import { Hero } from "./Hero";

export default doc(Hero, {
  canvas: { width: 380 },
  props: { title: "Cast iron that outlives you", onShop: action("onShop") },
  variants: { sale: { offer: "20% off until Sunday" } },
});
