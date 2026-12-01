import type { ReactNode } from "react";
import "./Card.css";

export type CardProps = {
  title: string;
  /** A sentence or two. Longer text wraps. */
  body: string;
  /** Buttons along the bottom, the main one last. */
  footer?: ReactNode;
};

/** A titled box for one topic, with what to do about it. */
export function Card(p: CardProps) {
  return (
    <section className="panel card">
      <h3>{p.title}</h3>
      <p>{p.body}</p>
      {p.footer && <div className="row">{p.footer}</div>}
    </section>
  );
}
