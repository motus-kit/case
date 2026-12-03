// The app's own picture via react-native-view-shot: far faster than the screen, and no status bar.
type Capture = (view: unknown, options: { format: "png"; result: "base64" }) => Promise<string>;

/** Metro's withCase makes the module empty when the app doesn't have it. */
export function viewShot(): Capture | undefined {
  try {
    return (require("react-native-view-shot") as { captureRef?: Capture }).captureRef;
  } catch {
    return undefined;
  }
}

export function bytes(base64: string): Uint8Array {
  const s = atob(base64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}
