import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  View,
} from "react-native";
import { useQuery } from "@tanstack/react-query";
import {
  Music2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Plus,
  UserPlus,
} from "lucide-react-native";
import Animated from "react-native-reanimated";
import type { Request } from "../auth";
import { useLift } from "../lift";
import { chatList } from "../lists";
import { arrive } from "../motion";
import { Avatar } from "../People";
import { Text } from "../text";
import { Bar, Btn, Empty, T, useBack, useColors } from "../ui";
import { credits, explain, type Moment, type Order } from "./api";
import { Browse } from "./Browse";
import type { Groove } from "./groove";
import { Passing, Said, Say } from "./Moments";
import type { Trouble } from "./Player";
import { Progress, Queued, Round } from "./RoomParts";
import type { Listening } from "./state";
import { Bars, Nod } from "./Vibe";

const most = 10;
// First names once there are several, and never a long list.
const together = (names: string[]) => {
  if (names.length < 2) return names.join("");
  const first = names.map((n) => n.split(" ")[0]);
  return names.length === 2
    ? first.join(" and ")
    : first[0] + ", " + first[1] + " and " + (names.length - 2) + " more";
};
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
  failed: string;
  fail: (text: string) => void;
  leaving: boolean;
}) {
  const c = useColors();
  const lift = useLift();
  const { room, current, hosting, target, command } = live;
  const [open, expand] = useState("");
  // Tapped, whether or not the server has answered.
  const [asked, ask] = useState<string[]>([]);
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
    ...chatList(request),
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
    // Moving a song further often takes more than one step.
    if (o.Command !== "move") expand("");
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
    ? together(here) + (here.length === 1 ? " is here" : " are here")
    : away.length
      ? together(away) + " stepped away"
      : invited.length
        ? "Waiting for " + together(invited)
        : "Nobody else is here";
  const playing = room.Status === "playing";
  const playsAt = room.Queue.findIndex((e) => e.ID === room.Current);
  const track = current?.Track;
  const moments = room.Moments ?? [];
  const note = live.offline
    ? "Reconnecting… The room may have moved on."
    : trouble
      ? trouble.text + (hosting ? "" : " The others may still hear it.")
      : playing && held === "tap"
        ? "Press play in the video to join in."
        : playing && held === "paused"
          ? "Paused on your phone only. Press play in the video to catch up."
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
              hosting &&
              playing &&
              held === "paused" && (
                <Btn small on={() => order({ Command: "pause" })}>
                  Pause for everyone
                </Btn>
              )
            )}
          </View>
        )}
        {view === "add" ? (
          <Browse
            request={request}
            title="Add music"
            previewAdd
            back={() => turn("room")}
            choose={(what, tracks) =>
              command({ Command: "add", ...what }, tracks)
            }
          />
        ) : view === "invite" ? (
          <>
            <Bar title="Invite a friend" back={() => turn("room")} />
            <FlatList
              // Everybody keeps their place, so a second tap hits the right one.
              data={(friends.data ?? []).map((t) => t.Person)}
              extraData={[asked, room.Members]}
              keyExtractor={(p) => p.ID}
              contentContainerStyle={{ padding: 20, gap: 8, flexGrow: 1 }}
              ListEmptyComponent={
                friends.isLoading ? (
                  <ActivityIndicator color={c.accent} />
                ) : (
                  <T tone="muted">
                    {friends.isError
                      ? "Couldn’t load your friends. Go back and try again."
                      : "Friends you make will show up here."}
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
                  {asked.includes(p.ID) || person(p.ID) ? (
                    <T tone="muted" size={14}>
                      {["here", "away"].includes(
                        room.Members.find((m) => m.Person.ID === p.ID)?.State ??
                          "",
                      )
                        ? "In the room"
                        : "Invited"}
                    </T>
                  ) : (
                    room.Members.length + asked.length < most && (
                      <Btn
                        small
                        primary
                        Icon={UserPlus}
                        label={"Invite " + p.Name}
                        on={() => {
                          ask((all) => [...all, p.ID]);
                          fail("");
                          live
                            .invite(p.ID)
                            .catch((e) => {
                              if (alive.current)
                                fail(p.Name + " wasn’t invited. " + explain(e));
                            })
                            // From now on the room itself knows.
                            .finally(() => {
                              if (alive.current)
                                ask((all) => all.filter((x) => x !== p.ID));
                            });
                        }}
                      >
                        Invite
                      </Btn>
                    )
                  )}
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
                      <Bars
                        groove={groove}
                        count={26}
                        height={44}
                        width={5}
                        gap={6}
                      />
                    </View>
                    {/* Room for one is kept, so the page stays still. */}
                    <View style={{ height: 48, justifyContent: "center" }}>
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
                    <Btn small Icon={UserPlus} on={() => turn("invite")}>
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
                    <Btn small primary Icon={Plus} on={() => turn("add")}>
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
                next={
                  playsAt < 0 || index === playsAt || index === playsAt + 1
                    ? undefined
                    : index < playsAt
                      ? playsAt
                      : playsAt + 1
                }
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
