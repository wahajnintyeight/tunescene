import React, { useState } from "react";
import Animated from "react-native-reanimated";
import { arrive } from "./motion";
import { Text } from "./text";
import {
  View,
  TextInput,
  FlatList,
  KeyboardAvoidingView,
  Pressable,
} from "react-native";
import { MoreHorizontal } from "lucide-react-native";
import { Avatar, eventTitle } from "./People";
import { useInfiniteQuery } from "@tanstack/react-query";
import {
  byteSize,
  clock,
  dayName,
  messageLimit,
  openers,
  pickLimit,
  questions,
  roomState,
  sameDay,
  swapState,
  type Profile,
  type Event,
} from "./model";
import type { Request } from "./auth";
import type { Outbox, Pending } from "./outbox";
import { ask } from "./ask";
import {
  Bar,
  Btn,
  Dialog,
  Note,
  Segment,
  T,
  Row,
  actions,
  useColors,
  failure,
  useBack,
} from "./ui";
const kinds = ["Music", "Movies", "Mixed"];
export type Send = (
  p: Profile,
  k: string,
  b?: string,
  room?: string,
) => Promise<void>;
// The time under a message. Says who wrote it to screen readers, because the
// side it sits on does not.
function Meta({
  children,
  label,
  tone,
}: {
  children: string;
  label: string;
  tone: "muted" | "rose";
}) {
  const c = useColors();
  return (
    <Text
      accessibilityLabel={label + ", " + children}
      style={{ fontSize: 12, lineHeight: 16, color: c[tone] }}
    >
      {children}
    </Text>
  );
}
export function Chat({
  peer,
  me,
  send,
  request,
  back,
  profile,
  protect,
  outbox,
}: {
  peer: Profile;
  me: Profile;
  send: Send;
  request: Request;
  back: () => void;
  profile: () => void;
  // Opens the menu to report or block.
  protect: () => void;
  outbox: Outbox;
}) {
  const [body, write] = useState(outbox.drafts[peer.ID] ?? ""),
    [inviting, invite] = useState(false),
    [kind, about] = useState(2),
    [room, pick] = useState(""),
    [busy, wait] = useState(false),
    [secret, hide] = useState(false);
  const c = useColors();
  const set = (text: string) => {
    outbox.drafts[peer.ID] = text;
    write(text);
  };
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
  const known = new Set(events.map((e) => e.Nonce));
  const mail = outbox.items.filter((m) => m.Peer === peer.ID);
  // Newest first. What is still on its way stays below everything else.
  const shown: (Event | Pending)[] = [
    ...(active ? [] : mail.filter((m) => !known.has(m.Nonce)).reverse()),
    ...events.filter((e) => e.Kind !== "read" && (!active || e.Room === room)),
  ];
  const landed = mail.filter((m) => known.has(m.Nonce)).map((m) => m.Nonce);
  React.useEffect(() => {
    if (landed.length) outbox.drop(landed);
  }, [landed.join()]);
  // Only the newest message says Sent, and only the newest one read says Read.
  const readTo = Math.max(
    0,
    ...events
      .filter((e) => e.Kind === "read" && e.Sender !== me.ID)
      .map((e) => Number(e.Body)),
  );
  const ours = events.filter((e) => e.Kind !== "read" && e.Sender === me.ID);
  const readSeq = ours.find((e) => e.Seq <= readTo)?.Seq;
  const text = body.trim();
  const over = byteSize(text) > messageLimit;
  function submit() {
    if (active) return void post(secret ? "pick" : "recommend", body, room);
    outbox.add(peer.ID, text);
    set("");
  }
  const recover = (m: Pending) =>
    ask("Message not sent", "Check your connection and try again.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => outbox.drop([m.Nonce]),
      },
      { text: "Try again", onPress: () => outbox.retry(m) },
    ]);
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
  const bubble = (mine: boolean) =>
    ({
      backgroundColor: mine ? c.accent + "26" : c.panel,
      paddingHorizontal: 16,
      paddingVertical: 10,
      borderRadius: 22,
      alignSelf: mine ? "flex-end" : "flex-start",
      maxWidth: "85%",
      gap: 4,
    }) as const;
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
          open={{ label: "View " + peer.Name + "’s profile", on: profile }}
          action={
            active
              ? undefined
              : {
                  text: "Session",
                  label: "Start a session",
                  disabled: busy,
                  on: () => invite(true),
                }
          }
          menu={
            active
              ? undefined
              : { Icon: MoreHorizontal, label: "Report or block", on: protect }
          }
        />
        {inviting && (
          <Dialog onClose={() => invite(false)}>
            <T size={20}>Start a session</T>
            <Segment
              options={kinds.map((text) => ({ text }))}
              at={kind}
              on={about}
            />
            <T tone="muted" size={14}>
              You’ll both answer
            </T>
            <T bold>{questions[kinds[kind]]}</T>
            <T tone="muted" size={15}>
              {"1. " +
                peer.Name +
                " gets an invitation and joins.\n2. You each lock in a secret pick.\n3. Both picks are revealed together."}
            </T>
            <View style={actions}>
              <Btn small on={() => invite(false)}>
                Cancel
              </Btn>
              <Btn
                small
                primary
                disabled={busy}
                on={() => {
                  invite(false);
                  void post("invite", kinds[kind]);
                }}
              >
                Send invitation
              </Btn>
            </View>
          </Dialog>
        )}
        <View style={{ flex: 1, padding: 16, paddingTop: 4, gap: 10 }}>
          {q.isError && !q.data ? (
            <Btn on={() => q.refetch()}>Retry conversation</Btn>
          ) : q.isLoading ? (
            <T>Loading…</T>
          ) : (
            <>
              {active && (
                <>
                  <T tone="accent">Your question</T>
                  <T>{questions[category ?? ""] ?? questions.Mixed}</T>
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
                keyExtractor={(e) => e.Nonce || String((e as Event).Seq)}
                ListEmptyComponent={
                  <View style={{ gap: 8, alignItems: "flex-start" }}>
                    <T tone="muted" size={14}>
                      Need a first line? Tap one to edit it.
                    </T>
                    {openers(peer).map((line) => (
                      <Pressable
                        key={line}
                        accessibilityRole="button"
                        onPress={() => set(line)}
                        style={{
                          paddingHorizontal: 16,
                          paddingVertical: 11,
                          borderRadius: 20,
                          borderWidth: 1,
                          borderColor: c.line,
                        }}
                      >
                        <T size={15}>{line}</T>
                      </Pressable>
                    ))}
                  </View>
                }
                ListFooterComponent={
                  q.hasNextPage ? (
                    <Btn on={() => q.fetchNextPage()}>Older messages</Btn>
                  ) : undefined
                }
                renderItem={({ item, index }) => {
                  const older = shown[index + 1];
                  // The oldest loaded message may not be the first of its day.
                  const heads = older
                    ? !sameDay(older.Created, item.Created)
                    : !q.hasNextPage;
                  const day = heads && (
                    <View style={{ alignSelf: "center", paddingVertical: 6 }}>
                      <T size={13} tone="muted" bold>
                        {dayName(item.Created)}
                      </T>
                    </View>
                  );
                  // Only a message that has just been sent moves.
                  const entering =
                    Date.now() - +new Date(item.Created) < 5000
                      ? arrive.rise
                      : undefined;
                  if ("state" in item)
                    return (
                      <View style={{ gap: 10 }}>
                        {day}
                        <Animated.View entering={entering}>
                          <Pressable
                            disabled={item.state !== "failed"}
                            accessibilityRole={
                              item.state === "failed" ? "button" : undefined
                            }
                            onPress={() => recover(item)}
                            style={bubble(true)}
                          >
                            <T>{item.Body}</T>
                            <Meta
                              tone={item.state === "failed" ? "rose" : "muted"}
                              label="You"
                            >
                              {item.state === "failed"
                                ? "Not sent. Tap to fix"
                                : item.state === "sending"
                                  ? "Sending…"
                                  : clock(item.Created) + " · Sent"}
                            </Meta>
                          </Pressable>
                        </Animated.View>
                      </View>
                    );
                  const e = item;
                  const mine = e.Sender === me.ID,
                    s = roomState(events, e.Room);
                  return (
                    <View style={{ gap: 10 }}>
                      {day}
                      <Animated.View entering={entering} style={bubble(mine)}>
                        {e.Kind !== "message" && (
                          <T tone={mine ? "accent" : "mint"} size={13}>
                            {eventTitle[e.Kind]}
                          </T>
                        )}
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
                            {s.collection.length
                              ? "Your picks\n" + s.collection.join("\n")
                              : "You didn’t swap any picks this time."}
                          </T>
                        )}
                        <Meta tone="muted" label={mine ? "You" : peer.Name}>
                          {clock(e.Created) +
                            (e.Seq === readSeq
                              ? " · Read"
                              : e.Seq === ours[0]?.Seq
                                ? " · Sent"
                                : "")}
                        </Meta>
                      </Animated.View>
                    </View>
                  );
                }}
              />
              {over && (
                <T size={13} tone="rose">
                  That’s too long to send. Shorten it a little.
                </T>
              )}
              <View
                style={{
                  flexDirection: "row",
                  gap: 10,
                  alignItems: "flex-end",
                }}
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
                    // About five lines, then it scrolls.
                    maxHeight: 136,
                    paddingHorizontal: 18,
                    paddingVertical: 14,
                    color: c.ink,
                    backgroundColor: c.panel,
                    borderRadius: 25,
                    fontFamily: "Figtree",
                    fontSize: 16,
                  }}
                  // A pick or a recommendation is a single title.
                  multiline={!active}
                  value={body}
                  onChangeText={set}
                  maxLength={active ? (secret ? pickLimit : 500) : messageLimit}
                />
                <Btn
                  primary
                  disabled={!text || over || (!!active && busy)}
                  on={submit}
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
