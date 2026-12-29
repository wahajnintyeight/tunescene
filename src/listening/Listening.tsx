import React, { useContext, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as Crypto from "expo-crypto";
import { Headphones } from "lucide-react-native";
import type { Request } from "../auth";
import type { Profile } from "../model";
import { Press } from "../motion";
import { Text } from "../text";
import { Bar, Empty, useBack, useColors } from "../ui";
import { explain, statusOf, type Room } from "./api";
import { Browse, type Choice } from "./Browse";
import { RoomScreen } from "./RoomScreen";
import { useListening } from "./state";

type Rooms = {
  // Picks the first song, then opens a room with this friend.
  start: (peer: Profile) => void;
  // Opens a room, joining it if need be.
  open: (id: string) => void;
  // Rooms still going. Undefined until the first answer.
  active?: string[];
};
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
  return (
    <Context.Provider value={value}>
      {/* What fills this stays clear of the status bar. */}
      <View style={{ flex: 1 }}>
        <View
          style={{ flex: 1 }}
          importantForAccessibility={covered ? "no-hide-descendants" : "auto"}
          accessibilityElementsHidden={covered}
        >
          {!shown && live.joined && (
            <Press
              accessibilityRole="button"
              accessibilityLabel="Return to the listening room"
              onPress={() => show(true)}
              style={{
                minHeight: 48,
                marginHorizontal: 12,
                marginTop: 4,
                borderRadius: 24,
                paddingHorizontal: 16,
                flexDirection: "row",
                alignItems: "center",
                gap: 10,
                backgroundColor: c.accent,
              }}
            >
              <Headphones size={18} color={c.on} />
              <Text
                numberOfLines={1}
                style={{
                  flex: 1,
                  fontSize: 14,
                  fontWeight: "600",
                  color: c.on,
                }}
              >
                {live.current?.Track.Title ?? "Listening room"}
              </Text>
              <Text style={{ fontSize: 14, fontWeight: "700", color: c.on }}>
                Return
              </Text>
            </Press>
          )}
          {children}
        </View>
        {covered && (
          <View style={[StyleSheet.absoluteFill, { backgroundColor: c.bg }]}>
            {peer ? (
              <Browse
                request={request}
                title={"Listen with " + peer.Name}
                back={() => ask(undefined)}
                choose={create}
              />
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
            ) : live.joined ? (
              <RoomScreen
                key={id}
                live={live}
                me={me}
                request={request}
                minimise={() => show(false)}
                left={left}
              />
            ) : (
              <Message back={() => show(false)} />
            )}
          </View>
        )}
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
