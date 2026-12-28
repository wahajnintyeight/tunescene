import React, { useState } from "react";
import Animated from "react-native-reanimated";
import { arrive } from "./motion";
import { View, TextInput, FlatList, KeyboardAvoidingView } from "react-native";
import { Avatar, eventTitle } from "./People";
import { useInfiniteQuery } from "@tanstack/react-query";
import {
  pickLimit,
  roomState,
  swapState,
  type Profile,
  type Event,
} from "./model";
import type { Request } from "./auth";
import { Bar, Btn, Note, T, Row, useColors, failure, useBack } from "./ui";
export type Send = (
  p: Profile,
  k: string,
  b?: string,
  room?: string,
) => Promise<void>;
export function Chat({
  peer,
  me,
  send,
  request,
  back,
}: {
  peer: Profile;
  me: Profile;
  send: Send;
  request: Request;
  back: () => void;
}) {
  const [body, set] = useState(""),
    [room, pick] = useState(""),
    [busy, wait] = useState(false),
    [secret, hide] = useState(false);
  const c = useColors();
  const q = useInfiniteQuery({
    queryKey: ["events", peer.ID],
    initialPageParam: "",
    queryFn: ({ pageParam }) =>
      request<Event[]>("/events?peer=" + peer.ID + "&before=" + pageParam),
    getNextPageParam: (p) => (p.length === 100 ? String(p[99].Seq) : undefined),
  });
  const events = q.data?.pages.flat() ?? [];
  const state = roomState(events, room);
  const category = events.find(
    (e) => e.Kind === "invite" && e.Room === room,
  )?.Body;
  const active = room && state.joined && !state.finished;
  const swap = swapState(events, room, me.ID);
  async function post(k: string, b = "", r = "") {
    wait(true);
    try {
      await send(peer, k, b, r);
      if (k === "message" || k === "recommend" || k === "pick") set("");
      if (k === "pick") hide(false);
      if (k === "join") pick(r);
      if (k === "finish") {
        pick("");
        hide(false);
      }
    } catch (e) {
      failure(e);
    } finally {
      wait(false);
    }
  }
  const last = events.find((e) => e.Kind !== "read");
  const shown = events.filter(
    (e) => e.Kind !== "read" && (!active || e.Room === room),
  );
  React.useEffect(() => {
    if (
      last &&
      last.Sender !== me.ID &&
      !events.some(
        (e) =>
          e.Kind === "read" &&
          e.Body === String(last.Seq) &&
          e.Sender === me.ID,
      )
    )
      void send(peer, "read", String(last.Seq)).catch(() => {});
  }, [last?.Seq]);
  useBack(() => {
    if (!active) return false;
    pick("");
    return true;
  });
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <Animated.View style={{ flex: 1 }} entering={arrive.push}>
        <Bar
          title={peer.Name}
          note={
            active ? (category ?? "Discovery") + " session" : "@" + peer.Handle
          }
          back={() => (active ? pick("") : back())}
          lead={<Avatar p={peer} size={36} />}
        />
        <View style={{ flex: 1, padding: 16, paddingTop: 4, gap: 10 }}>
          {q.isError ? (
            <Btn on={() => q.refetch()}>Retry conversation</Btn>
          ) : q.isLoading ? (
            <T>Loading…</T>
          ) : (
            <>
              <T tone="accent">
                {active ? "Your question" : "Invite to a session"}
              </T>
              {active ? (
                <>
                  <T>
                    {category === "Music"
                      ? "Which song would you put on repeat?"
                      : category === "Movies"
                        ? "Which movie would you love to see again for the first time?"
                        : "Which song would fit the ending of your favorite movie?"}
                  </T>
                  <Row>
                    <Btn on={() => post("react", "♥", room)} disabled={busy}>
                      ♥ React
                    </Btn>
                    <Btn on={() => post("finish", "", room)} disabled={busy}>
                      Finish
                    </Btn>
                    <Btn on={() => pick("")}>Chat</Btn>
                  </Row>
                  <View
                    accessibilityLabel="Blind swap"
                    style={{
                      backgroundColor: c.panel,
                      borderRadius: 22,
                      padding: 16,
                      gap: 8,
                    }}
                  >
                    <T tone="accent" size={13}>
                      Blind Swap
                    </T>
                    {swap.revealed ? (
                      <>
                        <Note>ta-da!</Note>
                        <T>You picked: {swap.mine?.Body}</T>
                        <T>
                          {peer.Name} picked: {swap.theirs?.Body}
                        </T>
                      </>
                    ) : swap.mine ? (
                      <T>
                        Locked in: {swap.mine.Body}. {peer.Name}'s pick appears
                        the moment they lock in theirs.
                      </T>
                    ) : (
                      <>
                        <T tone="muted">
                          Pick one in secret. Nobody sees either pick until you
                          have both locked in.
                        </T>
                        <Btn disabled={busy} on={() => hide(!secret)}>
                          {secret ? "Cancel blind pick" : "Make a blind pick"}
                        </Btn>
                      </>
                    )}
                  </View>
                </>
              ) : (
                <Row>
                  {["Music", "Movies", "Mixed"].map((k) => (
                    <Btn
                      small
                      key={k}
                      disabled={busy}
                      on={() => post("invite", k)}
                    >
                      {k}
                    </Btn>
                  ))}
                </Row>
              )}
              <FlatList
                style={{ flex: 1 }}
                // An inverted list draws its empty message upside down on Android.
                inverted={shown.length > 0}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{
                  gap: 10,
                  paddingVertical: 12,
                  ...(!shown.length && {
                    flexGrow: 1,
                    justifyContent: "flex-end",
                  }),
                }}
                data={shown}
                keyExtractor={(e) => String(e.Seq)}
                ListEmptyComponent={
                  <T tone="muted">Start with a favorite song or movie.</T>
                }
                ListFooterComponent={
                  q.hasNextPage ? (
                    <Btn on={() => q.fetchNextPage()}>Older messages</Btn>
                  ) : undefined
                }
                renderItem={({ item: e }) => {
                  const mine = e.Sender === me.ID,
                    s = roomState(events, e.Room);
                  return (
                    <Animated.View
                      // Only a message that has just been sent moves.
                      entering={
                        Date.now() - +new Date(e.Created) < 5000
                          ? arrive.rise
                          : undefined
                      }

                      key={e.Seq}
                      style={{
                        backgroundColor: mine ? c.accent + "26" : c.panel,
                        paddingHorizontal: 16,
                        paddingVertical: 12,
                        borderRadius: 22,
                        alignSelf: mine ? "flex-end" : "flex-start",
                        maxWidth: "90%",
                        gap: 6,
                      }}
                    >
                      <T tone={mine ? "accent" : "mint"} size={13}>
                        {mine ? "You" : peer.Name}
                        {e.Kind === "message"
                          ? ""
                          : " · " + eventTitle[e.Kind]}{" "}
                        ·{" "}
                        {new Date(e.Created).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </T>
                      {!!e.Body && <T>{e.Body}</T>}
                      {e.Kind === "invite" &&
                        !active &&
                        !s.finished &&
                        (s.joined ? (
                          <Btn on={() => pick(e.Room)}>Open session</Btn>
                        ) : !mine ? (
                          <Btn
                            disabled={busy}
                            on={() => post("join", "", e.Room)}
                          >
                            Join
                          </Btn>
                        ) : (
                          <T>Waiting for {peer.Name}</T>
                        ))}
                      {e.Kind === "finish" && (
                        <T>
                          Shared picks ·{" "}
                          {s.collection.join(" • ") || "No picks"}
                        </T>
                      )}
                      {mine &&
                        events.some(
                          (x) =>
                            x.Kind === "read" &&
                            x.Sender !== me.ID &&
                            Number(x.Body) >= e.Seq,
                        ) && (
                          <T size={12} tone="muted">
                            Read
                          </T>
                        )}
                    </Animated.View>
                  );
                }}
              />
              <View
                style={{ flexDirection: "row", gap: 10, alignItems: "center" }}
              >
                <TextInput
                  accessibilityLabel={
                    active
                      ? secret
                        ? "Secret pick"
                        : "Recommend something"
                      : "Message"
                  }
                  placeholder={
                    active
                      ? secret
                        ? "Your secret pick"
                        : "Recommend something"
                      : "Message"
                  }
                  placeholderTextColor={c.muted}
                  style={{
                    flex: 1,
                    minHeight: 50,
                    paddingHorizontal: 18,
                    color: c.ink,
                    backgroundColor: c.panel,
                    borderRadius: 25,
                    fontFamily: "Figtree",
                    fontSize: 16,
                  }}
                  value={body}
                  onChangeText={set}
                  maxLength={active && secret ? pickLimit : 500}
                />
                <Btn
                  primary
                  disabled={busy || !body.trim()}
                  on={() =>
                    post(
                      active ? (secret ? "pick" : "recommend") : "message",
                      body,
                      active ? room : "",
                    )
                  }
                >
                  {active && secret ? "Lock in" : "Send"}
                </Btn>
              </View>
            </>
          )}
        </View>
      </Animated.View>
    </KeyboardAvoidingView>
  );
}
