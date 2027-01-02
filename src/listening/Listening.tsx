import React, { useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  ActivityIndicator,
  StyleSheet,
  View,
} from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as Crypto from "expo-crypto";
import * as Haptics from "expo-haptics";
import { Headphones, LogOut } from "lucide-react-native";
import type { Request } from "../auth";
import type { Profile } from "../model";
import { Lift, useLift } from "../lift";
import { Bar, Empty, useBack, useColors } from "../ui";
import { explain, statusOf, type Moment, type Room } from "./api";
import { Browse, type Choice } from "./Browse";
import { useGroove } from "./groove";
import { usePassing } from "./Moments";
import type { Trouble } from "./Player";
import { RoomScreen, type RoomView } from "./RoomScreen";
import { Stage } from "./Stage";
import { useListening } from "./state";
import { Glow } from "./Vibe";

type Rooms = {
  // Picks the first song, then opens a room with this friend.
  start: (peer: Profile) => void;
  // Opens a room, joining it if need be.
  open: (id: string) => void;
  // Rooms still going. Undefined until the first answer.
  active?: string[];
};
const none: Moment[] = [];
const Context = React.createContext<Rooms>({ start() {}, open() {} });
export const useRooms = () => useContext(Context);

// Holds the one room this phone is in, above every other screen, so going back
// to a chat does not end it.
export function ListeningProvider({
  request,
  me,
  children,
}: {
  request: Request;
  me: string;
  children: React.ReactNode;
}) {
  const c = useColors();
  const cache = useQueryClient();
  const [id, follow] = useState("");
  const [shown, show] = useState(false);
  const [peer, ask] = useState<Profile>();
  const [failed, fail] = useState("");
  const [view, turn] = useState<RoomView>("room");
  const [trouble, onTrouble] = useState<Trouble>();
  const [held, onHeld] = useState<"" | "paused" | "tap">("");
  const [problem, complain] = useState("");
  const [leaving, wait] = useState(false);
  // Where the page below the player begins, for the keyboard.
  const [top, measure] = useState(0);
  const lift = useLift();
  const live = useListening(request, me, id, shown);
  const rooms = useQuery({
    queryKey: ["rooms"],
    // This wraps the whole app, so an odd answer must not take it down.
    queryFn: async () => {
      const list = await request<Room[]>("/rooms");
      return Array.isArray(list) ? list : [];
    },
    refetchInterval: 20000,
    retry: false,
  });
  // After a restart, offer the room this member was in.
  const known = rooms.data?.find((r) =>
    r.Members.some((m) => m.Person.ID === me && m.State !== "invited"),
  )?.ID;
  useEffect(() => {
    if (!id && known) follow(known);
  }, [id, known]);

  // One nonce for each choice, however often it is tried, so lost replies cannot
  // open a second room.
  const tried = useRef({ choice: "", Nonce: "" });
  function start(p: Profile) {
    tried.current = { choice: "", Nonce: "" };
    ask(p);
  }
  function open(next: string) {
    // One room at a time.
    if (id && id !== next)
      void request("/rooms/" + id + "/leave", "POST").catch(() => {});
    fail("");
    complain("");
    turn("room");
    follow(next);
    show(true);
  }
  async function create(what: Choice) {
    const choice = JSON.stringify(what);
    if (tried.current.choice !== choice)
      tried.current = { choice, Nonce: Crypto.randomUUID() };
    const send = () =>
      request<Room>("/rooms", "POST", {
        Peer: peer!.ID,
        ...what,
        Nonce: tried.current.Nonce,
      });
    // It may have arrived although the reply did not.
    const room = await send().catch((e) => {
      if (statusOf(e) !== undefined) throw e;
      return send();
    });
    // Show it now. Without its Tag the next reply comes at once, for the clock.
    cache.setQueryData<Room>(["room", room.ID], { ...room, Tag: undefined });
    open(room.ID);
    ask(undefined);
    for (const key of ["rooms", "events", "chats"])
      void cache.invalidateQueries({ queryKey: [key] });
  }
  const enter = () =>
    live
      .enter()
      .then(() => cache.invalidateQueries({ queryKey: ["rooms"] }))
      .catch((e) => fail(explain(e)));
  // Opening a room is agreeing to be in it.
  const joining = shown && !!live.room && !live.joined;
  useEffect(() => {
    if (joining) void enter();
  }, [joining, id]);
  function left() {
    show(false);
    follow("");
    fail("");
    complain("");
    turn("room");
    onTrouble(undefined);
    onHeld("");
    cache.setQueryData<Room[]>(["rooms"], (all) =>
      all?.filter((r) => r.ID !== id),
    );
    void cache.invalidateQueries({ queryKey: ["rooms"] });
  }
  // A closed room that nobody is looking at just goes away.
  useEffect(() => {
    if (id && live.closed && !shown) left();
  }, [live.closed, shown]);

  const active = rooms.data?.map((r) => r.ID);
  const value = useMemo(() => ({ start, open, active }), [id, active?.join()]);
  const covered = shown || !!peer;
  const inside = live.joined && !live.closed;
  // The room itself is on screen.
  const full = shown && !peer && inside && !failed && !live.failed;
  const groove = useGroove(
    live.target,
    inside && live.room?.Status === "playing",
  );
  const passing = usePassing(
    live.room?.Moments ?? none,
    inside ? (live.current?.ID ?? "") : "",
    live.target,
  );
  const say = async (Entry: string, Position: number, Body: string) => {
    void Haptics.selectionAsync().catch(() => {});
    try {
      await live.mark(Entry, Position, Body);
      complain("");
      return true;
    } catch (e) {
      complain(
        statusOf(e) === 400
          ? "That song has left the queue."
          : "That wasn’t sent. " + explain(e),
      );
      return false;
    }
  };
  const leave = () => {
    if (leaving) return;
    wait(true);
    complain("");
    void live
      .leave()
      .then(left)
      .catch((e) => complain(explain(e)))
      .finally(() => wait(false));
  };
  const host = live.room?.Members.find((m) => m.Person.ID === live.room?.Host)
    ?.Person.Name;
  return (
    <Context.Provider value={value}>
      {/* What fills this stays clear of the status bar. */}
      <View style={{ flex: 1 }}>
        {full && <Glow groove={groove} />}
        {full && view === "room" && (
          <Bar
            title="Listening together"
            note={
              live.hosting
                ? "You’re the host"
                : (host ?? "The host") + " is the host"
            }
            back={() => show(false)}
            menu={{ Icon: LogOut, label: "Leave the room", on: leave }}
          />
        )}
        {inside && (
          <Stage
            live={live}
            full={full}
            groove={groove}
            passing={passing[passing.length - 1]?.Body ?? ""}
            open={() => {
              ask(undefined);
              show(true);
            }}
            say={say}
            onTrouble={onTrouble}
            onHeld={onHeld}
          />
        )}
        <View
          style={{ flex: 1 }}
          onLayout={(e) => measure(e.nativeEvent.layout.y)}
        >
          <Lift.Provider value={top}>
            <View
              // The room lets its light through, so this must not show.
              style={{ flex: 1, opacity: full ? 0 : 1 }}
              importantForAccessibility={
                covered ? "no-hide-descendants" : "auto"
              }
              accessibilityElementsHidden={covered}
            >
              {children}
            </View>
            {covered && (
              <View
                style={[
                  StyleSheet.absoluteFill,
                  { backgroundColor: full ? undefined : c.bg },
                ]}
              >
                {peer ? (
                  <KeyboardAvoidingView
                    style={{ flex: 1 }}
                    behavior="padding"
                    keyboardVerticalOffset={lift + top}
                  >
                    <Browse
                      request={request}
                      title={"Listen with " + peer.Name}
                      back={() => ask(undefined)}
                      choose={create}
                    />
                  </KeyboardAvoidingView>
                ) : live.closed ? (
                  <Message
                    title="This room has ended"
                    detail="Start a new one from the chat."
                    back={left}
                  />
                ) : failed || live.failed ? (
                  <Message
                    title="Couldn’t open the room"
                    detail={failed || "Check your connection and try again."}
                    back={left}
                    again={() => {
                      fail("");
                      if (failed) void enter();
                      else void live.refetch();
                    }}
                  />
                ) : full ? (
                  <RoomScreen
                    key={id}
                    live={live}
                    me={me}
                    request={request}
                    minimise={() => show(false)}
                    view={view}
                    turn={turn}
                    groove={groove}
                    passing={passing}
                    say={say}
                    trouble={trouble}
                    held={held}
                    failed={problem}
                    fail={complain}
                    leaving={leaving}
                  />
                ) : (
                  <Message back={() => show(false)} />
                )}
              </View>
            )}
          </Lift.Provider>
        </View>
      </View>
    </Context.Provider>
  );
}
// Without a title it is still opening.
function Message({
  title,
  detail,
  back,
  again,
}: {
  title?: string;
  detail?: string;
  back: () => void;
  again?: () => void;
}) {
  const c = useColors();
  useBack(() => {
    back();
    return true;
  });
  return (
    <>
      <Bar title="Listening together" back={back} />
      {title ? (
        <Empty
          Icon={Headphones}
          title={title}
          detail={detail}
          action={
            again
              ? { text: "Try again", on: again }
              : { text: "Close", on: back }
          }
        />
      ) : (
        <ActivityIndicator
          accessibilityLabel="Opening the room"
          style={{ flex: 1 }}
          color={c.accent}
        />
      )}
    </>
  );
}
