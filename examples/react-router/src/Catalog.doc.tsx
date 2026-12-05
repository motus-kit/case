import { doc } from "@motus-kit/case";
import { Catalog } from "./Catalog";
import type { Plant } from "./data";

const plants: Plant[] = [
  { id: "fern", name: "Boston fern", latin: "Nephrolepis exaltata", price: 18, stock: 6, light: "low" },
  { id: "fig", name: "Fiddle-leaf fig", latin: "Ficus lyrata", price: 64, stock: 2, light: "bright" },
  { id: "snake", name: "Snake plant", latin: "Dracaena trifasciata", price: 24, stock: 0, light: "low" },
];

export default doc(Catalog, {
  canvas: { width: 420, align: "start" },
  props: { plants },
  variants: { searched: { plants: plants.slice(1, 2), q: "fig" }, noMatch: { plants: [], q: "cactus" } },
});
