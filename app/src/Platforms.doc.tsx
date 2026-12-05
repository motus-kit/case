import { doc } from "@motus-kit/case";
import { Platforms } from "./Platforms";

export default doc(Platforms, {
  folder: "Platforms",
  description:
    "One doc format and one CLI for React, React Native, SwiftUI and Compose. Each renders where it really runs: headless Chromium, the iOS simulator, an Android emulator.",
  variants: { web: { lit: 0 }, compose: { lit: 3 } },
  canvas: { align: "start" },
});
