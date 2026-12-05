import type { ReactNode } from "react";

export type PanelProps = {
  /** What the picture shows, in a few words. */
  title: string;
  /** One or two sentences under it. */
  text: ReactNode;
  /** More under the text, such as a list of facts. */
  more?: ReactNode;
  /** The picture. */
  children: ReactNode;
};

/** A tour tile: words on the left, the picture on the right; one over the other when narrow. */
export function Panel({ title, text, more, children }: PanelProps) {
  return (
    <section className="panel" aria-label={title}>
      <div className="split art">
        <div>
          <h2>{title}</h2>
          <p className="sub">{text}</p>
          {more}
        </div>
        <div className="pic">{children}</div>
      </div>
    </section>
  );
}
