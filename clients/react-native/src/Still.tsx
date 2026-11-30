import type { ComponentType } from "react";

type Reanimated = {
  ReducedMotionConfig?: ComponentType<{ mode: unknown }>;
  ReduceMotion?: { Always: unknown };
};

let lib: Reanimated = {};
try {
  lib = require("react-native-reanimated") as Reanimated;
} catch {
  // Not installed: nothing to still.
}

/** Reanimated jumps to the end of every animation. */
export function Still() {
  const { ReducedMotionConfig: Config, ReduceMotion } = lib;
  return Config && ReduceMotion ? <Config mode={ReduceMotion.Always} /> : null;
}
