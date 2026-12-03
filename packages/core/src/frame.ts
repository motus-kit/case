// A viewer frame's postMessage protocol, spoken by the web frame and by CaseHost on web.
import type { RenderError } from "./contract";
import type { Infer, Json } from "./t";

export type FrameTarget = { id: string; variant?: string; props?: Record<string, Json>; width?: number };
export type FrameRect = { x: number; y: number; width: number; height: number };
export type FrameOutcome = { rect: FrameRect; settle: number; error?: Infer<typeof RenderError> };

export type ToFrame = { case: "render"; target: FrameTarget; mode: "light" | "dark" } | { case: "reload" };
export type FromFrame =
  | { case: "ready" }
  | { case: "size"; rect: FrameRect }
  | ({ case: "done" } & FrameOutcome)
  | { case: "action"; name: string; args: Json[] };
