export function Price({ amount, currency }: { amount: number; currency: string }) {
  // The "broken" variant passes a bad currency: Intl throws, on purpose.
  return (
    <b style={{ fontSize: 24 }}>
      {new Intl.NumberFormat("en", { style: "currency", currency }).format(amount)}
    </b>
  );
}
