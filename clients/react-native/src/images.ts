// React Native can't say whether an image is on screen yet, so load what the tree shows and wait for that.
import { Image } from "react-native";

type Fiber = { memoizedProps?: { source?: unknown; src?: unknown } | null; child?: Fiber; sibling?: Fiber };

function uris(fiber: Fiber | undefined, out: Set<string>): Set<string> {
  for (let f = fiber; f; f = f.sibling) {
    const p = f.memoizedProps;
    for (const s of [p?.source, p?.src].flat()) {
      const uri =
        typeof s === "number" ? Image.resolveAssetSource(s)?.uri : (s as { uri?: unknown } | null)?.uri;
      if (typeof uri === "string" && /^https?:/.test(uri)) out.add(uri);
    }
    uris(f.child, out);
  }
  return out;
}

export async function images(box: unknown): Promise<void> {
  const handle = (box as { __internalInstanceHandle?: Fiber } | null)?.__internalInstanceHandle;
  const all = [...uris(handle?.child, new Set())];
  await Promise.all(all.map((u) => Image.prefetch(u).catch(() => false)));
}
