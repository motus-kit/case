import type { ReactNode } from "react";
import { View } from "react-native";
import { useTheme } from "../theme/ThemeProvider";

/** A rounded panel in the surface color. */
export function Surface({ children }: { children: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={{ backgroundColor: theme.surface, borderRadius: 16, gap: 12, padding: 16 }}>{children}</View>
  );
}
