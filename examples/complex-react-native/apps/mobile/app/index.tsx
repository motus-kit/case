import { Text, Toggle } from "@acme/ui";
import { Link } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { RunCard } from "../src/RunCard";

export default function Home() {
  const [metric, setMetric] = useState(true);
  return (
    <View style={{ flex: 1, justifyContent: "center", padding: 24, gap: 16 }}>
      <Text variant="title">case in a monorepo</Text>
      <RunCard runner="Ada Park" distance={12.4} minutes={64} />
      <Toggle label="Kilometres" value={metric} onChange={setMetric} />
      <Link href="/case">
        <Text>Open case</Text>
      </Link>
    </View>
  );
}
