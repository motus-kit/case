import { doc } from "@motus-kit/case";
import { Home } from "./Home";

export default doc(Home, {
  description: 'The page this site opens on: `home: "Home"` in its config. The Tour, one after another.',
  variants: { still: { still: true } },
  canvas: { align: "start" },
});
