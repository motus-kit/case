export function Badge({ children, tone = "plain" }: { children: string; tone?: "plain" | "good" }) {
  return <span className={`badge ${tone}`}>{children}</span>;
}
