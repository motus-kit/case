export function Price({ amount, currency }: { amount: number; currency: string }) {
  // The "broken" variant passes a bad currency: Intl throws, on purpose.
  return <b>{new Intl.NumberFormat("en", { style: "currency", currency }).format(amount)}</b>;
}
