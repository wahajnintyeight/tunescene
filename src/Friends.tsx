import React from "react";
import { ActivityIndicator, FlatList, View } from "react-native";
import { Check, MessageCircle, Users } from "lucide-react-native";
import { useQuery } from "@tanstack/react-query";
import type { Request } from "./auth";
import { FindByUsername } from "./FindByUsername";
import { askingList, usePeople } from "./lists";
import type { Profile, Talk } from "./model";
import { Press } from "./motion";
import { Avatar, PersonRow } from "./People";
import { Bar, Btn, Count, Empty, PageView, T, useColors } from "./ui";

// Online friends first. Each group keeps the newest conversations in front.
export const byPresence = (talks: Talk[]) => [
  ...talks.filter((t) => t.Online),
  ...talks.filter((t) => !t.Online),
];

// Every friend, in a row that scrolls sideways above the conversations. Only
// faces: the dot says who is online, and screen readers hear it with the name.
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
  const c = useColors();
  return (
    <FlatList
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      // To the edges of the screen, past the inset of the page.
      style={{ marginHorizontal: -20 }}
      contentContainerStyle={{ paddingHorizontal: 20, gap: 14 }}
      data={byPresence(talks)}
      keyExtractor={(t) => t.Person.ID}
      renderItem={({ item: { Person: p, Online } }) => (
        <Press
          accessibilityRole="button"
          accessibilityLabel={
            `Message ${p.Name}` +
            (Online === undefined ? "" : Online ? ", Online" : ", Offline")
          }
          onPress={() => talk(p)}
          onPressIn={() => warm(p.ID)}
        >
          <Avatar p={p} size={68} online={Online} ring={c.bg} />
        </Press>
      )}
    />
  );
}

// Names a part of the page, with a link at the right for the rest of it.
function Heading({ title, link }: { title: string; link?: React.ReactNode }) {
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        minHeight: link ? 48 : undefined,
      }}
    >
      <T size={14} tone="muted" bold>
        {title}
      </T>
      {link}
    </View>
  );
}
function Link({
  text,
  label,
  count,
  on,
}: {
  text: string;
  label: string;
  count?: number;
  on: () => void;
}) {
  return (
    <Press
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={on}
      style={{
        minHeight: 48,
        paddingLeft: 16,
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
      }}
    >
      <T size={15} tone="accent" bold>
        {text}
      </T>
      {!!count && <Count n={count} />}
    </Press>
  );
}
export const FriendsHeading = ({ open }: { open: () => void }) => (
  <Heading
    title="Friends"
    link={<Link text="View all" label="View all friends" on={open} />}
  />
);
// Requests are only mentioned when there are some.
export const ChatsHeading = ({
  requests,
  open,
}: {
  requests: number;
  open: () => void;
}) => (
  <Heading
    title="Chats"
    link={
      !!requests && (
        <Link
          text="Requests"
          label={`Friend requests, ${requests} new`}
          count={requests}
          on={open}
        />
      )
    }
  />
);

// Everyone this member is friends with, one below the other.
export function AllFriends({
  talks,
  open,
  talk,
  refresh,
  back,
}: {
  talks: Talk[];
  open: (p: Profile) => void;
  talk: (p: Profile) => void;
  refresh: () => Promise<unknown>;
  back: () => void;
}) {
  const online = new Map(talks.map((t) => [t.Person.ID, t.Online]));
  return (
    <PageView
      bar={<Bar title="Friends" back={back} />}
      refresh={refresh}
      rows={byPresence(talks).map((t) => t.Person)}
      row={(p) => (
        <PersonRow
          p={p}
          at="friends"
          online={online.get(p.ID)}
          quick={{ text: "Message", Icon: MessageCircle, on: () => talk(p) }}
          on={() => open(p)}
        />
      )}
    >
      {!talks.length && (
        <Empty
          Icon={Users}
          title="No friends yet"
          detail="Connect with someone who shares your taste to start talking."
        />
      )}
    </PageView>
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
