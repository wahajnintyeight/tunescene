import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  View,
} from "react-native";
import { useKeepAwake } from "expo-keep-awake";
import { useQuery } from "@tanstack/react-query";
import {
  LogOut,
  Music2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
} from "lucide-react-native";
import Animated from "react-native-reanimated";
import type { Request } from "../auth";
import type { Talk } from "../model";
import { arrive } from "../motion";
import { Avatar } from "../People";
import { Text } from "../text";
import { Bar, Btn, Empty, T, useBack, useColors } from "../ui";
import { credits, explain, type Order } from "./api";
import { Browse } from "./Browse";
import { Player, type Trouble } from "./Player";
import { Progress, Queued, Round } from "./RoomParts";
import type { Listening } from "./state";

const most = 10;

// The player stays at the top. What is below it changes, so the music carries
// on while someone looks for the next song.
export function RoomScreen({
  live,
  me,
  request,
  minimise,
  left,
}: {
  live: Listening;
  me: string;
  request: Request;
  minimise: () => void;
  left: () => void;
}) {
  const c = useColors();
  const { room, current, hosting, target, command } = live;
  const [view, show] = useState<"room" | "add" | "invite">("room");
  const [trouble, onTrouble] = useState<Trouble>();
  const [held, onHeld] = useState<"" | "paused" | "tap">("");
  const [failed, fail] = useState("");
  const [open, expand] = useState("");
  const [leaving, wait] = useState(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  // A dark screen would stop the music.
  useKeepAwake();
  useBack(() => {
    if (view === "room") minimise();
    else show("room");
    return true;
  });
  // Hosting can pass on while the host is still choosing.
  useEffect(() => {
    if (!hosting) show("room");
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
  const leave = () => {
    wait(true);
    void attempt(live.leave().then(left)).finally(() => {
      if (alive.current) wait(false);
    });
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
    <Animated.View
      entering={arrive.push}
      style={{ flex: 1, backgroundColor: c.bg }}
    >
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        {view === "room" && (
          <Bar
            title="Listening together"
            note={hosting ? "You’re the host" : host + " is the host"}
            back={minimise}
            menu={{ Icon: LogOut, label: "Leave the room", on: leave }}
          />
        )}
        {track && (
          <Player
            key="player"
            video={track.ID}
            entry={current.ID}
            playing={playing}
            position={room.At + ":" + room.Position}
            target={target}
            onEnded={(Entry) =>
              void command({ Command: "ended", Entry }).catch(() => {})
            }
            onTrouble={onTrouble}
            onHeld={onHeld}
          />
        )}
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
            back={() => show("room")}
            choose={(what) => command({ Command: "add", ...what })}
          />
        ) : view === "invite" ? (
          <>
            <Bar title="Invite a friend" back={() => show("room")} />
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
            data={room.Queue}
            keyExtractor={(e) => e.ID}
            contentContainerStyle={{ padding: 20, paddingTop: 12, gap: 4 }}
            ListHeaderComponent={
              <View style={{ gap: 12, marginBottom: 8 }}>
                {track && (
                  <View>
                    <Text
                      accessibilityRole="header"
                      numberOfLines={2}
                      style={{ fontSize: 20, fontWeight: "700", color: c.ink }}
                    >
                      {track.Title}
                    </Text>
                    <T size={15} tone="muted">
                      {credits(track)}
                    </T>
                    <Progress
                      target={target}
                      total={track.Duration}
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
                    style={{ flexDirection: "row" }}
                  >
                    {room.Members.slice(0, 5).map((m, i) => (
                      <View
                        key={m.Person.ID}
                        style={{
                          marginLeft: i ? -10 : 0,
                          opacity: m.State === "here" ? 1 : 0.4,
                        }}
                      >
                        <Avatar p={m.Person} size={36} />
                      </View>
                    ))}
                  </View>
                  <View style={{ flex: 1 }}>
                    <T size={14} tone="muted">
                      {company}
                    </T>
                  </View>
                  {hosting && room.Members.length < most && (
                    <Btn small on={() => show("invite")}>
                      Invite
                    </Btn>
                  )}
                </View>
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
                    <Btn small primary on={() => show("add")}>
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
      </KeyboardAvoidingView>
    </Animated.View>
  );
}
