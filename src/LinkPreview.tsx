import React from "react";
import { Linking, Pressable, View } from "react-native";
import { ArrowUpRight, Link2 } from "lucide-react-native";
import { Text } from "./text";
import { failure, useColors } from "./ui";

// Render only information already in the message; never fetch a private link.
export function messageLink(body: string) {
  const match = body.match(/https?:\/\/[^\s<>]+/i);
  if (!match) return undefined;
  const url = match[0].replace(/[.,!?;:]+$/, "");
  try {
    const parsed = new URL(url);
    if (!parsed.hostname || parsed.username || parsed.password)
      return undefined;
    return {
      url,
      host: parsed.hostname,
      path: parsed.pathname + parsed.search,
    };
  } catch {
    return undefined;
  }
}

export function LinkPreview({ body }: { body: string }) {
  const c = useColors();
  const link = messageLink(body);
  if (!link) return null;
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={"Open link to " + link.host}
      onPress={() => void Linking.openURL(link.url).catch(failure)}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        padding: 12,
        borderRadius: 14,
        backgroundColor: c.panel,
        minWidth: 180,
        maxWidth: 260,
      }}
    >
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: 12,
          backgroundColor: c.soft,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Link2 size={20} color={c.accent} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text numberOfLines={1} style={{ color: c.ink, fontWeight: "700" }}>
          {link.host}
        </Text>
        <Text numberOfLines={1} style={{ color: c.muted, fontSize: 12 }}>
          {link.path === "/" ? "Open link" : link.path}
        </Text>
      </View>
      <ArrowUpRight size={16} color={c.muted} />
    </Pressable>
  );
}
