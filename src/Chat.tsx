import {
  LocalAttachment,
  AttachmentViewer,
  openAttachment,
} from "./AttachmentView";
import { useRoom } from "./room";
import { chatHistory } from "./chatHistory";
import { TypingBubble } from "./TypingBubble";
import type { Session } from "./auth";
import { useRooms } from "./listening/Listening";
import React, { useRef, useState } from "react";
import Animated from "react-native-reanimated";
import { arrive } from "./motion";
import { useLift } from "./lift";
import {
  View,
  TextInput,
  FlatList,
  KeyboardAvoidingView,
  Pressable,
} from "react-native";
import {
  MoreHorizontal,
  Paperclip,
  X,
  Camera,
  FileText,
  Headphones,
  Heart,
  Images,
  Lock,
  MessageCircle,
  SendHorizontal,
} from "lucide-react-native";
import { emojis } from "./emoji";
import { ReactionPop, ReactionSheet } from "./ReactionPicker";
import { BlindSwap, SessionInvite } from "./SessionInvite";
import { QuoteBlock, SelectionBar } from "./Bubble";
import {
  MessageRow,
  options,
  PendingRow,
  useActs,
  type Acts,
  type Bubbles,
} from "./MessageRow";
import { Avatar } from "./People";
import {
  useInfiniteQuery,
  useQueryClient,
  type InfiniteData,
} from "@tanstack/react-query";
import {
  byteSize,
  dayName,
  messageLimit,
  messageText,
  openers,
  pickLimit,
  questions,
  roomState,
  sameDay,
  swapState,
  type Profile,
  type Event,
  type Quote,
} from "./model";
import type { Request } from "./auth";
import type { Outbox, Pending } from "./outbox";
import { ask } from "./ask";
import * as Crypto from "expo-crypto";
import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import {
  Bar,
  IconBtn,
  Btn,
  Dialog,
  T,
  Row,
  useColors,
  failure,
  useBack,
} from "./ui";
import { browse, systemCamera, pickPDF } from "./media";
import { prepareImage, checkFile, type LocalFile } from "./attach";
import { Sheet } from "./Sheet";
import { LinkPreview } from "./LinkPreview";
export type Send = (
  p: Profile,
  k: string,
  b?: string,
  room?: string,
) => Promise<void>;
export function Chat({
  peer,
  session,
  me,
  send,
  request,
  back,
  profile,
  protect,
  outbox,
}: {
  peer: Profile;
  session?: Session;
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
    [room, pick] = useState(""),
    [busy, wait] = useState(false),
    [secret, hide] = useState(false);
  const c = useColors();
  const cache = useQueryClient();
  const rooms = useRooms();
  const [menu, setMenu] = useState<Event | null>(null);
  const [photo, setPhoto] = useState<Event | null>(null);
  const open = (e: Event) => void openAttachment(request, e, setPhoto);
  const hold = (e: Event) => {
    setMenu(e);
    void Haptics.selectionAsync().catch(() => {});
  };
  const [picker, setPicker] = useState<Event | null>(null);
  const [reply, setReply] = useState<Event | null>(null);
  const [attachment, setAttachment] = useState<LocalFile>();
  const [attaching, setAttaching] = useState(false);
  const [attachMenu, setAttachMenu] = useState(false);
  const alive = useRef(true),
    picking = useRef(false);
  React.useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  async function selectFile(kind: "library" | "camera" | "pdf") {
    if (picking.current) return;
    picking.current = true;
    setAttachMenu(false);
    setAttaching(true);
    try {
      let file: LocalFile | undefined;
      if (kind === "pdf") file = await pickPDF();
      else {
        const uri = (await (kind === "camera" ? systemCamera() : browse(1)))[0];
        if (uri)
          file = await prepareImage({
            uri,
            name: "photo.jpg",
            type: "image/jpeg",
            size: 0,
          });
      }
      if (!alive.current || !file) return;
      const problem = checkFile(file);
      if (problem) ask("Cannot attach file", problem);
      else setAttachment(file);
    } catch (error) {
      if (alive.current) failure(error);
    } finally {
      picking.current = false;
      if (alive.current) setAttaching(false);
    }
  }
  const reacting = useRef(new Set<number>());
  const composer = useRef<React.ComponentRef<typeof TextInput>>(null);
  const content = messageText;
  const set = (text: string) => {
    outbox.drafts[peer.ID] = text;
    write(text);
  };
  const q = useInfiniteQuery(chatHistory(request, peer.ID));
  const events = q.data?.pages.flat() ?? [];
  const typing = useRoom(session, peer.ID, events);
  function updateEvent(seq: number, change: (e: Event) => Event) {
    cache.setQueryData<InfiniteData<Event[]>>(
      ["events", peer.ID],
      (old) =>
        old && {
          ...old,
          pages: old.pages.map((page) =>
            page.map((e) => (e.Seq === seq ? change(e) : e)),
          ),
        },
    );
  }
  async function react(e: Event, emoji: string) {
    if (reacting.current.has(e.Seq)) return;
    reacting.current.add(e.Seq);
    // A refresh already on its way would bring the old reactions back.
    await cache.cancelQueries({ queryKey: ["events", peer.ID] });
    let previous: string | undefined;
    updateEvent(e.Seq, (current) => {
      previous = current.Reactions?.[me.ID];
      const reactions = { ...current.Reactions };
      if (reactions[me.ID] === emoji) delete reactions[me.ID];
      else reactions[me.ID] = emoji;
      return { ...current, Reactions: reactions };
    });
    try {
      await request("/action", "POST", {
        Peer: peer.ID,
        Kind: "message-reaction",
        Body: emoji,
        Nonce: Crypto.randomUUID(),
        Target: e.Seq,
      });
    } catch (error) {
      updateEvent(e.Seq, (current) => {
        const reactions = { ...current.Reactions };
        if (previous) reactions[me.ID] = previous;
        else delete reactions[me.ID];
        return { ...current, Reactions: reactions };
      });
      failure(error);
    } finally {
      reacting.current.delete(e.Seq);
    }
  }
  async function remove(e: Event) {
    try {
      await request("/action", "POST", {
        Peer: peer.ID,
        Kind: "message-delete",
        Nonce: Crypto.randomUUID(),
        Target: e.Seq,
      });
      updateEvent(e.Seq, (current) => ({
        ...current,
        Deleted: true,
        Body: "Message deleted",
        Reactions: undefined,
        Attachment: undefined,
      }));
      void cache.invalidateQueries({ queryKey: ["events", peer.ID] });
      void cache.invalidateQueries({ queryKey: ["chats"] });
    } catch (error) {
      failure(error);
    }
  }
  function choose(e: Event, action: string) {
    setMenu(null);
    if (emojis.includes(action)) void react(e, action);
    else if (action === "Reply") {
      setReply(e);
      composer.current?.focus();
    } else if (action === "Copy")
      void Clipboard.setStringAsync(e.Body).catch(failure);
    else if (action === "Open") open(e);
    else if (action === "Report") protect();
    else if (action === "Delete")
      ask("Delete message?", "This message will be deleted for everyone.", [
        { text: "Cancel", style: "cancel" },
        { text: "Delete", style: "destructive", onPress: () => void remove(e) },
      ]);
  }
  const state = roomState(events, room);
  const category = events.find(
    (e) => e.Kind === "invite" && e.Room === room,
  )?.Body;
  const active = room && state.joined && !state.finished;
  React.useEffect(() => {
    if (active) typing.stop();
  }, [active]);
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
    typing.stop();
    outbox.add(peer.ID, text, reply?.Seq, attachment);
    setAttachment(undefined);
    setReply(null);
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
    if (photo) {
      setPhoto(null);
      return true;
    }
    if (menu) {
      setMenu(null);
      return true;
    }
    if (!active) return false;
    pick("");
    return true;
  });
  // The held message as it is now; it may have changed since it was picked up.
  const held = menu && (events.find((e) => e.Seq === menu.Seq) ?? menu);
  const selected = held && !held.Deleted ? held : null;
  // Messages from one person a few minutes apart read as one run.
  const joined = (a?: Event | Pending, b?: Event | Pending) => {
    if (!a || !b || !sameDay(a.Created, b.Created)) return false;
    const card = (e: Event | Pending) =>
      "Kind" in e && (e.Kind === "invite" || e.Kind === "listen");
    const from = (e: Event | Pending) => ("state" in e ? me.ID : e.Sender);
    return (
      !card(a) &&
      !card(b) &&
      from(a) === from(b) &&
      Math.abs(Date.parse(a.Created) - Date.parse(b.Created)) < 180000
    );
  };
  // The gateway sends the quote. Until then it comes from what is loaded.
  const quoted = (
    seq: number,
    of: Quote | undefined = events.find((e) => e.Seq === seq),
  ) => of && (of.Sender === me.ID ? "You: " : peer.Name + ": ") + content(of);
  // Rows keep these for good and always reach the newest version, so drawing the
  // screen again does not draw every message again.
  const latest = useRef<Acts>(null!);
  latest.current = {
    request,
    hold,
    open,
    react: (e, emoji) => void react(e, emoji),
    choose,
    recover,
    join: (e) => void post("join", "", e.Room),
    session: (e) => pick(e.Room),
    room: (e) => rooms.open(e.Room),
  };
  const act = useActs(latest);
  const bubbles = useRef<Bubbles>(new Map()).current;
  return (
    <KeyboardAvoidingView
      behavior="padding"
      keyboardVerticalOffset={useLift()}
      style={{ flex: 1 }}
    >
      <Animated.View style={{ flex: 1 }} entering={arrive.push}>
        {/* Above the reactions, whose backdrop covers the chat. */}
        <View style={{ zIndex: 2 }}>
          <Bar
            title={peer.Name}
            note={
              active
                ? (category ?? "Discovery") + " session"
                : "@" + peer.Handle
            }
            back={() => (active ? pick("") : back())}
            lead={<Avatar p={peer} size={36} />}
            open={{ label: "View " + peer.Name + "’s profile", on: profile }}
            action={
              active
                ? undefined
                : {
                    text: "Session",
                    Icon: Headphones,
                    label: "Start a session",
                    disabled: busy,
                    on: () => invite(true),
                  }
            }
            menu={
              active
                ? undefined
                : {
                    Icon: MoreHorizontal,
                    label: "Report or block",
                    on: protect,
                  }
            }
          />
          {selected && (
            <SelectionBar
              actions={options(selected, selected.Sender === me.ID).filter(
                (x) => !emojis.includes(x),
              )}
              on={(action) => choose(selected, action)}
              close={() => setMenu(null)}
            />
          )}
        </View>
        {photo && (
          <AttachmentViewer
            event={photo}
            request={request}
            close={() => setPhoto(null)}
          />
        )}
        {attachMenu && (
          <Sheet onClose={() => setAttachMenu(false)}>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <T size={20}>Attach</T>
              <IconBtn
                Icon={X}
                label="Close attachments"
                on={() => setAttachMenu(false)}
              />
            </View>
            <View
              style={{ flexDirection: "row", justifyContent: "space-around" }}
            >
              {(
                [
                  [Images, "Photo library", "library"],
                  [Camera, "Camera", "camera"],
                  [FileText, "PDF", "pdf"],
                ] as const
              ).map(([Icon, label, kind]) => (
                <Pressable
                  key={kind}
                  accessibilityRole="button"
                  accessibilityLabel={label}
                  onPress={() => void selectFile(kind)}
                  style={{
                    width: 64,
                    height: 64,
                    borderRadius: 22,
                    backgroundColor: c.soft,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Icon size={26} color={c.accent} />
                </Pressable>
              ))}
            </View>
          </Sheet>
        )}
        {inviting && (
          <SessionInvite
            name={peer.Name}
            close={() => invite(false)}
            listen={() => {
              invite(false);
              rooms.start(peer);
            }}
          />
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
                    <Btn
                      Icon={Heart}
                      on={() => post("react", "♥", room)}
                      disabled={busy}
                    >
                      React
                    </Btn>
                    <Btn on={() => post("finish", "", room)} disabled={busy}>
                      Finish
                    </Btn>
                    <Btn Icon={MessageCircle} on={() => pick("")}>
                      Chat
                    </Btn>
                  </Row>
                  <BlindSwap
                    swap={swap}
                    name={peer.Name}
                    busy={busy}
                    secret={secret}
                    toggle={() => hide(!secret)}
                  />
                </>
              )}
              <FlatList
                // Out to the edges, so a held message is marked right across.
                style={{ flex: 1, marginHorizontal: -16 }}
                // An inverted list draws its empty message upside down on Android.
                inverted={shown.length > 0}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{
                  paddingHorizontal: 16,
                  paddingVertical: 12,
                  ...(!shown.length && {
                    flexGrow: 1,
                    justifyContent: "flex-end",
                  }),
                }}
                ListHeaderComponent={
                  typing.visible ? (
                    <View style={{ paddingTop: 10 }}>
                      <TypingBubble name={peer.Name} />
                    </View>
                  ) : undefined
                }
                // Keeps the place of someone reading older messages. Near the
                // newest one, the list follows what arrives.
                maintainVisibleContentPosition={{
                  minIndexForVisible: 0,
                  autoscrollToTopThreshold: 80,
                }}
                data={shown}
                extraData={q.data}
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
                  const common = {
                    act,
                    bubbles,
                    name: peer.Name,
                    gap: joined(item, older) ? 2 : 10,
                    last: !joined(item, shown[index - 1]),
                    // The oldest loaded message may not be the first of its day.
                    day: (
                      older
                        ? !sameDay(older.Created, item.Created)
                        : !q.hasNextPage
                    )
                      ? dayName(item.Created)
                      : undefined,
                    quote: item.ReplyTo
                      ? quoted(
                          item.ReplyTo,
                          "state" in item ? undefined : item.Quote,
                        )
                      : undefined,
                  };
                  if ("state" in item)
                    return <PendingRow {...common} item={item} />;
                  const mine = item.Sender === me.ID;
                  const s =
                    item.Kind === "invite" || item.Kind === "finish"
                      ? roomState(events, item.Room)
                      : undefined;
                  return (
                    <MessageRow
                      {...common}
                      item={item}
                      mine={mine}
                      me={me.ID}
                      held={selected?.Seq === item.Seq}
                      tick={
                        item.Seq === readSeq
                          ? "read"
                          : item.Seq === ours[0]?.Seq
                            ? "sent"
                            : undefined
                      }
                      offer={
                        item.Kind === "invite"
                          ? active || s!.finished
                            ? undefined
                            : s!.joined
                              ? "session"
                              : mine
                                ? "waiting"
                                : "join"
                          : item.Kind === "listen" && rooms.active
                            ? rooms.active.includes(item.Room) ||
                              // The invitation can arrive before the room list.
                              Date.now() - Date.parse(item.Created) < 60000
                              ? "room"
                              : "ended"
                            : undefined
                      }
                      busy={item.Kind === "invite" && busy}
                      picks={
                        item.Kind === "finish"
                          ? s!.collection.join("\n")
                          : undefined
                      }
                    />
                  );
                }}
              />
              {reply && !active && (
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 4,
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <QuoteBlock mine={false} text={quoted(reply.Seq, reply)!} />
                  </View>
                  <IconBtn
                    Icon={X}
                    label="Cancel reply"
                    on={() => setReply(null)}
                  />
                </View>
              )}
              {!active && attachment && (
                <View
                  style={{
                    backgroundColor: c.panel,
                    padding: 12,
                    borderRadius: 16,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 10,
                  }}
                >
                  <LocalAttachment file={attachment} compact />
                  <Btn
                    small
                    Icon={X}
                    label="Remove attachment"
                    on={() => setAttachment(undefined)}
                  >
                    Remove
                  </Btn>
                </View>
              )}
              {!active && attaching && (
                <T tone="muted">Preparing attachment…</T>
              )}
              {!active && <LinkPreview body={body} />}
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
                {!active && (
                  <IconBtn
                    Icon={Paperclip}
                    label="Attach"
                    on={() => {
                      if (!picking.current) setAttachMenu(true);
                    }}
                  />
                )}
                <TextInput
                  ref={composer}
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
                      : attachment
                        ? "Add a caption"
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
                  onChangeText={(value) => {
                    set(value);
                    if (!active) typing.change(value);
                  }}
                  onBlur={typing.stop}
                  maxLength={active ? (secret ? pickLimit : 500) : messageLimit}
                />
                <Btn
                  primary
                  Icon={active && secret ? Lock : SendHorizontal}
                  disabled={
                    (!text && (active || !attachment)) ||
                    over ||
                    attaching ||
                    (!!active && busy)
                  }
                  on={submit}
                >
                  {active && secret ? "Lock in" : "Send"}
                </Btn>
              </View>
            </>
          )}
        </View>
        {selected && (
          <ReactionPop
            key={selected.Seq}
            bubble={bubbles.get(selected.Seq)}
            mine={selected.Sender === me.ID}
            chosen={selected.Reactions?.[me.ID]}
            on={(emoji) => {
              setMenu(null);
              void react(selected, emoji);
            }}
            more={() => {
              setPicker(selected);
              setMenu(null);
            }}
            close={() => setMenu(null)}
          />
        )}
        {picker && (
          <ReactionSheet
            chosen={picker.Reactions?.[me.ID]}
            on={(emoji) => {
              setPicker(null);
              void react(picker, emoji);
            }}
            close={() => setPicker(null)}
          />
        )}
      </Animated.View>
    </KeyboardAvoidingView>
  );
}
