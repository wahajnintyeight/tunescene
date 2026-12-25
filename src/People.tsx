import React from "react";
import { View, Text, Pressable, useWindowDimensions } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import {
  ChevronRight,
  Music2,
  Clapperboard,
  Languages,
  HeartHandshake,
} from "lucide-react-native";
import { T, useColors } from "./ui";
import type { Profile, Event } from "./model";
import { Gallery, Photo, type Picture } from "./images";
import { WidgetHint, Widgets } from "./Widgets";

const covers = [
  ["#48347C", "#21234A"],
  ["#185A60", "#1B264B"],
  ["#773553", "#402B63"],
  ["#424990", "#233456"],
] as const;
function colors(p: Profile) {
  return covers[(p.Name.codePointAt(0) ?? 0) % covers.length];
}
export function Avatar({ p, size = 48 }: { p: Profile; size?: number }) {
  return (
    <LinearGradient
      colors={colors(p)}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
      }}
    >
      <Text
        style={{ fontSize: size * 0.4, color: "#F8F7FF", fontWeight: "700" }}
      >
        {p.Name.split(/\s+/)
          .slice(0, 2)
          .map((x) => Array.from(x)[0])
          .join("")
          .toUpperCase()}
      </Text>
      <Photo id={p.Photos?.[0]} />
    </LinearGradient>
  );
}
export const eventTitle: Record<string, string> = {
  message: "Message",
  invite: "Session invitation",
  join: "Joined the session",
  recommend: "Recommendation",
  react: "Reaction",
  finish: "Session complete",
};
export function PersonRow({
  p,
  tab,
  last,
  on,
}: {
  p: Profile;
  tab: number;
  last?: Event;
  on: () => void;
}) {
  const c = useColors();
  const status =
    (
      {
        sent: "Request sent",
        incoming: "Wants to connect",
        friends: "Friends",
      } as Record<string, string>
    )[p.Relation || ""] || "";
  const detail =
    tab === 3
      ? last
        ? last.Kind === "message"
          ? last.Body
          : eventTitle[last.Kind] + (last.Body ? " · " + last.Body : "")
        : "Start chatting"
      : tab === 2
        ? status
        : [p.Country, ...(p.Shared ?? []).slice(0, 2)]
            .filter(Boolean)
            .join(" · ");
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        p.Name + " · " + (tab === 1 ? "@" + p.Handle : detail)
      }
      onPress={on}
      style={({ pressed }) => ({
        paddingVertical: 10,
        flexDirection: "row",
        alignItems: "center",
        gap: 14,
        borderBottomWidth: 1,
        borderColor: c.line,
        opacity: pressed ? 0.65 : 1,
      })}
    >
      <Avatar p={p} />
      <View style={{ flex: 1, gap: 4 }}>
        <Text
          numberOfLines={1}
          style={{ fontSize: 18, color: c.ink, fontWeight: "600" }}
        >
          {p.Name}
          {tab === 1 && (
            <Text style={{ color: c.muted, fontWeight: "400", fontSize: 14 }}>
              {" "}
              @{p.Handle}
            </Text>
          )}
        </Text>
        <Text
          numberOfLines={2}
          style={{
            fontSize: 15,
            lineHeight: 21,
            color: p.Relation === "incoming" ? c.mint : c.muted,
          }}
        >
          {detail || "View profile"}
        </Text>
      </View>
      {tab === 1 && !!p.Score && (
        <T tone="mint" size={14} bold>
          {p.Score}%
        </T>
      )}
      <ChevronRight color={c.muted} size={18} />
    </Pressable>
  );
}
const order = [
  "artists",
  "songs",
  "movies",
  "shows",
  "genres",
  "film genres",
  "intentions",
  "languages",
];
export function Card({
  p,
  full = false,
  drafts = [],
}: {
  p: Profile;
  full?: boolean;
  // Photos picked during onboarding that are still on this device.
  drafts?: Picture[];
}) {
  const c = useColors();
  const height = useWindowDimensions().height;
  const photos: Picture[] = [
    ...(p.Photos ?? []).map((id) => ({ id })),
    ...drafts,
  ];
  const sections = Object.entries(p.Tags ?? {})
    .filter(
      ([k, v]) =>
        v.length &&
        !p.Hidden?.includes(k) &&
        !["watched", "watchlist"].includes(k),
    )
    .sort(
      ([a], [b]) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99),
    );
  return (
    <View
      style={{ backgroundColor: c.panel, borderRadius: 24, overflow: "hidden" }}
    >
      <LinearGradient
        colors={colors(p)}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          padding: 22,
          gap: 8,
          minHeight: photos.length
            ? Math.max(240, height * (full ? 0.5 : 0.32))
            : 146,
          justifyContent: "flex-end",
          overflow: "hidden",
        }}
      >
        {[78, 106, 134, 162, 190].map((size) => (
          <View
            key={size}
            pointerEvents="none"
            style={{
              position: "absolute",
              top: 30 - size / 2,
              right: 24 - size / 2,
              width: size,
              height: size,
              borderWidth: 1.5,
              borderRadius: size / 2,
              borderColor: "#FFFFFF22",
            }}
          />
        ))}
        {!!photos.length && (
          <>
            {full ? (
              <Gallery items={photos} name={p.Name} />
            ) : (
              <Photo {...photos[0]} />
            )}
            <LinearGradient
              pointerEvents="none"
              colors={["#0B0D1200", "#0B0D12E6"]}
              style={{
                position: "absolute",
                left: 0,
                right: 0,
                bottom: 0,
                height: 170,
              }}
            />
          </>
        )}
        <View pointerEvents="none" style={{ gap: 8 }}>
          <Text
            style={{
              color: "#FFFFFF",
              fontSize: 32,
              letterSpacing: -1,
              fontWeight: "700",
            }}
          >
            {p.Name}
          </Text>
          <Text style={{ fontSize: 16, lineHeight: 23, color: "#E5E2FB" }}>
            {["@" + p.Handle, p.City, p.Country].filter(Boolean).join("  ·  ")}
          </Text>
        </View>
      </LinearGradient>
      <View style={{ padding: 20, gap: 16 }}>
        {!!p.Shared?.length && (
          <View style={{ gap: 4 }}>
            <T tone="mint" bold>
              {p.Score}% taste overlap
            </T>
            <Text
              numberOfLines={full ? undefined : 2}
              style={{ fontSize: 15, color: c.muted, lineHeight: 21 }}
            >
              In common · {p.Shared.join(" · ")}
            </Text>
          </View>
        )}
        {!!p.Bio && (
          <Text
            numberOfLines={full ? undefined : 3}
            style={{ color: c.ink, fontSize: 17, lineHeight: 24 }}
          >
            {p.Bio}
          </Text>
        )}
        {!!p.Prompt && <T tone="accent">“{p.Prompt}”</T>}
        {full ? <Widgets list={p.Widgets} /> : <WidgetHint list={p.Widgets} />}
        {sections.slice(0, full ? 99 : photos.length ? 2 : 3).map(([k, v]) => {
          const Icon = [
            "movies",
            "shows",
            "film genres",
            "actors",
            "directors",
          ].includes(k)
            ? Clapperboard
            : k === "languages"
              ? Languages
              : k === "intentions"
                ? HeartHandshake
                : Music2;
          return (
            <View
              key={k}
              style={{ flexDirection: "row", alignItems: "center", gap: 14 }}
            >
              <Icon size={21} color={c.accent} />
              <View style={{ flex: 1, gap: 2 }}>
                <T tone="muted" size={13}>
                  {k[0].toUpperCase() + k.slice(1)}
                </T>
                <Text
                  numberOfLines={full ? undefined : 2}
                  style={{ color: c.ink, fontSize: 16, lineHeight: 22 }}
                >
                  {v.join(" · ")}
                </Text>
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}
