import type { ReactNode } from "react";
import { Text, View } from "react-native";

export type CardProps = {
  title: string;
  /** A sentence or two. */
  body: string;
  /** Buttons along the bottom, the main one last. */
  footer?: ReactNode;
};

/** A titled box for one topic, with what to do about it. */
export function Card({ title, body, footer }: CardProps) {
  return (
    <View style={{ backgroundColor: "#f4f6f8", borderRadius: 16, gap: 6, padding: 16 }}>
      <Text style={{ color: "#123", fontSize: 17, fontWeight: "600" }}>{title}</Text>
      <Text style={{ color: "#567", fontSize: 15 }}>{body}</Text>
      {footer ? (
        <View style={{ flexDirection: "row", gap: 8, justifyContent: "flex-end", marginTop: 10 }}>
          {footer}
        </View>
      ) : null}
    </View>
  );
}
