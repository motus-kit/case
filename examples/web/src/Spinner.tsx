import type { CSSProperties } from "react";

/** Something is on its way. `speed` is seconds a turn. */
export function Spinner({ label, size = 24, speed = 0.8 }: { label: string; size?: number; speed?: number }) {
  const style = { "--size": `${size}px`, "--speed": `${speed}s` } as CSSProperties;
  return (
    <div className="spinner" role="status" style={style}>
      <span aria-hidden="true" />
      {label}
    </div>
  );
}
