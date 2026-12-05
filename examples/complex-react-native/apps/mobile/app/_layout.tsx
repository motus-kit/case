import { ThemeProvider } from "@acme/ui";
import { Stack } from "expo-router";

export default function Layout() {
  return (
    <ThemeProvider scheme="light">
      <Stack screenOptions={{ headerShown: false }} />
    </ThemeProvider>
  );
}
