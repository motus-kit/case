import { doc } from "@motus-kit/case";
import { Layout } from "./Layout";

export default doc(Layout, {
  canvas: { width: 420 },
  props: { cart: 0 },
  slots: { children: () => <p>The page goes here.</p> },
  variants: { full: { cart: 3 }, loading: { busy: true } },
});
