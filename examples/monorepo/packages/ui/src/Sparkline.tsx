import { useTheme } from "./theme";

/** A small line chart in SVG. No chart library. */
export function Sparkline({
  points,
  width = 240,
  height = 64,
}: {
  points: number[];
  width?: number;
  height?: number;
}) {
  const t = useTheme();
  if (points.length < 2) return <svg width={width} height={height} role="img" aria-label="No data" />;
  const min = Math.min(...points);
  const span = Math.max(...points) - min || 1;
  const x = (i: number) => (i / (points.length - 1)) * width;
  const y = (v: number) => height - 4 - ((v - min) / span) * (height - 8);
  const line = points.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
  return (
    <svg width={width} height={height} role="img" aria-label={`Trend from ${points[0]} to ${points.at(-1)}`}>
      <path d={`${line}L${width},${height}L0,${height}Z`} fill={t.accent} opacity={0.12} />
      <path d={line} fill="none" stroke={t.accent} strokeWidth={2} strokeLinejoin="round" />
    </svg>
  );
}
