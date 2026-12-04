import { useTheme } from "./theme";

/** A number with a label, and how it moved since last time. */
export function Stat({
  label,
  value,
  change,
}: {
  label: string;
  value: string;
  change?: number | undefined;
}) {
  const t = useTheme();
  return (
    <div className="stat" style={{ background: t.surface, color: t.ink }}>
      <span style={{ color: t.muted }}>{label}</span>
      <strong>{value}</strong>
      {change !== undefined && (
        <span className={change < 0 ? "down" : "up"}>
          {change < 0 ? "▼" : "▲"} {Math.abs(change)}%
        </span>
      )}
    </div>
  );
}
