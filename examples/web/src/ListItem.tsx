import type { ReactNode } from "react";

export type ListItemProps = {
  title: string;
  /** A second line, quieter. */
  detail?: string | undefined;
  /** Before the text: an avatar or an icon. */
  leading?: ReactNode;
  /** After the text: a badge, a switch or a button. */
  trailing?: ReactNode;
};

/** One row of a list: something on the left, two lines of text, and something to act on. */
export function ListItem({ title, detail, leading, trailing }: ListItemProps) {
  return (
    <div className="item">
      {leading}
      <div>
        <b>{title}</b>
        {detail && <small>{detail}</small>}
      </div>
      {trailing}
    </div>
  );
}
