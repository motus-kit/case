// The page a React Native doc previews in on web, loaded from the app's dev server (see metro.js).
// The viewer keeps one page as the host (?host): it alone loads the app, and draws each other page's
// doc into that page. A page with no host loads the app itself.
import { AppRegistry, type RootTag } from "react-native";
import { CaseHost } from "./CaseHost";

AppRegistry.registerComponent("case", () => CaseHost);
const show = (win: Window) => {
  const rootTag = win.document.getElementById("root") as unknown as RootTag;
  const root = AppRegistry.runApplication("case", { rootTag, initialProps: { win } }) as unknown as {
    unmount(): void;
  };
  win.addEventListener("pagehide", () => root.unmount());
};
if (new URLSearchParams(location.search).has("host")) (window as { caseHost?: typeof show }).caseHost = show;
else show(window);
