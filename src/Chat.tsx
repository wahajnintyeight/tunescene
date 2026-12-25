import React, { useState } from "react";
import {
  View,
  TextInput,
  FlatList,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { Avatar, eventTitle } from "./People";
import { useInfiniteQuery } from "@tanstack/react-query";
import { roomState, type Profile, type Event } from "./model";
import type { Request } from "./auth";
import { Btn, T, Row, useColors, failure, useBack } from "./ui";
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
    [busy, wait] = useState(false);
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
  async function post(k: string, b = "", r = "") {
    wait(true);
    try {
      await send(peer, k, b, r);
      if (k === "message" || k === "recommend") set("");
      if (k === "join") pick(r);
      if (k === "finish") pick("");
    } catch (e) {
      failure(e);
    } finally {
      wait(false);
    }
  }
  const last = events.find((e) => e.Kind !== "read");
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
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={{ flex: 1, padding: 16, gap: 10 }}
    >
      <Row>
        <Btn on={() => (active ? pick("") : back())}>← Back</Btn>
        <Avatar p={peer} size={40} />
        <T size={22}>{peer.Name}</T>
      </Row>
      {q.isError ? (
        <Btn on={() => q.refetch()}>Retry conversation</Btn>
      ) : q.isLoading ? (
        <T>Loading…</T>
      ) : (
        <>
          <T tone="accent">
            {active
              ? (category ?? "Discovery").toUpperCase() + " SESSION"
              : "INVITE TO A SESSION"}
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
            </>
          ) : (
            <Row>
              {["Music", "Movies", "Mixed"].map((k) => (
                <Btn key={k} disabled={busy} on={() => post("invite", k)}>
                  {k}
                </Btn>
              ))}
            </Row>
          )}
          <FlatList
            style={{ flex: 1 }}
            inverted
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ gap: 10, paddingVertical: 12 }}
            data={events.filter(
              (e) => e.Kind !== "read" && (!active || e.Room === room),
            )}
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
                <View
                  key={e.Seq}
                  style={{
                    backgroundColor: mine ? c.accent + "26" : c.panel,
                    padding: 14,
                    borderRadius: 16,
                    alignSelf: mine ? "flex-end" : "flex-start",
                    maxWidth: "90%",
                    gap: 6,
                  }}
                >
                  <T tone={mine ? "accent" : "mint"} size={13}>
                    {mine ? "You" : peer.Name}
                    {e.Kind === "message"
                      ? ""
                      : " · " + eventTitle[e.Kind]} ·{" "}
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
                      <Btn disabled={busy} on={() => post("join", "", e.Room)}>
                        Join
                      </Btn>
                    ) : (
                      <T>Waiting for {peer.Name}</T>
                    ))}
                  {e.Kind === "finish" && (
                    <T>
                      Shared picks · {s.collection.join(" • ") || "No picks"}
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
                </View>
              );
            }}
          />
          <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
            <TextInput
              accessibilityLabel={active ? "Recommend something" : "Message"}
              placeholder={active ? "Recommend something" : "Message"}
              placeholderTextColor={c.muted}
              style={{
                flex: 1,
                minHeight: 50,
                paddingHorizontal: 14,
                color: c.ink,
                backgroundColor: c.panel,
                borderRadius: 14,
                fontSize: 16,
              }}
              value={body}
              onChangeText={set}
              maxLength={500}
            />
            <Btn
              primary
              disabled={busy || !body.trim()}
              on={() =>
                post(active ? "recommend" : "message", body, active ? room : "")
              }
            >
              Send
            </Btn>
          </View>
        </>
      )}
    </KeyboardAvoidingView>
  );
}
