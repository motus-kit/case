// A React Native doc's page on web; with ?host it loads the app once and draws every other page.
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
if (new URLSearchParams(location.search).has("host")) {
  // Nodes live in other pages' realms, so `instanceof Element` must check theirs.
  for (const name of ["Node", "Element", "HTMLElement", "SVGElement", "Text"] as const) {
    const realm = (v: Node) => v.ownerDocument?.defaultView ?? window;
    Object.defineProperty(window[name], Symbol.hasInstance, {
      value: (v: unknown) =>
        typeof v === "object" &&
        v !== null &&
        Function.prototype[Symbol.hasInstance].call(realm(v as Node)[name], v),
    });
  }
  (window as { caseHost?: typeof show }).caseHost = show;
} else show(window);
