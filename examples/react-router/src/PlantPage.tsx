import { Form, Link } from "react-router";
import type { Plant } from "./data";

/** A plant's page. Adding posts to the route's action; `adding` is true while it runs. */
export function PlantPage({ plant, adding = false }: { plant: Plant; adding?: boolean }) {
  const out = plant.stock === 0;
  return (
    <article className="plant">
      <Link to="/">← All plants</Link>
      <span className="leaf big" data-light={plant.light} aria-hidden />
      <h1>{plant.name}</h1>
      <em>{plant.latin}</em>
      <dl>
        <dt>Light</dt>
        <dd>{plant.light === "low" ? "Happy in shade" : "Wants a bright window"}</dd>
        <dt>In stock</dt>
        <dd>{out ? "None" : plant.stock}</dd>
      </dl>
      <Form method="post">
        <button type="submit" disabled={out || adding}>
          {out ? "Sold out" : adding ? "Adding…" : `Add to cart · £${plant.price}`}
        </button>
      </Form>
    </article>
  );
}
