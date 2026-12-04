import { doc } from "@motus-kit/case";
import { PlantPage } from "./PlantPage";

const fig = {
  id: "fig",
  name: "Fiddle-leaf fig",
  latin: "Ficus lyrata",
  price: 64,
  stock: 2,
  light: "bright",
} as const;

export default doc(PlantPage, {
  canvas: { width: 360 },
  props: { plant: fig },
  variants: { adding: { adding: true }, soldOut: { plant: { ...fig, stock: 0 } } },
});
