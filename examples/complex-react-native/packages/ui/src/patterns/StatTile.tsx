import { View } from "react-native";
import { Text } from "../primitives/Text";
import { useTheme } from "../theme/ThemeProvider";

export type StatTileProps = {
  label: string;
  value: string;
  unit?: string;
};

/** One number with its label, for a row of stats. */
export function StatTile({ label, value, unit }: StatTileProps) {
  const theme = useTheme();
  return (
    <View style={{ backgroundColor: theme.background, borderRadius: 12, flex: 1, gap: 2, padding: 12 }}>
      <Text variant="caption">{label}</Text>
      <Text variant="title">
        {value}
        {unit ? <Text variant="caption"> {unit}</Text> : null}
      </Text>
    </View>
  );
}
