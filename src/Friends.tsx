import React from "react";
import { ActivityIndicator, FlatList, View } from "react-native";
import { Check, Users } from "lucide-react-native";
import { useQuery } from "@tanstack/react-query";
import type { Request } from "./auth";
import { FindByUsername } from "./FindByUsername";
import { askingList, usePeople } from "./lists";
import type { Profile, Talk } from "./model";
import { Press } from "./motion";
import { Avatar, PersonRow } from "./People";
import { Text } from "./text";
import { Bar, Btn, Count, Empty, PageView, T, useColors } from "./ui";

// Online friends first. Each group keeps the newest conversations in front.
export const byPresence = (talks: Talk[]) => [
  ...talks.filter((t) => t.Online),
  ...talks.filter((t) => !t.Online),
];

function FriendPill({
  talk: { Person: p, Online },
  on,
  onPressIn,
}: {
  talk: Talk;
  on: () => void;
  onPressIn: () => void;
}) {
  const c = useColors();
  // Older gateways do not say, and a guess would be wrong half the time.
  const status = Online === undefined ? "" : Online ? "Online" : "Offline";
  return (
    <Press
      accessibilityRole="button"
      accessibilityLabel={[`Message ${p.Name}`, status]
        .filter(Boolean)
        .join(", ")}
      onPress={on}
      onPressIn={onPressIn}
      style={{
        minHeight: 60,
        maxWidth: 200,
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        paddingVertical: 7,
        paddingLeft: 8,
        paddingRight: 18,
        borderRadius: 30,
        borderWidth: 1,
        borderColor: Online ? c.online : c.line,
        backgroundColor: c.panel,
      }}
    >
      <Avatar p={p} size={44} online={Online} />
      <View style={{ flexShrink: 1 }}>
        <Text
          numberOfLines={1}
          style={{ fontSize: 15, fontWeight: "600", color: c.ink }}
        >
          {p.Name}
        </Text>
        {!!status && (
          <Text
            numberOfLines={1}
            style={{
              fontSize: 13,
              fontWeight: Online ? "600" : "400",
              color: Online ? c.online : c.muted,
            }}
          >
            {status}
          </Text>
        )}
      </View>
    </Press>
  );
}

// Every friend, in a row that scrolls sideways above the conversations.
export function FriendStrip({
  talks,
  talk,
  warm,
}: {
  talks: Talk[];
  talk: (p: Profile) => void;
  // Loads a chat as the finger lands.
  warm: (id: string) => void;
}) {
  const online = talks.filter((t) => t.Online).length;
  return (
    <View style={{ gap: 10 }}>
      <T size={14} tone="muted" bold>
        {"Friends" + (online ? ` · ${online} online` : "")}
      </T>
      <FlatList
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        // To the edges of the screen, past the inset of the page.
        style={{ marginHorizontal: -20 }}
        contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}
        data={byPresence(talks)}
        keyExtractor={(t) => t.Person.ID}
        renderItem={({ item }) => (
          <FriendPill
            talk={item}
            on={() => talk(item.Person)}
            onPressIn={() => warm(item.Person.ID)}
          />
        )}
      />
    </View>
  );
}

// Sits above the conversations. Requests are only mentioned when there are some.
export function ChatsHeading({
  requests,
  open,
}: {
  requests: number;
  open: () => void;
}) {
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        minHeight: requests ? 48 : undefined,
      }}
    >
      <T size={14} tone="muted" bold>
        Chats
      </T>
      {!!requests && (
        <Press
          accessibilityRole="button"
          accessibilityLabel={`Friend requests, ${requests} new`}
          onPress={open}
          style={{
            minHeight: 48,
            paddingLeft: 16,
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
          }}
        >
          <T size={15} tone="accent" bold>
            Requests
          </T>
          <Count n={requests} />
        </Press>
      )}
    </View>
  );
}

// Someone asking to connect, with both answers.
export function Asking({
  p,
  busy,
  answer,
  open,
}: {
  p: Profile;
  busy: boolean;
  answer: (p: Profile, kind: "connect" | "pass") => void;
  open: (p: Profile) => void;
}) {
  return (
    <PersonRow
      p={p}
      at="connections"
      quick={{
        text: "Accept",
        Icon: Check,
        disabled: busy,
        on: () => answer(p, "connect"),
      }}
      decline={() => answer(p, "pass")}
      on={() => open(p)}
    />
  );
}

// Requests in both directions, and adding someone by username.
export function FriendRequests({
  request,
  me,
  busy,
  answer,
  open,
  talk,
  back,
}: {
  request: Request;
  me: Profile;
  busy: boolean;
  answer: (p: Profile, kind: "connect" | "pass") => void;
  open: (p: Profile) => void;
  talk: (p: Profile) => void;
  back: () => void;
}) {
  const asking = useQuery(askingList(request));
  const contacts = usePeople(request, "/connections?", true);
  const { hasNextPage, isFetching, isError, fetchNextPage } = contacts;
  // Pages mix sent requests with friends, so one page may show none of them.
  React.useEffect(() => {
    if (hasNextPage && !isFetching && !isError) void fetchNextPage();
  }, [hasNextPage, isFetching, isError]);
  const sent = (contacts.data?.pages ?? [])
    .flatMap((page) => page.People)
    .filter((p) => p.Relation === "sent");
  const requests = asking.data ?? [];
  const failed = asking.isError || isError;
  const retry = () => Promise.all([asking.refetch(), contacts.refetch()]);
  return (
    <PageView bar={<Bar title="Friend requests" back={back} />} refresh={retry}>
      <FindByUsername
        request={request}
        me={me}
        busy={busy}
        open={open}
        connect={(p) => answer(p, "connect")}
        talk={talk}
      />
      {!!requests.length && (
        <View style={{ gap: 8 }}>
          <T size={14} tone="muted" bold>
            Wants to connect
          </T>
          {requests.map((p) => (
            <Asking key={p.ID} p={p} busy={busy} answer={answer} open={open} />
          ))}
        </View>
      )}
      {!!sent.length && (
        <View style={{ gap: 8 }}>
          <T size={14} tone="muted" bold>
            Sent
          </T>
          {sent.map((p) => (
            <PersonRow key={p.ID} p={p} at="connections" on={() => open(p)} />
          ))}
        </View>
      )}
      {failed ? (
        <Btn on={() => void retry()}>Retry loading</Btn>
      ) : asking.isLoading || contacts.isLoading || hasNextPage ? (
        <ActivityIndicator />
      ) : (
        !requests.length &&
        !sent.length && (
          <Empty
            Icon={Users}
            title="No open requests"
            detail="People who ask to connect, and people you asked, show up here."
          />
        )
      )}
    </PageView>
  );
}
