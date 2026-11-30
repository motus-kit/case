// Light, dark or system. The choice stays in this browser.
import { useSyncExternalStore } from "react";

export const MODES = ["system", "light", "dark"] as const;
export type Mode = (typeof MODES)[number];
const KEY = "case.mode";
const dark = matchMedia("(prefers-color-scheme: dark)");
const subs = new Set<() => void>();

let mode: Mode = "system";
try {
  mode = MODES.find((m) => m === localStorage.getItem(KEY)) ?? mode;
} catch {
  // Storage is blocked.
}

const shown = (): "light" | "dark" => (mode === "system" ? (dark.matches ? "dark" : "light") : mode);

function apply(): void {
  document.documentElement.dataset.theme = shown();
  for (const f of subs) f();
}
dark.addEventListener("change", apply);
apply();

export function setMode(next: Mode): void {
  mode = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    // Storage is blocked.
  }
  apply();
}

const subscribe = (f: () => void) => {
  subs.add(f);
  return () => subs.delete(f);
};
export const useMode = (): Mode => useSyncExternalStore(subscribe, () => mode);
/** What "system" means right now. */
export const useShown = (): "light" | "dark" => useSyncExternalStore(subscribe, shown);
