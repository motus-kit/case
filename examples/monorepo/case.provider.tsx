// Wraps every project's docs. Each app's provider sits inside this one.
import type { ReactNode } from "react";
import "./packages/ui/src/ui.css";

export default function Provider({ children }: { children: ReactNode }) {
  return <div className="ui">{children}</div>;
}
