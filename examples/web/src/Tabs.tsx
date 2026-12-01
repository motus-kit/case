import { useState } from "react";

export type TabsProps = {
  /** Tab names, short and in the order people use them. */
  items: string[];
  /** The tab open at first. The first one when left out. */
  active?: string;
  /** A count beside a tab, by its name: unread items, open issues. */
  counts?: Record<string, number>;
  onChange?: (tab: string) => void;
};

/** Switches between views of the same thing. For moving between pages, use links. */
export function Tabs({ items, active, counts = {}, onChange }: TabsProps) {
  const [on, set] = useState(active ?? items[0]);
  return (
    <div className="tabs" role="tablist">
      {items.map((x) => (
        <button
          key={x}
          type="button"
          role="tab"
          aria-selected={x === on}
          onClick={() => {
            set(x);
            onChange?.(x);
          }}
        >
          {x}
          {counts[x] ? <span className="count">{counts[x]}</span> : null}
        </button>
      ))}
    </div>
  );
}
