// Stands in for an API. Loaders and actions call it; components never do.
export type Plant = {
  id: string;
  name: string;
  latin: string;
  price: number;
  stock: number;
  light: "low" | "bright";
};

const plants: Plant[] = [
  { id: "fern", name: "Boston fern", latin: "Nephrolepis exaltata", price: 18, stock: 6, light: "low" },
  { id: "fig", name: "Fiddle-leaf fig", latin: "Ficus lyrata", price: 64, stock: 2, light: "bright" },
  { id: "snake", name: "Snake plant", latin: "Dracaena trifasciata", price: 24, stock: 0, light: "low" },
  { id: "palm", name: "Kentia palm", latin: "Howea forsteriana", price: 89, stock: 3, light: "bright" },
];
const cart: string[] = [];
const wait = () => new Promise((r) => setTimeout(r, 300));

export async function listPlants(q = ""): Promise<Plant[]> {
  await wait();
  return plants.filter((p) => p.name.toLowerCase().includes(q.toLowerCase()));
}

export async function getPlant(id: string): Promise<Plant | undefined> {
  await wait();
  return plants.find((p) => p.id === id);
}

export async function addToCart(id: string): Promise<number> {
  await wait();
  cart.push(id);
  return cart.length;
}

export const cartCount = (): number => cart.length;
