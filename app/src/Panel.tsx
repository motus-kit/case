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
  /** Shows the title and text; without them, the picture alone. */
  words?: boolean;
};

/** A tour tile: words on one side, the picture on the other; one over the other when narrow. */
export function Panel({ title, text, more, children, words = true }: PanelProps) {
  if (!words)
    return (
      <section className="panel bare" aria-label={title}>
        <div className="pic">{children}</div>
      </section>
    );
  return (
    <section className="panel" aria-label={title}>
      <div className="split">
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
