import { doc } from "@motus-kit/case";
import { Platforms } from "./Platforms";

export default doc(Platforms, {
  folder: "Tour",
  description:
    "One doc format and one CLI for React, React Native, SwiftUI and Compose. Each renders where it really runs: headless Chromium, the iOS simulator, an Android emulator.",
  variants: { words: { words: true }, web: { lit: 0 }, compose: { lit: 3 } },
});
