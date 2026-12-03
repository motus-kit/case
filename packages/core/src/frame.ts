// A viewer frame: a page that renders one doc for the viewer around it, over postMessage.
// The web client's frame.html speaks it, and so does CaseHost when an app runs on web.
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
