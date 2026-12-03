// The docs on the device, like the web viewer: a list, then a doc live in its frame.
import { useEffect, useState } from "react";
import {
  BackHandler,
  SectionList,
  StyleSheet,
  Text,
  TextInput,
  TouchableHighlight,
  View,
} from "react-native";
import { Bar, type Colors, useColors } from "./Bar";
import { registry } from "./docs";
import { Page } from "./Page";

export function Browse({ background }: { background?: string | undefined }) {
  const c = useColors();
  const [id, setId] = useState<string>();
  useEffect(() => {
    if (!id) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      setId(undefined);
      return true;
    });
    return () => sub.remove();
  }, [id]);
  // The list stays mounted under a doc, so going back keeps your place and search.
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ flex: 1, display: id ? "none" : "flex" }}>
        <List c={c} open={setId} />
      </View>
      {id && <Page key={id} id={id} c={c} background={background} back={() => setId(undefined)} />}
    </View>
  );
}

function List({ c, open }: { c: Colors; open(id: string): void }) {
  const [find, setFind] = useState("");
  const all = Object.keys(registry().docs).sort();
  const ids = all.filter((id) => id.toLowerCase().includes(find.trim().toLowerCase()));
  const sections: { title: string; data: string[] }[] = [];
  for (const id of ids) {
    const title = id[0]?.toUpperCase() ?? "";
    if (sections.at(-1)?.title !== title) sections.push({ title, data: [] });
    sections.at(-1)?.data.push(id);
  }
  return (
    <SectionList
      sections={sections}
      keyExtractor={(id) => id}
      stickySectionHeadersEnabled
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      contentContainerStyle={{ paddingBottom: 48 }}
      ListHeaderComponent={
        <View style={{ paddingHorizontal: 20, paddingBottom: 12 }}>
          <Bar c={c} />
          <Text
            style={{ color: c.fg, fontSize: 34, fontWeight: "700", letterSpacing: -0.5, marginBottom: 16 }}
          >
            Components
          </Text>
          <TextInput
            value={find}
            onChangeText={setFind}
            placeholder={`Search ${all.length} components`}
            placeholderTextColor={c.muted}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
            style={{
              color: c.fg,
              backgroundColor: c.soft,
              fontSize: 17,
              height: 44,
              paddingHorizontal: 14,
              borderRadius: 10,
            }}
          />
        </View>
      }
      ListEmptyComponent={
        <Text style={{ color: c.muted, fontSize: 15, paddingHorizontal: 20, paddingTop: 24 }}>
          No component matches “{find.trim()}”.
        </Text>
      }
      renderSectionHeader={({ section }) => (
        <Text
          style={{
            color: c.muted,
            backgroundColor: c.bg,
            fontSize: 13,
            fontWeight: "600",
            paddingHorizontal: 20,
            paddingTop: 16,
            paddingBottom: 6,
          }}
        >
          {section.title}
        </Text>
      )}
      renderItem={({ item }) => (
        // Lights up only once it's clearly a tap, not the start of a scroll.
        <TouchableHighlight
          onPress={() => open(item)}
          accessibilityRole="button"
          delayPressIn={90}
          underlayColor={c.line}
          style={{ backgroundColor: c.bg, paddingLeft: 20 }}
        >
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              minHeight: 52,
              paddingRight: 20,
              borderBottomWidth: StyleSheet.hairlineWidth,
              borderColor: c.line,
            }}
          >
            <Text style={{ flex: 1, color: c.fg, fontSize: 17 }}>{item}</Text>
            <Text style={{ color: c.muted, fontSize: 22 }}>›</Text>
          </View>
        </TouchableHighlight>
      )}
    />
  );
}
