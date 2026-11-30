import { useState } from "react";

export function Tabs({ items }: { items: string[] }) {
  const [on, set] = useState(items[0]);
  return (
    <div className="tabs" role="tablist">
      {items.map((x) => (
        <button key={x} type="button" role="tab" aria-selected={x === on} onClick={() => set(x)}>
          {x}
        </button>
      ))}
    </div>
  );
}
