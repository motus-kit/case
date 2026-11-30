import { doc } from "@motus-kit/case";
import { Price } from "./Price";

export default doc(Price, {
  props: { amount: 12.5, currency: "EUR" },
  variants: { broken: { currency: "?" } },
});
