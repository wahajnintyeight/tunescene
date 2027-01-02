import { fixedColors } from "./theme";
import React, { memo } from "react";
import { View, useWindowDimensions } from "react-native";
import { Text } from "./text";
import { Press } from "./motion";
import { LinearGradient } from "expo-linear-gradient";
import {
  ChevronRight,
  ChevronUp,
  Music2,
  Clapperboard,
  Languages,
  HeartHandshake,
  X,
  type LucideIcon,
} from "lucide-react-native";
import { Btn, Count, T, useColors } from "./ui";
import {
  clock,
  dayName,
  favorites,
  messageText,
  pickFor,
  type MusicPick,
  type Profile,
  type Talk,
} from "./model";
import type { Pending } from "./outbox";
import { Gallery, Photo, type Picture } from "./images";
import { Widgets } from "./Widgets";
import { SpotifyPicks } from "./Spotify";
import { Art } from "./listening/Browse";

const covers = [
  [fixedColors.hex48347C, fixedColors.hex21234A],
  [fixedColors.hex185A60, fixedColors.hex1B264B],
  [fixedColors.hex773553, fixedColors.hex402B63],
  [fixedColors.hex424990, fixedColors.hex233456],
] as const;
export function colors(p: Profile) {
  return covers[(p.Name.codePointAt(0) ?? 0) % covers.length];
}
const initials = (p: Profile) =>
  p.Name.split(/\s+/)
    .slice(0, 2)
    .map((x) => Array.from(x)[0])
    .join("")
    .toUpperCase();
export function Avatar({
  p,
  size = 48,
  online = false,
  ring,
}: {
  p: Profile;
  size?: number;
  // Marks someone who has the app open. Say so to screen readers too.
  online?: boolean;
  // What is behind the picture, to cut the dot out of it.
  ring?: string;
}) {
  const c = useColors();
  const face = (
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
        style={{
          fontSize: size * 0.4,
          color: fixedColors.hexF8F7FF,
          fontWeight: "700",
        }}
      >
        {initials(p)}
      </Text>
      <Photo id={p.Photos?.[0]} />
    </LinearGradient>
  );
  if (!online) return face;
  const dot = Math.max(16, Math.round(size * 0.3));
  // Centered on the edge of the circle, halfway between right and bottom.
  const inset = Math.round(size * 0.146 - dot / 2);
  return (
    <View>
      {face}
      <View
        style={{
          position: "absolute",
          right: inset,
          bottom: inset,
          width: dot,
          height: dot,
          borderRadius: dot / 2,
          borderWidth: 3,
          borderColor: ring ?? c.panel,
          backgroundColor: c.online,
        }}
      />
    </View>
  );
}
export const place = (p: Profile) =>
  [p.City, p.Country].filter(Boolean).join(", ");
