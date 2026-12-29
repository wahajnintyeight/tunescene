import React, { useContext, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Linking,
  Pressable,
  View,
  useWindowDimensions,
} from "react-native";
import { useQuery } from "@tanstack/react-query";
import {
  Music2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
} from "lucide-react-native";
import Animated from "react-native-reanimated";
import type { Request } from "../auth";
import type { Talk } from "../model";
import { Lift } from "../lift";
import { arrive } from "../motion";
import { Avatar } from "../People";
import { Text } from "../text";
import { Bar, Btn, Empty, T, useBack, useColors } from "../ui";
import { credits, explain, soundOnly, type Moment, type Order } from "./api";
import { Browse } from "./Browse";
import type { Groove } from "./groove";
import { Passing, Said, Say } from "./Moments";
import type { Trouble } from "./Player";
import { Progress, Queued, Round } from "./RoomParts";
import type { Listening } from "./state";
import { Bars, Deck, Nod } from "./Vibe";

const most = 10;
export type RoomView = "room" | "add" | "invite";

// Everything below the player. The player itself is in Stage, so the music
// carries on whatever happens here.
export function RoomScreen({
  live,
  me,
  request,
  minimise,
  view,
  turn,
  groove,
  passing,
  say,
  trouble,
  held,
  rejoin,
  failed,
  fail,
  leaving,
}: {
  live: Listening;
  me: string;
  request: Request;
  minimise: () => void;
  view: RoomView;
  turn: (to: RoomView) => void;
  groove: Groove;
  passing: Moment[];
  say: (Entry: string, Position: number, Body: string) => Promise<boolean>;
  trouble?: Trouble;
  held: "" | "paused" | "tap";
  // Back to where the room is, after pausing on this phone only.
  rejoin: () => void;
  failed: string;
  fail: (text: string) => void;
  leaving: boolean;
}) {
  const c = useColors();
  const lift = useContext(Lift);
  const { width } = useWindowDimensions();
  const { room, current, hosting, target, command } = live;
  const [open, expand] = useState("");
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  useBack(() => {
    if (view === "room") minimise();
    else turn("room");
    return true;
  });
  // Hosting can pass on while the host is still choosing.
  useEffect(() => {
    if (!hosting) turn("room");
  }, [hosting]);
  // What went wrong is no longer news once the room moves on.
  useEffect(() => fail(""), [room?.Version]);
  const friends = useQuery({
    queryKey: ["chats"],
    queryFn: () => request<Talk[]>("/chats"),
    enabled: view === "invite",
  });
  if (!room) return null;
  const attempt = (work: Promise<unknown>) => {
    fail("");
    return work.catch((e) => {
      if (alive.current) fail(explain(e));
    });
  };
  const order = (o: Order) => {
    expand("");
    void attempt(command(o));
  };
  const person = (id: string) =>
    room.Members.find((m) => m.Person.ID === id)?.Person;
  const host = person(room.Host)?.Name ?? "The host";
  const others = room.Members.filter((m) => m.Person.ID !== me);
  const names = (state: string) =>
    others.filter((m) => m.State === state).map((m) => m.Person.Name);
  const here = names("here"),
    away = names("away"),
    invited = names("invited");
  const company = here.length
    ? here.join(", ") + (here.length === 1 ? " is here" : " are here")
    : away.length
      ? away.join(", ") + " stepped away"
      : invited.length
        ? "Waiting for " + invited.join(", ")
        : "Nobody else is here";
  const playing = room.Status === "playing";
  const track = current?.Track;
  const sound = !!track && soundOnly(track);
  const moments = room.Moments ?? [];
  const note = live.offline
    ? "Reconnecting… The room may have moved on."
    : trouble
      ? trouble.text + (hosting ? "" : " The others may still hear it.")
      : playing && held === "tap"
        ? "Press play in the video to join in."
        : playing && held === "paused"
          ? sound
            ? "Paused on your phone only."
            : "Paused on your phone only. Press play in the video to catch up."
          : "";
  return (
    <Animated.View entering={arrive.push} style={{ flex: 1 }}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior="padding"
        keyboardVerticalOffset={lift}
      >
        {!!(failed || (note && track)) && (
          <View
            accessibilityLiveRegion="polite"
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 10,
              paddingHorizontal: 20,
              paddingVertical: 8,
            }}
          >
            <View style={{ flex: 1 }}>
              <T size={14} tone={failed || trouble ? "rose" : "accent"}>
                {failed || note}
              </T>
            </View>
            {!failed && hosting && trouble?.code !== undefined ? (
              <Btn small on={() => order({ Command: "next" })}>
                Skip song
              </Btn>
            ) : (
              !failed &&
              !trouble &&
              playing &&
              held === "paused" && (
                <>
                  {sound && (
                    <Btn small primary on={rejoin}>
                      Catch up
                    </Btn>
                  )}
                  {hosting && (
                    <Btn small on={() => order({ Command: "pause" })}>
                      Pause for everyone
                    </Btn>
                  )}
                </>
              )
            )}
          </View>
        )}
        {view === "add" ? (
          <Browse
            request={request}
            title="Add music"
            back={() => turn("room")}
            choose={(what) => command({ Command: "add", ...what })}
          />
        ) : view === "invite" ? (
          <>
            <Bar title="Invite a friend" back={() => turn("room")} />
            <FlatList
              data={(friends.data ?? [])
                .map((t) => t.Person)
                .filter((p) => !person(p.ID))}
              keyExtractor={(p) => p.ID}
              contentContainerStyle={{ padding: 20, gap: 8, flexGrow: 1 }}
              ListEmptyComponent={
                friends.isLoading ? (
                  <ActivityIndicator color={c.accent} />
                ) : (
                  <T tone="muted">
                    {friends.isError
                      ? "Couldn’t load your friends. Go back and try again."
                      : "Everyone you’re friends with is already invited."}
                  </T>
                )
              }
              renderItem={({ item: p }) => (
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 12,
                  }}
                >
                  <Avatar p={p} size={44} />
                  <View style={{ flex: 1 }}>
                    <T bold>{p.Name}</T>
                  </View>
                  <Btn
                    small
                    primary
                    label={"Invite " + p.Name}
                    on={() => void attempt(live.invite(p.ID))}
                  >
                    Invite
                  </Btn>
                </View>
              )}
            />
          </>
        ) : (
          <FlatList
            style={{ flex: 1 }}
            keyboardShouldPersistTaps="handled"
            data={room.Queue}
            keyExtractor={(e) => e.ID}
            contentContainerStyle={{ padding: 20, paddingTop: 12, gap: 4 }}
            ListHeaderComponent={
              <View style={{ gap: 12, marginBottom: 8 }}>
                {track && (
                  <View style={{ gap: 6 }}>
                    <View style={{ alignItems: "center" }}>
                      {sound ? (
                        <Deck
                          uri={track.Artwork}
                          size={Math.min(270, width * 0.68)}
                          groove={groove}
                        />
                      ) : (
                        <Bars
                          groove={groove}
                          count={26}
                          height={44}
                          width={5}
                          gap={6}
                        />
                      )}
                    </View>
                    {/* Room for one is kept, so the page stays still. */}
                    <View style={{ minHeight: 38, justifyContent: "center" }}>
                      <Passing list={passing} who={person} />
                    </View>
                    <Text
                      accessibilityRole="header"
                      numberOfLines={2}
                      style={{
                        fontSize: 22,
                        fontWeight: "700",
                        color: c.ink,
                        textAlign: "center",
                      }}
                    >
                      {track.Title}
                    </Text>
                    <Text
                      style={{
                        fontSize: 15,
                        color: c.muted,
                        textAlign: "center",
                      }}
                    >
                      {credits(track)}
                    </Text>
                    {sound &&
                      !!track.Link?.startsWith("https://audius.co/") && (
                        <Pressable
                          accessibilityRole="link"
                          hitSlop={12}
                          onPress={() =>
                            void Linking.openURL(track.Link!).catch(() => {})
                          }
                        >
                          <Text
                            style={{
                              fontSize: 12,
                              color: c.accent,
                              textAlign: "center",
                            }}
                          >
                            On Audius · Open Music License
                          </Text>
                        </Pressable>
                      )}
                    <Progress
                      target={target}
                      total={track.Duration}
                      marks={moments
                        .filter((m) => m.Entry === current.ID)
                        .map((m) => m.At)}
                      seek={
                        hosting
                          ? (Position) => order({ Command: "seek", Position })
                          : undefined
                      }
                    />
                  </View>
                )}
                {hosting && track && (
                  <View
                    style={{
                      flexDirection: "row",
                      justifyContent: "center",
                      alignItems: "center",
                      gap: 24,
                    }}
                  >
                    <Round
                      Icon={SkipBack}
                      label="Previous song"
                      disabled={live.busy}
                      on={() => order({ Command: "previous" })}
                    />
                    <Round
                      big
                      Icon={playing ? Pause : Play}
                      label={
                        playing ? "Pause for everyone" : "Play for everyone"
                      }
                      disabled={live.busy}
                      on={() => order({ Command: playing ? "pause" : "play" })}
                    />
                    <Round
                      Icon={SkipForward}
                      label="Next song"
                      disabled={live.busy}
                      on={() => order({ Command: "next" })}
                    />
                  </View>
                )}
                {!hosting && track && !playing && (
                  <T size={14} tone="muted">
                    {room.Status === "ended"
                      ? "That was the last song."
                      : host + " paused the music."}
                  </T>
                )}
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 10,
                  }}
                >
                  <View
                    importantForAccessibility="no-hide-descendants"
                    accessibilityElementsHidden
                    style={{ flexDirection: "row", paddingTop: 6 }}
                  >
                    {room.Members.slice(0, 5).map((m, i) => (
                      <Nod
                        key={m.Person.ID}
                        p={m.Person}
                        here={m.State === "here"}
                        i={i}
                        groove={groove}
                      />
                    ))}
                  </View>
                  <View style={{ flex: 1 }}>
                    <T size={14} tone="muted">
                      {company}
                    </T>
                  </View>
                  {hosting && room.Members.length < most && (
                    <Btn small on={() => turn("invite")}>
                      Invite
                    </Btn>
                  )}
                </View>
                {current && (
                  <Said
                    moments={moments}
                    entry={current.ID}
                    who={person}
                    jump={
                      hosting
                        ? (Position) => order({ Command: "seek", Position })
                        : undefined
                    }
                  />
                )}
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                  }}
                >
                  <T size={14} tone="muted" bold>
                    {"Queue" +
                      (room.Queue.length ? ` · ${room.Queue.length}` : "")}
                  </T>
                  {hosting && (
                    <Btn small primary on={() => turn("add")}>
                      Add music
                    </Btn>
                  )}
                </View>
              </View>
            }
            ListEmptyComponent={
              <Empty
                Icon={Music2}
                title="Nothing queued yet"
                detail={
                  hosting
                    ? "Add a song and it starts for everyone."
                    : host + " is choosing the music."
                }
              />
            }
            ListFooterComponent={
              leaving ? <ActivityIndicator color={c.accent} /> : undefined
            }
            renderItem={({ item, index }) => (
              <Queued
                entry={item}
                index={index}
                last={index === room.Queue.length - 1}
                current={item.ID === room.Current}
                by={item.By === me ? "You" : (person(item.By)?.Name ?? "")}
                hosting={hosting}
                open={open === item.ID}
                toggle={() => expand(open === item.ID ? "" : item.ID)}
                order={order}
              />
            )}
          />
        )}
        {view === "room" && current && (
          <Say target={target} entry={current.ID} say={say} />
        )}
      </KeyboardAvoidingView>
    </Animated.View>
  );
}
