// The bar above every screen, and the web viewer's colours.
import { Platform, StatusBar, Text, TouchableOpacity, useColorScheme, View } from "react-native";

// The web viewer's colours (viewer.css).
const LIGHT = {
  bg: "#fff",
  soft: "#f6f6f7",
  fg: "#18181a",
  muted: "#66676d",
  line: "#e6e6e9",
  name: "#0a7cc4",
  error: "#b3261a",
};
const DARK = {
  bg: "#0a0a0b",
  soft: "#131315",
  fg: "#f0f0f1",
  muted: "#97989f",
  line: "#232326",
  name: "#7cc7ff",
  error: "#ff8a7c",
};
export type Colors = typeof LIGHT;

/** Clear of the status bar and the island, without a safe-area package. */
const TOP = Platform.OS === "ios" ? 60 : (StatusBar.currentHeight ?? 24) + 8;
export const useColors = () => (useColorScheme() === "dark" ? DARK : LIGHT);

/** The bar above every screen: a back button big enough to hit. */
export function Bar({ back, c }: { back?: () => void; c: Colors }) {
  return (
    <View style={{ paddingTop: TOP, height: TOP + 44, paddingHorizontal: 8, justifyContent: "center" }}>
      {back && (
        <TouchableOpacity
          onPress={back}
          activeOpacity={0.3}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Back to components"
          style={{
            alignSelf: "flex-start",
            flexDirection: "row",
            alignItems: "center",
            minHeight: 44,
            paddingHorizontal: 8,
          }}
        >
          <Text style={{ color: c.name, fontSize: 28, lineHeight: 30, marginRight: 4, marginTop: -3 }}>
            ‹
          </Text>
          <Text style={{ color: c.name, fontSize: 17 }}>Components</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}