// First look in Discover: a face, and what there is to talk about. The rest
// waits until the member opens the profile.
export const Cover = memo(function Cover({ p }: { p: Profile }) {
  const shared = p.Shared ?? [];
  const picks = shared.length ? shared.slice(0, 3) : favorites(p, 3);
  return (
    <LinearGradient
      colors={colors(p)}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      // Takes whatever height the screen leaves, so the buttons below stay visible.
      style={{
        flex: 1,
        borderRadius: 28,
        overflow: "hidden",
        justifyContent: "flex-end",
      }}
    >
      <View
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          bottom: 60,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Text
          style={{
            fontSize: 120,
            fontWeight: "700",
            color: fixedColors.hexFFFFFF40,
          }}
        >
          {initials(p)}
        </Text>
      </View>
      <Photo id={p.Photos?.[0]} />
      <LinearGradient
        colors={[fixedColors.hex0B0D1200, fixedColors.hex0B0D12E6]}
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 0,
          height: 300,
        }}
      />
      <View
        style={{
          padding: 20,
          flexDirection: "row",
          alignItems: "flex-end",
          gap: 12,
        }}
      >
        <View style={{ flex: 1, gap: 4 }}>
          <Text
            numberOfLines={2}
            style={{
              color: fixedColors.hexFFFFFF,
              fontSize: 32,
              letterSpacing: -1,
              fontWeight: "700",
            }}
          >
            {p.Name}
          </Text>
          {!!place(p) && (
            <Text
              numberOfLines={1}
              style={{
                fontSize: 16,
                lineHeight: 23,
                color: fixedColors.hexE5E2FB,
              }}
            >
              {place(p)}
            </Text>
          )}
          {p.Relation === "incoming" && (
            <Text
              style={{
                fontSize: 15,
                fontWeight: "600",
                color: fixedColors.hex5EEAD4,
              }}
            >
              Wants to connect
            </Text>
          )}
          {!!picks.length && (
            <View style={{ gap: 8, marginTop: 6 }}>
              <Text
                style={{
                  fontSize: 14,
                  fontWeight: "600",
                  color: shared.length
                    ? fixedColors.hex5EEAD4
                    : fixedColors.hexE5E2FB,
                }}
              >
                {shared.length
                  ? "You both like" +
                    (p.Score ? ` · ${p.Score}% taste overlap` : "")
                  : "Into"}
              </Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {[
                  ...picks,
                  ...(shared.length > 3 ? [`+${shared.length - 3}`] : []),
                ].map((x) => (
                  <Text
                    key={x}
                    numberOfLines={1}
                    style={{
                      maxWidth: "100%",
                      overflow: "hidden",
                      paddingHorizontal: 12,
                      paddingVertical: 6,
                      borderRadius: 16,
                      backgroundColor: fixedColors.hexFFFFFF2E,
                      fontSize: 15,
                      fontWeight: "600",
                      color: fixedColors.hexFFFFFF,
                    }}
                  >
                    {x}
                  </Text>
                ))}
              </View>
            </View>
          )}
        </View>
        <View
          style={{
            width: 44,
            height: 44,
            borderRadius: 22,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: fixedColors.hexFFFFFF2E,
          }}
        >
          <ChevronUp color={fixedColors.hexFFFFFF} size={24} />
        </View>
      </View>
    </LinearGradient>
  );
});
export const eventTitle: Record<string, string> = {
  message: "Message",
  invite: "Session invitation",
  listen: "Listening room",
  join: "Joined the session",
  recommend: "Recommendation",
  react: "Reaction",
  pick: "Blind pick",
  finish: "Session complete",
};
export function PersonRow({
  p,
  at,
  talk,
  online = talk?.Online,
  unsent,
  quick,
  decline,
  on,
  onPressIn,
}: {
  p: Profile;
  // The list it is in.
  at: "search" | "connections" | "chats" | "friends";
  talk?: Talk;
  // Has the app open.
  online?: boolean;
  // The newest message still on its way, or that failed.
  unsent?: Pending;
  // The likeliest next step, without opening the profile.
  quick?: {
    text: string;
    Icon: LucideIcon;
    disabled?: boolean;
    on: () => void;
  };
  // Turns down a request.
  decline?: () => void;
  on: () => void;
  onPressIn?: () => void;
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
  const last = talk?.Last,
    unread = talk?.Unread ?? 0;
  const day = last && dayName(last.Created);
  const detail =
    at === "chats"
      ? unsent
        ? (unsent.state === "failed" ? "Not sent: " : "You: ") +
          (unsent.Body ||
            (unsent.File?.type.startsWith("image/")
              ? "Photo"
              : unsent.File?.name || ""))
        : last
          ? (last.Sender === p.ID ? "" : "You: ") +
            (last.Kind === "message"
              ? messageText(last)
              : eventTitle[last.Kind] + (last.Body ? " · " + last.Body : ""))
          : "Start chatting"
      : at === "connections"
        ? p.Relation === "incoming"
          ? p.Shared?.length
            ? "You both like " + p.Shared.slice(0, 2).join(" and ")
            : favorites(p, 2).length
              ? "Into " + favorites(p, 2).join(" and ")
              : place(p) || status
          : status
        : at === "friends"
          ? p.Shared?.length
            ? "You both like " + p.Shared.slice(0, 2).join(" and ")
            : place(p) || "@" + p.Handle
          : [status, p.Country, ...(p.Shared ?? []).slice(0, 2)]
              .filter(Boolean)
              .join(" · ");
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        paddingRight: 14,
        borderRadius: 20,
        backgroundColor: c.panel,
      }}
    >
      <Press
        accessibilityRole="button"
        accessibilityLabel={
          p.Name +
          " · " +
          (at === "search"
            ? "@" + p.Handle
            : (at === "connections" && p.Relation === "incoming"
                ? status + " · "
                : "") + detail) +
          (online ? " · Online" : "") +
          (unread ? ` · ${unread} unread` : "")
        }
        onPress={on}
        onPressIn={onPressIn}
        style={{
          flex: 1,
          paddingVertical: 12,
          paddingLeft: 14,
          flexDirection: "row",
          alignItems: "center",
          gap: 14,
        }}
      >
        <Avatar p={p} online={online} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text
            numberOfLines={1}
            style={{ fontSize: 18, color: c.ink, fontWeight: "600" }}
          >
            {p.Name}
            {at === "search" && (
              <Text style={{ color: c.muted, fontWeight: "400", fontSize: 14 }}>
                {" "}
                @{p.Handle}
              </Text>
            )}
          </Text>
          <Text
            numberOfLines={at === "chats" ? 1 : 2}
            style={{
              fontSize: 15,
              lineHeight: 21,
              fontWeight: unread ? "600" : "400",
              color:
                unsent?.state === "failed"
                  ? c.rose
                  : unread
                    ? c.ink
                    : p.Relation === "incoming"
                      ? c.mint
                      : c.muted,
            }}
          >
            {detail || "View profile"}
          </Text>
        </View>
        {at === "search" && !!p.Score && (
          <T tone="mint" size={14} bold>
            {p.Score}%
          </T>
        )}
        {last ? (
          <View style={{ alignItems: "flex-end", gap: 6, minHeight: 42 }}>
            <T size={13} tone={unread ? "accent" : "muted"}>
              {day === "Today" ? clock(last.Created) : day}
            </T>
            {!!unread && <Count n={unread} />}
          </View>
        ) : (
          !quick && <ChevronRight color={c.muted} size={18} />
        )}
      </Press>
      {quick && (
        <Btn
          small
          primary
          Icon={quick.Icon}
          label={quick.text + " " + p.Name}
          disabled={quick.disabled}
          on={quick.on}
        >
          {quick.text}
        </Btn>
      )}
      {decline && (
        <Press
          accessibilityRole="button"
          accessibilityLabel={"Decline " + p.Name}
          disabled={quick?.disabled}
          hitSlop={6}
          onPress={decline}
          style={{
            width: 36,
            height: 36,
            borderRadius: 18,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: c.soft,
          }}
        >
          <X size={18} color={c.ink} />
        </Press>
      )}
    </View>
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
const screenTags = [
  "movies",
  "shows",
  "film genres",
  "actors",
  "directors",
  "watched",
  "watchlist",
];
export const tagSections = (p: Profile, own = false) =>
  Object.entries(p.Tags ?? {})
    .filter(
      ([k, v]) =>
        v.length &&
        (own ||
          (!p.Hidden?.includes(k) && !["watched", "watchlist"].includes(k))),
    )
    .sort(
      ([a], [b]) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99),
    );
