// One doc, live in its frame, with its variants and the actions it calls.
import { action, type Doc } from "@motus-kit/case";
import { useEffect, useState } from "react";
import { Platform, ScrollView, Text, TouchableOpacity, View } from "react-native";
import { Bar, type Colors } from "./Bar";
import { Boundary, element, type Failure, load } from "./docs";

let calls = 0;

export function Page({
  id,
  c,
  background,
  back,
}: {
  id: string;
  c: Colors;
  background?: string | undefined;
  back(): void;
}) {
  const [variant, setVariant] = useState("default");
  const [failed, setFailed] = useState<Failure>();
  const [called, setCalled] = useState<{ k: number; l: string }[]>([]);
  let doc: Doc | undefined;
  let error = failed?.e.message;
  try {
    doc = load(id);
  } catch (e) {
    error = (e as Error).message;
  }
  // Callbacks show under the frame, and still reach the server.
  useEffect(() => {
    const before = action.report;
    action.report = (name, args) => {
      before(name, args);
      setCalled((l) => [{ k: ++calls, l: `${name}(${args.length ? "…" : ""})` }, ...l].slice(0, 5));
    };
    return () => {
      action.report = before;
    };
  }, []);
  const variants = ["default", ...Object.keys(doc?.variants ?? {}).filter((v) => v !== "default")];
  const pick = (v: string) => {
    setVariant(v);
    setFailed(undefined);
  };
  const width = doc?.canvas?.width;
  return (
    <View style={{ flex: 1 }}>
      <Bar c={c} back={back} />
      <ScrollView contentContainerStyle={{ paddingBottom: 48 }}>
        <Text
          style={{
            color: c.name,
            fontSize: 34,
            fontWeight: "700",
            letterSpacing: -0.5,
            paddingHorizontal: 20,
            marginTop: 4,
          }}
        >
          {id}
        </Text>
        {doc?.description && (
          <Text style={{ color: c.muted, fontSize: 15, lineHeight: 21, paddingHorizontal: 20, marginTop: 8 }}>
            {doc.description}
          </Text>
        )}
        {variants.length > 1 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8, paddingHorizontal: 20, paddingTop: 20 }}
          >
            {variants.map((v) => (
              <TouchableOpacity
                key={v}
                onPress={() => pick(v)}
                activeOpacity={0.6}
                accessibilityRole="button"
                accessibilityState={{ selected: v === variant }}
                style={{
                  height: 36,
                  justifyContent: "center",
                  paddingHorizontal: 14,
                  borderRadius: 18,
                  backgroundColor: v === variant ? c.fg : c.soft,
                }}
              >
                <Text style={{ color: v === variant ? c.bg : c.fg, fontSize: 15 }}>{v}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        )}
        <View
          style={{
            backgroundColor: c.soft,
            marginTop: 24,
            paddingVertical: 32,
            paddingHorizontal: 16,
            borderColor: c.line,
            borderTopWidth: 1,
            borderBottomWidth: 1,
          }}
        >
          <View
            style={{
              alignSelf: width ? "center" : "stretch",
              width,
              maxWidth: "100%",
              padding: 16,
              borderRadius: 6,
              backgroundColor: background ?? c.bg,
              borderWidth: 1,
              borderColor: c.line,
              shadowColor: "#000",
              shadowOpacity: 0.12,
              shadowRadius: 16,
              shadowOffset: { width: 0, height: 8 },
            }}
          >
            {error ? (
              <Text style={{ color: c.error, fontSize: 15 }}>Didn't render: {error.split("\n")[0]}</Text>
            ) : (
              doc && (
                <Boundary key={variant} onError={setFailed}>
                  {element(doc, variant)}
                </Boundary>
              )
            )}
          </View>
        </View>
        {called.length > 0 && (
          <View style={{ paddingHorizontal: 20, paddingTop: 24, gap: 6 }}>
            <Text style={{ color: c.fg, fontSize: 15, fontWeight: "600" }}>Actions</Text>
            {called.map(({ k, l }) => (
              <Text
                key={k}
                style={{
                  color: c.muted,
                  fontSize: 15,
                  fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
                }}
              >
                {l}
              </Text>
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
}
