export function Badge({ label, count }: { label: string; count?: number }) {
  return (
    <span style={{ border: "1px solid", padding: "2px 8px", borderRadius: 99, font: "13px monospace" }}>
      {label}
      {count === undefined ? "" : ` ${count}`}
    </span>
  );
}
