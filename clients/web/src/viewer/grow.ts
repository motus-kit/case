// The popovers' motion: they grow out of the field they open from and shrink back into it.
/** Under the field, on its left edge, or its right where the left would run off the screen. */
export function place(d: HTMLElement, f: DOMRect, over = false): void {
  const w = d.offsetWidth;
  const left = f.left + w > innerWidth - 16 ? Math.max(16, f.right - w) : f.left;
  d.style.left = `${left}px`;
  // `over` covers the field instead, as if the field itself grew.
  d.style.top = `${over ? f.top : f.bottom + 4}px`;
  // It grows out of, and shrinks back into, the corner that meets the field.
  d.style.transformOrigin = left === f.left ? "top left" : "top right";
}

// Transform and opacity only, so the compositor runs it and it stays smooth.
// It is solid for most of the way, so what you see is the growing and shrinking, not a fade.
const open: Keyframe[] = [
  { transform: "scale(0.35)", opacity: 0 },
  { opacity: 1, offset: 0.3 },
  { transform: "none", opacity: 1 },
];
// Its own way back, not the open reversed: reversed, the open's gentle finish became a snap shut.
const shut: Keyframe[] = [
  { transform: "none", opacity: 1 },
  { opacity: 1, offset: 0.6 },
  { transform: "scale(0.35)", opacity: 0 },
];
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
/** Grows the popover out of its corner, or with `back` shrinks it back in. */
export const grow = (d: HTMLElement, back = false) => {
  const duration = still() ? 0 : back ? 240 : 360;
  d.animate(back ? shut : open, {
    duration,
    // Slows into its end both ways, so it settles rather than stops.
    easing: "cubic-bezier(0.4, 0, 0.2, 1)",
    // Shrunk, it stays shrunk until React takes it away, rather than flashing back for a frame.
    fill: back ? "forwards" : "none",
  });
  return duration;
};
