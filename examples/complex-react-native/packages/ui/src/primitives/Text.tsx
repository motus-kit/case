import type { ReactNode } from "react";
import { Text as RNText } from "react-native";
import { useTheme } from "../theme/ThemeProvider";

export type TextVariant = "title" | "body" | "caption";

const sizes = { title: 28, body: 17, caption: 13 };

export function Text({ variant = "body", children }: { variant?: TextVariant; children: ReactNode }) {
  const theme = useTheme();
  return (
    <RNText
      style={{
        color: variant === "caption" ? theme.muted : theme.text,
        fontSize: sizes[variant],
        fontWeight: variant === "title" ? "700" : "400",
      }}
    >
      {children}
    </RNText>
  );
}
