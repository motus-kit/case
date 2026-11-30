import { LogBox } from "react-native";

type Banner = { default: { showMessage(text: string, type: string): void; hide(): void } };

/** No dev toasts or "Refreshing…" banner: they would be in the shot. */
export function quiet(): void {
  LogBox.ignoreAllLogs();
  if (!__DEV__) return;
  try {
    // biome-ignore lint/suspicious/noReactNativeDeepImports: the banner has no public switch.
    const { default: banner } = require("react-native/Libraries/Utilities/DevLoadingView") as Banner;
    banner.hide();
    banner.showMessage = () => {};
  } catch {
    // Moved in this React Native version: shots wait for the code, but may show the banner.
  }
}
