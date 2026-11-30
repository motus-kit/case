import { Text, View } from "react-native";

export type StatProps = { label: string; value: string; unit?: string; trend?: number };

export function Stat({ label, value, unit, trend }: StatProps) {
  return (
    <View style={{ backgroundColor: "#f4f6f8", borderRadius: 16, gap: 4, padding: 16 }}>
      <Text style={{ color: "#567", fontSize: 13 }}>{label}</Text>
      <Text style={{ color: "#123", fontSize: 32, fontWeight: "700" }}>
        {value}
        {unit ? <Text style={{ fontSize: 17, fontWeight: "400" }}> {unit}</Text> : null}
      </Text>
      {trend === undefined ? null : (
        <Text
          style={{ color: trend < 0 ? "#b3261e" : "#1b7f3b", fontSize: 13 }}
        >{`${trend > 0 ? "+" : ""}${trend}%`}</Text>
      )}
    </View>
  );
}
