import { useEffect, useRef } from "react";
import { useShown } from "./mode";

const CELL = 11;

/**
 * Behind the home page: a grid of small shapes that slow waves roll through. Low cells are
 * triangles, middle ones circles, crests squares, and each grows with its height. After React
 * Bits' Shape Waves, quieter. One canvas, one frame loop; the browser stops it in a hidden tab.
 */
export function Waves() {
  const ref = useRef<HTMLCanvasElement>(null);
  const theme = useShown();
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new theme is a new colour
  useEffect(() => {
    const canvas = ref.current;
    const g = canvas?.getContext("2d");
    if (!canvas || !g) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const color = getComputedStyle(canvas).color;
    let id = 0;
    const draw = (ms: number) => {
      const { clientWidth: w, clientHeight: h } = canvas;
      const dpr = devicePixelRatio;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, h);
      g.fillStyle = color;
      const t = ms / 1400;
      const bands = [new Path2D(), new Path2D(), new Path2D()];
      for (let y = CELL / 2; y < h; y += CELL)
        for (let x = CELL / 2; x < w; x += CELL) {
          // Three sines across each other: a height in 0..1 that rolls slowly.
          const v =
            (Math.sin(x * 0.011 + t) + Math.sin(y * 0.016 - t * 0.7) + Math.sin((x + y) * 0.006 + t * 1.3)) /
              6 +
            0.5;
          const band = Math.min(2, Math.floor(v * 3));
          // Fades out toward the edges, so it has no hard border.
          const r = CELL * 0.4 * (0.15 + 0.85 * v) * Math.min(1, Math.min(x, w - x, y, h - y) / (CELL * 7));
          const p = bands[band] as Path2D;
          if (band === 0) {
            p.moveTo(x, y - r);
            p.lineTo(x + r, y + r * 0.8);
            p.lineTo(x - r, y + r * 0.8);
          } else if (band === 1) {
            p.moveTo(x + r, y);
            p.arc(x, y, r, 0, Math.PI * 2);
          } else p.rect(x - r * 0.85, y - r * 0.85, r * 1.7, r * 1.7);
        }
      bands.forEach((p, i) => {
        g.globalAlpha = 0.035 + 0.035 * i;
        g.fill(p);
      });
      if (!still) id = requestAnimationFrame(draw);
    };
    const redraw = () => still && draw(0);
    draw(performance.now());
    addEventListener("resize", redraw);
    return () => {
      cancelAnimationFrame(id);
      removeEventListener("resize", redraw);
    };
  }, [theme]);
  return (
    <div className="waves" aria-hidden="true">
      <canvas ref={ref} />
    </div>
  );
}
