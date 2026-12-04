import { doc } from "@motus-kit/case";
import { PlantCard } from "./PlantCard";

const fern = {
  id: "fern",
  name: "Boston fern",
  latin: "Nephrolepis exaltata",
  price: 18,
  stock: 6,
  light: "low",
} as const;

export default doc(PlantCard, {
  canvas: { width: 200 },
  props: { plant: fern },
  variants: {
    bright: {
      plant: { ...fern, name: "Fiddle-leaf fig", latin: "Ficus lyrata", price: 64, light: "bright" },
    },
    soldOut: { plant: { ...fern, stock: 0 } },
  },
});
