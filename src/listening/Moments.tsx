import React, { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, TextInput, View } from "react-native";
import Animated from "react-native-reanimated";
import { Send } from "lucide-react-native";
import type { Profile } from "../model";
import { arrive, Press } from "../motion";
import { Avatar } from "../People";
import { Text } from "../text";
import { T, useColors } from "../ui";
import { length, type Moment } from "./api";
import { along, due } from "./passing";
import { warm } from "./Vibe";

export const cheers = ["🔥", "❤️", "😮", "🕺"];
type Who = (id: string) => Profile | undefined;

// Remarks that the song is passing right now, each for a few seconds.
export function usePassing(
  moments: Moment[],
  entry: string,
  target: () => number,
): Moment[] {
  const [up, set] = useState<{ m: Moment; until: number }[]>([]);
  const shown = useRef(new Set<string>());
  useEffect(() => {
    if (!entry) return set([]);
    const present = new Set(moments.map((m) => m.ID));
    const look = () => {
      const fresh = due(moments, entry, target(), shown.current);
      const now = Date.now();
      set((old) => {
        const kept = old.filter(
          (x) => x.until > now && x.m.Entry === entry && present.has(x.m.ID),
        );
        if (!fresh.length && kept.length === old.length) return old;
        return [...kept, ...fresh.map((m) => ({ m, until: now + 4500 }))].slice(
          -3,
        );
      });
    };
    look();
    const timer = setInterval(look, 400);
    return () => clearInterval(timer);
  }, [entry, moments, target]);
  return up.map((x) => x.m);
}

export function Passing({ list, who }: { list: Moment[]; who: Who }) {
  const c = useColors();
  return (
    <View
      pointerEvents="none"
      accessibilityLiveRegion="polite"
      // Side by side, so a burst of remarks does not push the controls away.
      style={{ flexDirection: "row", justifyContent: "center", gap: 6 }}
    >
      {list.map((m) => {
        const p = who(m.By);
        return (
          <Animated.View
            key={m.ID}
            entering={arrive.rise}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
              maxWidth: "92%",
              flexShrink: 1,
              paddingLeft: 5,
              paddingRight: 14,
              paddingVertical: 5,
              borderRadius: 20,
              backgroundColor: c.panel,
              borderWidth: 1,
              borderColor: warm[0],
            }}
          >
            {p && <Avatar p={p} size={26} />}
            <Text
              numberOfLines={list.length > 1 ? 1 : 2}
              style={{
                flexShrink: 1,
                fontSize: 14,
                fontWeight: "600",
                color: c.ink,
              }}
            >
              {m.Body}
            </Text>
          </Animated.View>
        );
      })}
    </View>
  );
}

// Everything said about this song, in the order it comes round.
export function Said({
  moments,
  entry,
  who,
  jump,
}: {
  moments: Moment[];
  entry: string;
  who: Who;
  // Only the host can take everyone back to one.
  jump?: (at: number) => void;
}) {
  const c = useColors();
  const list = along(moments, entry);
  if (!list.length) return null;
  return (
    <View style={{ gap: 8 }}>
      <T size={14} tone="muted" bold>
        {`Moments · ${list.length}`}
      </T>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        style={{ marginHorizontal: -20 }}
        contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}
      >
        {list.map((m) => {
          const p = who(m.By);
          return (
            <Press
              key={m.ID}
              disabled={!jump}
              accessibilityRole={jump ? "button" : undefined}
              accessibilityLabel={`${jump ? "Play from " : "At "}${length(m.At)}, ${p ? p.Name + ": " : ""}${m.Body}`}
              onPress={() => jump?.(Math.max(0, m.At - 2))}
              style={{
                minHeight: 48,
                maxWidth: 240,
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                paddingLeft: 8,
                paddingRight: 14,
                borderRadius: 24,
                backgroundColor: c.panel,
              }}
            >
              {p && <Avatar p={p} size={32} />}
              <View style={{ flexShrink: 1 }}>
                <Text
                  style={{ fontSize: 12, fontWeight: "700", color: c.accent }}
                >
                  {length(m.At)}
                </Text>
                <Text numberOfLines={1} style={{ fontSize: 14, color: c.ink }}>
                  {m.Body}
                </Text>
              </View>
            </Press>
          );
        })}
      </ScrollView>
    </View>
  );
}

// Pins what you say to the second you began saying it.
export function Say({
  target,
  entry,
  say,
}: {
  target: () => number;
  entry: string;
  // Resolves to false when it did not arrive, so the words come back.
  say: (Entry: string, Position: number, Body: string) => Promise<boolean>;
}) {
  const c = useColors();
  const [text, write] = useState("");
  const [from, pin] = useState<{ entry: string; at: number }>();
  const change = (next: string) => {
    write(next);
    if (!next.trim()) pin(undefined);
    else if (!from) pin({ entry, at: target() });
  };
  const send = () => {
    const body = text.trim();
    if (!body || !from) return;
    write("");
    pin(undefined);
    void say(from.entry, from.at, body).then((ok) => {
      if (!ok) {
        write((now) => now || body);
        pin((now) => now ?? from);
      }
    });
  };
  return (
    <View
      style={{ paddingHorizontal: 16, paddingTop: 6, paddingBottom: 8, gap: 6 }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 4,
          minHeight: 52,
          borderRadius: 26,
          paddingLeft: 18,
          paddingRight: 4,
          backgroundColor: c.panel,
        }}
      >
        <TextInput
          accessibilityLabel="Say something about this part"
          placeholder="Ooh, this part…"
          placeholderTextColor={c.muted}
          value={text}
          onChangeText={change}
          onSubmitEditing={send}
          submitBehavior="submit"
          returnKeyType="send"
          maxLength={120}
          style={{
            flex: 1,
            minHeight: 48,
            fontFamily: "Figtree",
            fontSize: 16,
            color: c.ink,
          }}
        />
        {from ? (
          <>
            <Text style={{ fontSize: 13, fontWeight: "700", color: c.accent }}>
              {length(from.at)}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={"Pin this at " + length(from.at)}
              onPress={send}
              style={{
                width: 48,
                height: 48,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Send size={20} color={c.accent} />
            </Pressable>
          </>
        ) : (
          cheers.map((e) => (
            <Cheer key={e} e={e} on={() => void say(entry, target(), e)} />
          ))
        )}
      </View>
    </View>
  );
}
export function Cheer({ e, on }: { e: string; on: () => void }) {
  return (
    <Press
      accessibilityRole="button"
      accessibilityLabel={"React " + e + " to this part"}
      onPress={on}
      style={{
        width: 40,
        height: 48,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Text style={{ fontSize: 22 }}>{e}</Text>
    </Press>
  );
}
