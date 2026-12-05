import { Text, View } from "react-native";
import { useTheme } from "../theme/ThemeProvider";

export type AvatarProps = {
  /** Full name; the initials are shown. */
  name: string;
  size?: number;
};

/** A person's initials in a circle. */
export function Avatar({ name, size = 40 }: AvatarProps) {
  const theme = useTheme();
  const initials = name
    .split(/\s+/)
    .map((w) => w[0]?.toUpperCase())
    .slice(0, 2)
    .join("");
  return (
    <View
      style={{
        alignItems: "center",
        backgroundColor: theme.accent,
        borderRadius: size / 2,
        height: size,
        justifyContent: "center",
        width: size,
      }}
    >
      <Text style={{ color: "#fff", fontSize: size * 0.4, fontWeight: "600" }}>{initials}</Text>
    </View>
  );
}
