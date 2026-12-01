import type { CSSProperties } from "react";

export type ProgressProps = {
  /** What is happening, as it happens: "Uploading photos". */
  label: string;
  /** From 0 to 100. */
  percent: number;
};

/** How far along a task is, when that is known. Use a Spinner when it isn't. */
export function Progress({ label, percent }: ProgressProps) {
  return (
    <div className="progress" role="progressbar" aria-label={label} aria-valuenow={percent}>
      {label}
      <div style={{ "--done": `${percent}%` } as CSSProperties} />
    </div>
  );
}
