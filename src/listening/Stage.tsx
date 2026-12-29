import React from "react";
import { View } from "react-native";
import { useKeepAwake } from "expo-keep-awake";
import { Headphones } from "lucide-react-native";
import { Press } from "../motion";
import { Text } from "../text";
import { useColors } from "../ui";
import { credits } from "./api";
import type { Groove } from "./groove";
import { Cheer } from "./Moments";
import { Player, type Trouble } from "./Player";
import type { Listening } from "./state";
import { Bars, warm } from "./Vibe";

// A dark screen would stop the video, and with it the music.
function Awake() {
  useKeepAwake();
  return null;
}

// Where the music lives. It stays mounted while the member moves around the
// app, so nothing they open stops the song. YouTube's video has to stay in
// sight, so away from the room it becomes a small one at the top.
export function Stage({
  live,
  full,
  groove,
  passing,
  open,
  say,
  onTrouble,
  onHeld,
}: {
  live: Listening;
  // The room itself is on screen.
  full: boolean;
  groove: Groove;
  // What the song is passing, if anything.
  passing: string;
  open: () => void;
  say: (Entry: string, Position: number, Body: string) => Promise<boolean>;
  onTrouble: (trouble: Trouble | undefined) => void;
  onHeld: (held: "" | "paused" | "tap") => void;
}) {
  const c = useColors();
  const { room, current, target, command } = live;
  const track = current?.Track;
  const shared = room &&
    current && {
      entry: current.ID,
      playing: room.Status === "playing",
      position: room.At + ":" + room.Position,
      target,
      onEnded: (Entry: string) => {
        if (!Entry.includes(":"))
          void command({ Command: "ended", Entry }).catch(() => {});
      },
      onTrouble,
      onHeld,
    };
  const cheer = (e: string) => {
    if (current) void say(current.ID, target(), e);
  };
  return (
    <View
      style={
        full
          ? undefined
          : {
              flexDirection: "row",
              alignItems: "stretch",
              backgroundColor: c.panel,
              borderBottomWidth: 1,
              borderBottomColor: warm[1],
            }
      }
    >
      {track && shared && (
        <>
          <Awake />
          <Player key="video" {...shared} video={track.ID} small={!full} />
        </>
      )}
      {!full && (
        <View
          style={
            track
              ? { flex: 1, padding: 12, justifyContent: "space-between" }
              : {
                  flex: 1,
                  minHeight: 60,
                  paddingHorizontal: 12,
                  flexDirection: "row",
                  alignItems: "center",
                }
          }
        >
          <Press
            accessibilityRole="button"
            accessibilityLabel="Return to the listening room"
            onPress={open}
            style={{
              flex: track ? undefined : 1,
              minHeight: 48,
              flexDirection: "row",
              alignItems: "center",
              gap: 10,
            }}
          >
            {!track && <Headphones size={20} color={c.accent} />}
            <View style={{ flex: 1, gap: 2 }}>
              <Text
                numberOfLines={track ? 2 : 1}
                style={{ fontSize: 15, fontWeight: "700", color: c.ink }}
              >
                {track?.Title ?? "Listening room"}
              </Text>
              <Text
                numberOfLines={track ? 2 : 1}
                style={{
                  fontSize: 13,
                  color: passing ? c.accent : c.muted,
                }}
              >
                {passing ||
                  (track ? credits(track) : "Tap to choose some music")}
              </Text>
            </View>
          </Press>
          {track && <Bars groove={groove} count={14} height={26} />}
          {track && (
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
              }}
            >
              <Cheer e="🔥" on={() => cheer("🔥")} />
              <Cheer e="❤️" on={() => cheer("❤️")} />
              <Cheer e="😮" on={() => cheer("😮")} />
            </View>
          )}
        </View>
      )}
    </View>
  );
}
