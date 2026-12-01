import { useContext, useState } from "react";
import { Button } from "./Button";
import { Theme } from "./theme";

export type CounterProps = {
  start?: number;
  /** Add stops here. */
  max?: number;
  onChange?: (n: number) => void;
};

/** A number to count up. Shows the theme from the provider in `case.config.tsx`. */
export function Counter({ start = 0, max = Number.POSITIVE_INFINITY, onChange }: CounterProps) {
  const [n, set] = useState(start);
  const theme = useContext(Theme);
  const add = () => {
    set(n + 1);
    onChange?.(n + 1);
  };
  return (
    <div>
      <output>
        {n} {theme}
      </output>{" "}
      <Button title="Add" disabled={n >= max} onPress={add} />
    </div>
  );
}
