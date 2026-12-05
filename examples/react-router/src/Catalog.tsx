import { Form } from "react-router";
import type { Plant } from "./data";
import { PlantCard } from "./PlantCard";

/** Every plant, with a search that the route's loader reads from the URL. */
export function Catalog({ plants, q = "" }: { plants: Plant[]; q?: string }) {
  return (
    <section className="catalog">
      <Form role="search" className="search">
        <input name="q" defaultValue={q} placeholder="Search plants" aria-label="Search plants" />
      </Form>
      {plants.length === 0 ? (
        <p className="empty">No plants match “{q}”.</p>
      ) : (
        <div className="grid">
          {plants.map((p) => (
            <PlantCard key={p.id} plant={p} />
          ))}
        </div>
      )}
    </section>
  );
}
