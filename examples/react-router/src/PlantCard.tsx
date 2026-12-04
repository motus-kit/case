import { Link } from "react-router";
import type { Plant } from "./data";

/** One plant in the catalog. Links to its page. */
export function PlantCard({ plant }: { plant: Plant }) {
  return (
    <Link to={`/plants/${plant.id}`} className="card">
      <span className="leaf" data-light={plant.light} aria-hidden />
      <strong>{plant.name}</strong>
      <em>{plant.latin}</em>
      <span className="price">{plant.stock > 0 ? `£${plant.price}` : "Sold out"}</span>
    </Link>
  );
}
