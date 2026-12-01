export type BadgeProps = {
  /** One or two words. */
  children: string;
  /** `good` when done, `warn` when it needs a look soon, `bad` when it failed. */
  tone?: "plain" | "good" | "warn" | "bad";
};

/** A short status beside what it describes. Says it in words too: color alone isn't enough. */
export function Badge({ children, tone = "plain" }: BadgeProps) {
  return <span className={`badge ${tone}`}>{children}</span>;
}
