import { doc } from "@motus-kit/case";
import { Layout } from "./Layout";

export default doc(Layout, {
  canvas: { width: 420, align: "start" },
  props: { cart: 0 },
  slots: { children: () => <p style={{ margin: 0, padding: 16 }}>The page goes here.</p> },
  variants: { full: { cart: 3 }, loading: { busy: true } },
});
