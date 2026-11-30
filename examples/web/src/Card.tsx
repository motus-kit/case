import type { ReactNode } from "react";
import "./Card.css";

export function Card(p: { title: string; body: string; footer?: ReactNode }) {
  return (
    <section className="panel card">
      <h3>{p.title}</h3>
      <p>{p.body}</p>
      {p.footer && <div className="row">{p.footer}</div>}
    </section>
  );
}
