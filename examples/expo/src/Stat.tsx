import { Text, View } from "react-native";

export type StatProps = {
  /** What is measured. */
  label: string;
  /** Formatted already: "12.4", not 12.4. */
  value: string;
  unit?: string;
  /** Change since last time, in percent. Green up, red down. */
  trend?: number;
};

/** One number, big, with what it measures and how it moved. */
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
