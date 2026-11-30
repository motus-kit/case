import { Pressable, Text } from "react-native";

export type ButtonProps = {
  title: string;
  tone?: "solid" | "quiet";
  disabled?: boolean;
  onPress?: () => void;
};

export function Button({ title, tone = "solid", disabled = false, onPress }: ButtonProps) {
  const solid = tone === "solid";
  return (
    <Pressable
      disabled={disabled}
      onPress={onPress}
      style={{
        backgroundColor: solid ? "#0b6bcb" : "#e8eef4",
        borderRadius: 12,
        opacity: disabled ? 0.4 : 1,
        paddingHorizontal: 20,
        paddingVertical: 12,
      }}
    >
      <Text style={{ color: solid ? "#fff" : "#123", fontSize: 17, fontWeight: "600" }}>{title}</Text>
    </Pressable>
  );
}
