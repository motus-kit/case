import type { ReactNode } from "react";
import "./src/app.css";

export default function Provider({ children }: { children: ReactNode }) {
  return children;
}
