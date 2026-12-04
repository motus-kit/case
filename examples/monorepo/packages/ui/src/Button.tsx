import type { ReactNode } from "react";
import { useTheme } from "./theme";

/** The shared button. Its colour comes from the app's theme. */
export function Button({
  children,
  kind = "solid",
  onClick,
}: {
  children: ReactNode;
  kind?: "solid" | "outline";
  onClick?: (() => void) | undefined;
}) {
  const t = useTheme();
  const style =
    kind === "solid"
      ? { background: t.accent, color: t.surface, borderColor: t.accent }
      : { background: "transparent", color: t.accent, borderColor: t.accent };
  return (
    <button type="button" className="button" style={style} onClick={onClick}>
      {children}
    </button>
  );
}
