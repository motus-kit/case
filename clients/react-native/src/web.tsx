// The page a React Native doc previews in on web, loaded from the app's dev server (see metro.js).
import { AppRegistry, type RootTag } from "react-native";
import { CaseHost } from "./CaseHost";

AppRegistry.registerComponent("case", () => CaseHost);
AppRegistry.runApplication("case", {
  rootTag: document.getElementById("root") as unknown as RootTag,
  initialProps: {},
});