// Picks both people share are mint and bold, so color is not the only cue.
function Chip({ text, match }: { text: string; match: boolean }) {
  const c = useColors();
  return (
    <View
      style={{
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: match ? c.mint : c.line,
        backgroundColor: c.bg,
      }}
    >
      <T size={15} bold={match} tone={match ? "mint" : "ink"}>
        {text}
      </T>
    </View>
  );
}
function MusicCover({
  pick,
  name,
  match,
}: {
  pick: MusicPick;
  name: string;
  match: boolean;
}) {
  const c = useColors();
  const round = pick.Kind === "artists";
  return (
    <View
      accessible
      accessibilityLabel={[name, pick.By, match && "you both picked this"]
        .filter(Boolean)
        .join(", ")}
      style={{ width: 76, gap: 4, alignItems: "center" }}
    >
      <View
        style={{
          padding: 2,
          borderWidth: 2,
          borderRadius: round ? 38 : 14,
          borderColor: match ? c.mint : "transparent",
        }}
      >
        <Art uri={pick.Artwork} size={68} round={round} />
      </View>
      <Text
        numberOfLines={1}
        style={{
          fontSize: 12,
          fontWeight: match ? "700" : "500",
          color: match ? c.mint : c.ink,
        }}
      >
        {name}
      </Text>
    </View>
  );
}
// More than this is a wall of pictures. The rest are named below.
const coversShown = 6;
export function TagSection({
  name,
  items,
  picks,
  shared,
  note,
}: {
  name: string;
  items: string[];
  // Covers for music.
  picks?: MusicPick[] | null;
  // Go sends null when nothing is shared.
  shared?: string[] | null;
  note?: string;
}) {
  const c = useColors();
  const common = new Set((shared ?? []).map((s) => s.trim().toLowerCase()));
  const match = (x: string) => common.has(x.trim().toLowerCase());
  const art = items
    .filter((x) => pickFor(picks, name, x)?.Artwork)
    .sort((a, b) => Number(match(b)) - Number(match(a)))
    .slice(0, coversShown);
  const Icon = screenTags.includes(name)
    ? Clapperboard
    : name === "languages"
      ? Languages
      : name === "intentions"
        ? HeartHandshake
        : Music2;
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Icon size={16} color={c.accent} />
        <T tone="muted" size={14}>
          {name[0].toUpperCase() + name.slice(1) + (note ? " · " + note : "")}
        </T>
      </View>
      {!!art.length && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          {art.map((x) => (
            <MusicCover
              key={x}
              name={x}
              pick={pickFor(picks, name, x)!}
              match={match(x)}
            />
          ))}
        </View>
      )}
      {items.length > art.length && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {items
            .filter((x) => !art.includes(x))
            .map((x) => (
              <Chip key={x} text={x} match={match(x)} />
            ))}
        </View>
      )}
    </View>
  );
}
export function Card({
  p,
  drafts = [],
}: {
  p: Profile;
  // Photos picked during onboarding that are still on this device.
  drafts?: Picture[];
}) {
  const c = useColors();
  const height = useWindowDimensions().height;
  const photos: Picture[] = [
    ...(p.Photos ?? []).map((id) => ({ id, caption: p.Captions?.[id] })),
    ...drafts,
  ];
  const sections = tagSections(p);
  return (
    <View
      style={{ backgroundColor: c.panel, borderRadius: 28, overflow: "hidden" }}
    >
      <LinearGradient
        colors={colors(p)}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          padding: 22,
          gap: 8,
          minHeight: photos.length ? Math.max(240, height * 0.5) : 146,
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
              borderColor: fixedColors.hexFFFFFF22,
            }}
          />
        ))}
        {!!photos.length && (
          <>
            <Gallery items={photos} name={p.Name} />
            <LinearGradient
              pointerEvents="none"
              colors={[fixedColors.hex0B0D1200, fixedColors.hex0B0D12E6]}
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
            numberOfLines={2}
            adjustsFontSizeToFit
            minimumFontScale={0.6}
            style={{
              color: fixedColors.hexFFFFFF,
              fontSize: 32,
              letterSpacing: -1,
              fontWeight: "700",
            }}
          >
            {p.Name}
          </Text>
          <Text
            style={{
              fontSize: 16,
              lineHeight: 23,
              color: fixedColors.hexE5E2FB,
            }}
          >
            {["@" + p.Handle, p.City, p.Country].filter(Boolean).join("  ·  ")}
          </Text>
        </View>
      </LinearGradient>
      <View style={{ padding: 20, gap: 16 }}>
        {p.Shared?.length ? (
          <View style={{ gap: 8 }}>
            <T size={20}>You both like</T>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {p.Shared.map((x) => (
                <Chip key={x} text={x} match />
              ))}
            </View>
            {!!p.Score && (
              <T tone="mint" size={14} bold>
                {p.Score}% taste overlap
              </T>
            )}
          </View>
        ) : (
          // Only on someone else's profile.
          !!p.Relation && (
            <T tone="muted" size={15}>
              {p.Relation === "friends"
                ? "No picks in common yet. A session is a good way to find one."
                : "No picks in common yet."}
            </T>
          )
        )}
        {!!p.Bio && (
          <Text style={{ color: c.ink, fontSize: 17, lineHeight: 24 }}>
            {p.Bio}
          </Text>
        )}
        {!!p.Prompt && <T tone="accent">“{p.Prompt}”</T>}
        <Widgets list={p.Widgets} />
        <SpotifyPicks taste={p.Spotify} />
        {sections.map(([k, v]) => (
          <TagSection
            key={k}
            name={k}
            items={v}
            picks={p.Music}
            shared={p.Shared}
          />
        ))}
      </View>
    </View>
  );
}
