import { Link } from "expo-router";
import { Text, View } from "react-native";
import { Button } from "../src/Button";
import { Stat } from "../src/Stat";

export default function Home() {
  return (
    <View style={{ flex: 1, justifyContent: "center", padding: 24, gap: 16 }}>
      <Text style={{ fontSize: 28, fontWeight: "700" }}>case on Expo</Text>
      <Stat label="Distance" value="12.4" unit="km" />
      <Button title="Start" onPress={() => {}} />
      <Link href="/case">
        <Text>Open case</Text>
      </Link>
    </View>
  );
}
