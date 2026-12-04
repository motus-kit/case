// A component that measures itself (onLayout, then setState) draws again after mount: wait for React to stop.
type Root = { current?: unknown; pendingLanes?: number };
type Fiber = { tag?: number; return?: Fiber | null; stateNode?: unknown };

const HOST_ROOT = 3;

/** The React root a view is in, from its fiber. */
export function rootOf(view: unknown): Root | undefined {
  let f = (view as { __internalInstanceHandle?: Fiber } | null)?.__internalInstanceHandle;
  while (f?.return) f = f.return;
  return f?.tag === HOST_ROOT ? (f.stateNode as Root) : undefined;
}

/** Until two frames pass with no commit and no work waiting, or `ms` runs out: a clock that ticks must not hang the shot. */
export async function settle(view: unknown, frame: () => Promise<unknown>, ms = 1000): Promise<void> {
  const end = Date.now() + ms;
  let last: unknown;
  let still = 0;
  while (still < 2 && Date.now() < end) {
    await frame();
    const root = rootOf(view);
    if (!root) return;
    still = !root.pendingLanes && root.current === last ? still + 1 : 0;
    last = root.current;
  }
}
