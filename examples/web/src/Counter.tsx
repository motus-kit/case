import { useContext, useState } from "react";
import { Button } from "./Button";
import { Theme } from "./theme";

export function Counter({ start = 0, onChange }: { start?: number; onChange?: (n: number) => void }) {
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
      <Button title="Add" onPress={add} />
    </div>
  );
}
