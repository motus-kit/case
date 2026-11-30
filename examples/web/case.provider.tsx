import type { ReactNode } from "react";
import { Theme } from "./src/theme";
import "./src/app.css";

export default function Provider({ children }: { children: ReactNode }) {
  return <Theme.Provider value="light">{children}</Theme.Provider>;
}
