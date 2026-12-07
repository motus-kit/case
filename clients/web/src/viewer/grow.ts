// The popovers' motion: they grow out of the field they open from and shrink back into it.
/** Over the field, on its left edge, or its right where the left would run off the screen. */
export function place(d: HTMLElement, f: DOMRect): void {
  const w = d.offsetWidth;
  const left = f.left + w > innerWidth - 16 ? Math.max(16, f.right - w) : f.left;
  d.style.left = `${left}px`;
  // Over the field, not under it: the field itself grows into the popover.
  d.style.top = `${f.top}px`;
  // It grows out of, and shrinks back into, the corner that meets the field.
  d.style.transformOrigin = left === f.left ? "top left" : "top right";
}

// Transform and opacity only, so the compositor runs it and it stays smooth.
// It starts as the field's own box and grows to its size, then shrinks back to exactly that box,
// fading only at the end of the way back where it lands on the field.
const box = (d: HTMLElement, f: DOMRect) => `scale(${f.width / d.offsetWidth}, ${f.height / d.offsetHeight})`;
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
/** Grows the popover out of field `f`, or with `back` shrinks it back into it. */
export const grow = (d: HTMLElement, f: DOMRect, back = false) => {
  const duration = still() ? 0 : back ? 260 : 360;
  const small = { transform: box(d, f), opacity: 0 };
  const big = { transform: "none", opacity: 1 };
  d.animate(back ? [big, { opacity: 1, offset: 0.75 }, small] : [small, { opacity: 1, offset: 0.25 }, big], {
    duration,
    // Slows into its end both ways, so it settles rather than stops.
    easing: "cubic-bezier(0.4, 0, 0.2, 1)",
    // Shrunk, it stays shrunk until React takes it away, rather than flashing back for a frame.
    fill: back ? "forwards" : "none",
  });
  return duration;
};
