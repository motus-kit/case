import { Avatar, StatTile, Surface, Text } from "@acme/ui";
import { View } from "react-native";

export type RunCardProps = {
  runner: string;
  /** Kilometres. */
  distance: number;
  minutes: number;
};

/** One finished run: who ran it, how far and how fast. */
export function RunCard({ runner, distance, minutes }: RunCardProps) {
  const pace = minutes / distance;
  return (
    <Surface>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Avatar name={runner} />
        <Text variant="body">{runner}</Text>
      </View>
      <View style={{ flexDirection: "row", gap: 8 }}>
        {/* The row shares its width: a tile that took flex itself would have no height on its own. */}
        <View style={{ flex: 1 }}>
          <StatTile label="Distance" value={distance.toFixed(1)} unit="km" />
        </View>
        <View style={{ flex: 1 }}>
          <StatTile
            label="Pace"
            value={`${Math.floor(pace)}:${String(Math.round((pace % 1) * 60)).padStart(2, "0")}`}
            unit="/km"
          />
        </View>
      </View>
    </Surface>
  );
}
