import type { CSSProperties } from "react";

export function Progress({ label, percent }: { label: string; percent: number }) {
  return (
    <div className="progress">
      {label}
      <div style={{ "--done": `${percent}%` } as CSSProperties} />
    </div>
  );
}
