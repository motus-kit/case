import { Pressable, Text } from "react-native";

export type ButtonProps = {
  /** What pressing it does, as a verb. */
  title: string;
  /** `quiet` for a second choice beside a main one. */
  tone?: "solid" | "quiet";
  /** Shown but not pressable, while the action can't run. */
  disabled?: boolean;
  onPress?: () => void;
};

/** Starts an action. One solid button per screen. */
export function Button({ title, tone = "solid", disabled = false, onPress }: ButtonProps) {
  const solid = tone === "solid";
  return (
    <Pressable
      role="button"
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
