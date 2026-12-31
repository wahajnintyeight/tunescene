import React, { memo, useState } from "react";
import { Pressable, View } from "react-native";
import { ArrowRight, Headphones, LogIn } from "lucide-react-native";
import Animated from "react-native-reanimated";
import { AttachmentView, LocalAttachment } from "./AttachmentView";
import type { Request } from "./auth";
import {
  Meta,
  QuoteBlock,
  Reactions,
  shape,
  useBubble,
  type Tick,
} from "./Bubble";
import { emojis } from "./emoji";
import { clock, messageText, type Event } from "./model";
import { arrive } from "./motion";
import type { Pending } from "./outbox";
import { eventTitle } from "./People";
import { SessionCard } from "./SessionCard";
import { Text } from "./text";
import { T, useColors } from "./ui";
import { LinkPreview } from "./LinkPreview";

// What a row can ask the chat to do.
export type Acts = {
  request: Request;
  hold: (e: Event) => void;
  open: (e: Event) => void;
  react: (e: Event, emoji: string) => void;
  choose: (e: Event, action: string) => void;
  recover: (m: Pending) => void;
  join: (e: Event) => void;
  session: (e: Event) => void;
  room: (e: Event) => void;
};
// The same functions for as long as the chat is open.
export function useActs(latest: React.RefObject<Acts>) {
  return useState<Acts>(() => ({
    request: ((...a: Parameters<Request>) =>
      latest.current.request(...a)) as Request,
    hold: (e) => latest.current.hold(e),
    open: (e) => latest.current.open(e),
    react: (e, emoji) => latest.current.react(e, emoji),
    choose: (e, action) => latest.current.choose(e, action),
    recover: (m) => latest.current.recover(m),
    join: (e) => latest.current.join(e),
    session: (e) => latest.current.session(e),
    room: (e) => latest.current.room(e),
  }))[0];
}
// The bubbles on screen, so reactions can pop out over one.
export type Bubbles = Map<number, React.ComponentRef<typeof View>>;

export const options = (e: Event, mine: boolean) => [
  ...emojis,
  "Reply",
  ...(e.Attachment && !e.Deleted ? ["Open"] : []),
  ...(e.Body ? ["Copy"] : []),
  mine ? "Delete" : "Report",
];

type Common = {
  act: Acts;
  bubbles: Bubbles;
  // Who the chat is with.
  name: string;
  gap: number;
  // The last of a run from one person.
  last: boolean;
  // Heads the first message of a day.
  day?: string;
  quote?: string;
};
const bubble = (fill: string, mine: boolean, last: boolean) =>
  ({
    backgroundColor: fill,
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 6,
    alignSelf: mine ? "flex-end" : "flex-start",
    maxWidth: "82%",
    minWidth: 84,
    gap: 3,
    ...shape(mine, last),
  }) as const;
const words = { fontSize: 16, lineHeight: 22 } as const;
// Only a message that has just been sent moves.
const entering = (created: string) =>
  Date.now() - Date.parse(created) < 5000 ? arrive.rise : undefined;
const Day = ({ children }: { children: string }) => (
  <View style={{ alignSelf: "center", paddingVertical: 6 }}>
    <T size={13} tone="muted" bold>
      {children}
    </T>
  </View>
);

export const PendingRow = memo(function PendingRow({
  act,
  gap,
  last,
  day,
  quote,
  item,
}: Common & { item: Pending }) {
  const look = useBubble(true);
  const failed = item.state === "failed";
  return (
    <View style={{ paddingTop: gap }}>
      {!!day && <Day>{day}</Day>}
      <Animated.View entering={entering(item.Created)}>
        <Pressable
          disabled={!failed}
          accessibilityRole={failed ? "button" : undefined}
          onPress={() => act.recover(item)}
          style={bubble(look.fill, true, last)}
        >
          {!!quote && <QuoteBlock mine text={quote} />}
          {item.File && <LocalAttachment file={item.File} ink={look.ink} />}
          {!!item.Body && (
            <Text style={[words, { color: look.ink }]}>{item.Body}</Text>
          )}
          {!!item.Body && <LinkPreview body={item.Body} />}
          <Meta
            color={failed ? look.failed : look.quiet}
            readColor={look.read}
            label="You"
            tick={item.state === "failed" ? undefined : item.state}
          >
            {failed ? "Not sent. Tap to fix" : clock(item.Created)}
          </Meta>
        </Pressable>
      </Animated.View>
    </View>
  );
});

