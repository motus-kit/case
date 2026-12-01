export type PriceProps = {
  amount: number;
  /** An ISO 4217 code, like `EUR`. */
  currency: string;
};

/** An amount of money, formatted for English. */
export function Price({ amount, currency }: PriceProps) {
  // The "broken" variant passes a bad currency: Intl throws, on purpose.
  return (
    <b style={{ fontSize: 24 }}>
      {new Intl.NumberFormat("en", { style: "currency", currency }).format(amount)}
    </b>
  );
}