// Drawn again only when something about this message changes. Everything it is
// given must therefore stay the same object while nothing does.
export const MessageRow = memo(function MessageRow({
  act,
  bubbles,
  name,
  gap,
  last,
  day,
  quote,
  item: e,
  mine,
  me,
  held,
  tick,
  offer,
  busy,
  picks,
}: Common & {
  item: Event;
  mine: boolean;
  me: string;
  held: boolean;
  tick?: Tick;
  // What an invitation can still do.
  offer?: "join" | "session" | "waiting" | "room" | "ended";
  busy: boolean;
  // What a finished session collected.
  picks?: string;
}) {
  const c = useColors();
  const look = useBubble(mine);
  const who = mine ? "You" : name;
  if (e.Kind === "invite" || e.Kind === "listen")
    return (
      <View style={{ paddingTop: gap }}>
        {!!day && <Day>{day}</Day>}
        <Animated.View
          entering={entering(e.Created)}
          style={{
            alignSelf: mine ? "flex-end" : "flex-start",
            gap: 6,
            maxWidth: "85%",
          }}
        >
          <SessionCard
            kind={e.Kind}
            title={eventTitle[e.Kind]}
            subtitle={e.Body}
            action={
              offer === "join"
                ? {
                    label: "Join",
                    Icon: LogIn,
                    on: () => act.join(e),
                    disabled: busy,
                  }
                : offer === "session"
                  ? {
                      label: "Open session",
                      Icon: ArrowRight,
                      on: () => act.session(e),
                    }
                  : offer === "room"
                    ? {
                        label: mine ? "Open room" : "Listen along",
                        Icon: mine ? ArrowRight : Headphones,
                        on: () => act.room(e),
                      }
                    : undefined
            }
            status={
              offer === "waiting"
                ? "Waiting for " + name
                : offer === "ended"
                  ? "This room has ended"
                  : undefined
            }
          />
          <Meta
            color={c.muted}
            readColor={c.accent}
            start={!mine}
            label={who}
            tick={tick}
          >
            {clock(e.Created)}
          </Meta>
        </Animated.View>
      </View>
    );
  const holds = e.Kind === "message" && !e.Deleted;
  const file = !!e.Attachment && !e.Deleted;
  const text = file ? e.Body : messageText(e);
  return (
    <View style={{ paddingTop: gap }}>
      {!!day && <Day>{day}</Day>}
      <Animated.View
        // Your own already moved in while it was being sent.
        entering={
          mine && e.Kind === "message" ? undefined : entering(e.Created)
        }
        style={{
          marginHorizontal: -16,
          paddingHorizontal: 16,
          backgroundColor: held ? c.accent + "26" : undefined,
        }}
      >
        {/* Holding anywhere on the bubble works, not only the words. */}
        <Pressable
          ref={(node) => {
            if (node) bubbles.set(e.Seq, node);
            else bubbles.delete(e.Seq);
          }}
          accessible={false}
          disabled={!holds}
          delayLongPress={300}
          onLongPress={() => act.hold(e)}
          style={bubble(look.fill, mine, last)}
        >
          <Pressable
            disabled={!holds}
            delayLongPress={300}
            onLongPress={() => act.hold(e)}
            accessibilityRole={holds ? "button" : undefined}
            accessibilityLabel={
              e.Kind === "message"
                ? (e.Quote ? "Reply to " + messageText(e.Quote) + ". " : "") +
                  messageText(e)
                : undefined
            }
            accessibilityActions={
              holds
                ? options(e, mine).map((name) => ({
                    name,
                    label: emojis.includes(name) ? "React " + name : name,
                  }))
                : undefined
            }
            onAccessibilityAction={(event) =>
              act.choose(e, event.nativeEvent.actionName)
            }
            style={{ gap: 4 }}
          >
            {e.Kind !== "message" && (
              <Text
                style={{ fontSize: 12, fontWeight: "700", color: look.title }}
              >
                {eventTitle[e.Kind]}
              </Text>
            )}
            {!!quote && <QuoteBlock mine={mine} text={quote} />}
            {file && (
              <AttachmentView
                event={e}
                request={act.request}
                name={who}
                ink={look.ink}
                quiet={look.quiet}
                open={() => act.open(e)}
                hold={() => act.hold(e)}
              />
            )}
            {!!text && (
              <Text
                style={[
                  words,
                  { color: look.ink },
                  e.Deleted && { color: look.quiet, fontStyle: "italic" },
                ]}
              >
                {text}
              </Text>
            )}
            {e.Kind === "message" && !e.Deleted && !!e.Body && (
              <LinkPreview body={e.Body} />
            )}
          </Pressable>
          {picks !== undefined && (
            <Text style={[words, { color: look.ink }]}>
              {picks
                ? "Your picks\n" + picks
                : "You didn’t swap any picks this time."}
            </Text>
          )}
          <Meta
            color={look.quiet}
            readColor={look.read}
            label={who}
            tick={tick}
          >
            {clock(e.Created)}
          </Meta>
        </Pressable>
        {!e.Deleted && !!Object.keys(e.Reactions ?? {}).length && (
          <Reactions
            of={e.Reactions!}
            me={me}
            mine={mine}
            on={(emoji) => act.react(e, emoji)}
          />
        )}
      </Animated.View>
    </View>
  );
});
