import React, { useState, useEffect, useMemo } from "react";
import {
  AppState,
  Platform,
  View,
  ActivityIndicator,
  Linking,
  Alert,
  Pressable,
  Share,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
  useInfiniteQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { LinearGradient } from "expo-linear-gradient";
import * as Crypto from "expo-crypto";
import * as Secure from "expo-secure-store";
import * as Updates from "expo-updates";
import Constants from "expo-constants";
import {
  Compass,
  Search,
  Users,
  MessageCircle,
  User,
  AudioLines,
  Bell,
} from "lucide-react-native";
import {
  base,
  configured,
  deviceQA,
  login,
  restore,
  Session,
  client,
  expired,
  type Request,
} from "./auth";
import {
  Btn,
  Row,
  T,
  Field,
  PageView,
  useColors,
  failure,
  confirm,
} from "./ui";
import {
  type Page,
  type Profile,
  type Event,
  filterPeople,
  photoLimit,
} from "./model";
import { Editor } from "./Profile";
import { PhotoManager } from "./PhotoEditor";
import { WidgetScreen } from "./Widgets";
import { RequestProvider } from "./images";
import type { Draft } from "./media";
import { Card, PersonRow, eventTitle } from "./People";
import { useBack } from "./ui";
import { Deck } from "./Deck";
import { Push, unregister } from "./Push";
import { Chat, type Send } from "./Chat";
type Editing = "" | "profile" | "photos" | "widgets";
const name = Constants.expoConfig?.name;
const tabs = ["Discover", "Explore", "Connections", "Messages", "Profile"];
const icons = [Compass, Search, Users, MessageCircle, User];
const urls = [
  process.env.EXPO_PUBLIC_TERMS_URL,
  process.env.EXPO_PUBLIC_PRIVACY_URL,
];
export default function App() {
  const c = useColors();
  const [session, set] = useState<Session | null>(null),
    [busy, wait] = useState(true),
    [retry, again] = useState(false);
  const cache = useMemo(
    () =>
      new QueryClient({
        defaultOptions: { queries: { retry: 1, staleTime: 20000 } },
      }),
    [session],
  );
  async function enter(mode = "restore") {
    wait(true);
    again(false);
    try {
      if (deviceQA) {
        set(
          mode === "restore"
            ? null
            : new Session({ localId: mode, idToken: mode }),
        );
        return;
      }
      set(await (mode === "restore" ? restore() : login(mode === "apple")));
    } catch (e) {
      if (e === expired) await Secure.deleteItemAsync("social.refresh");
      else if (mode === "restore") again(true);
      failure(e);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    void enter();
  }, []);
  function exit() {
    if (!session || session.closed) return;
    wait(true);
    void session
      .logout()
      .catch(failure)
      .finally(() => {
        set(null);
        wait(false);
      });
    cache.clear();
  }
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
          {busy ? (
            <ActivityIndicator style={{ flex: 1 }} color={c.accent} />
          ) : session ? (
            <QueryClientProvider client={cache}>
              <Home session={session} exit={exit} />
            </QueryClientProvider>
          ) : (
            <PageView>
              <T bold>{name}</T>
              <LinearGradient
                colors={["#332460", "#6344A6", "#14726A"]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={{
                  height: 220,
                  borderRadius: 28,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <AudioLines size={112} color="#fff" strokeWidth={1.1} />
              </LinearGradient>
              <T size={38}>Find your kind of people.</T>
              <T tone="muted" size={18}>
                Make friends over the songs, films and shows you love.
              </T>
              <View style={{ flex: 1 }} />
              {retry && <Btn on={() => enter()}>Retry session</Btn>}
              {deviceQA ? (
                <>
                  <T tone="mint">Device QA · local test accounts</T>
                  <Btn primary on={() => enter("qa00")}>
                    New member
                  </Btn>
                  <Btn on={() => enter("qa01")}>Tala · returning member</Btn>
                </>
              ) : configured ? (
                <>
                  <Btn primary on={() => enter("google")}>
                    Continue with Google
                  </Btn>
                  {Platform.OS === "ios" && (
                    <Btn on={() => enter("apple")}>Continue with Apple</Btn>
                  )}
                </>
              ) : (
                <T tone="rose">
                  Set up the gateway and sign-in configuration to continue.
                </T>
              )}
              <Row>
                {urls.map(
                  (url, i) =>
                    url?.startsWith("https://") && (
                      <Btn
                        key={i}
                        on={() => Linking.openURL(url).catch(failure)}
                      >
                        {i ? "Privacy policy" : "Terms of service"}
                      </Btn>
                    ),
                )}
              </Row>
            </PageView>
          )}
        </SafeAreaView>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
function Home({ session, exit }: { session: Session; exit: () => void }) {
  const cache = useQueryClient(),
    request = useMemo(() => client(session, exit), [session]);
  const q = useQuery({
    queryKey: ["me"],
    queryFn: () => request<Profile | null>("/me"),
  });
  const [editing, edit] = useState<Editing>("");
  const [uploads, queue] = useState<Draft[]>([]);
  const [tab, go] = useState(0);
  const draftKey = "onboarding." + session.uid;
  useEffect(() => {
    if (!q.data?.ID) return;
    let socket: WebSocket | undefined,
      timer: ReturnType<typeof setTimeout>,
      stopped = false,
      attempt = 0,
      generation = 0;
    async function connect() {
      const id = ++generation;
      try {
        const token = await session.get();
        if (stopped || id !== generation) return;
        const ws = new (WebSocket as any)(
          base.replace(/^http/, "ws") + "/live",
          null,
          { headers: { Authorization: "Bearer " + token } },
        ) as WebSocket;
        socket = ws;
        ws.onopen = () => {
          attempt = 0;
          void cache.invalidateQueries();
        };
        ws.onmessage = () => {
          void cache.invalidateQueries({
            predicate: (q) => q.queryKey[0] !== "me",
          });
        };
        ws.onclose = () => {
          if (!stopped && id === generation) later();
        };
      } catch (e) {
        if (e === expired) exit();
        else if (!stopped && id === generation) later();
      }
    }
    function later() {
      timer = setTimeout(connect, Math.min(30000, 1000 * 2 ** attempt++));
    }
    function stop() {
      generation++;
      clearTimeout(timer);
      socket?.close();
    }
    void connect();
    const listener = AppState.addEventListener("change", (state) => {
      stop();
      if (state === "active") void connect();
    });
    return () => {
      stopped = true;
      listener.remove();
      stop();
    };
  }, [q.data?.ID]);
  if (q.isLoading) return <ActivityIndicator style={{ flex: 1 }} />;
  if (q.isError)
    return (
      <PageView>
        <T>Couldn’t load your profile.</T>
        <Btn on={() => q.refetch()}>Retry</Btn>
        <Btn on={exit}>Sign out</Btn>
      </PageView>
    );
  async function save(p: Profile, photos: Draft[] = []) {
    const me = await request<Profile>("/me", "PUT", p);
    await cache.cancelQueries({ queryKey: ["me"] });
    queue(photos);
    cache.setQueryData(["me"], me);
    edit("");
    void cache.invalidateQueries();
  }
  return (
    <RequestProvider value={request}>
      {editing === "profile" || !q.data ? (
        <Editor
          current={q.data ?? null}
          draftKey={draftKey}
          exit={() => (q.data ? edit("") : exit())}
          save={save}
        />
      ) : uploads.length ? (
        <PhotoManager me={q.data} initial={uploads} back={() => queue([])} />
      ) : editing === "photos" ? (
        <PhotoManager me={q.data} back={() => edit("")} />
      ) : editing === "widgets" ? (
        <WidgetScreen me={q.data} save={save} back={() => edit("")} />
      ) : (
        <Tabs
          tab={tab}
          go={go}
          me={q.data}
          request={request}
          exit={exit}
          edit={edit}
        />
      )}
    </RequestProvider>
  );
}
function usePeople(request: Request, path: string) {
  return useInfiniteQuery({
    queryKey: ["people", path],
    initialPageParam: "",
    queryFn: ({ pageParam }) => request<Page>(path + "&after=" + pageParam),
    getNextPageParam: (last) => last.Next || undefined,
  });
}
function Tabs({
  tab,
  go,
  me,
  request,
  exit,
  edit,
}: {
  tab: number;
  go: (n: number) => void;
  me: Profile;
  request: Request;
  exit: () => void;
  edit: (screen: Editing) => void;
}) {
  const cache = useQueryClient(),
    c = useColors();
  const [query, search] = useState(""),
    [region, local] = useState(false),
    [undo, remember] = useState<Profile>(),
    [detail, open] = useState<Profile>(),
    [chat, talk] = useState<Profile>(),
    [busy, wait] = useState(false),
    [reason, report] = useState(""),
    [alerts, notify] = useState(false);
  const people = usePeople(
    request,
    "/people?country=" + encodeURIComponent(region ? me.Country : ""),
  );
  const contacts = usePeople(request, "/connections?");
  const inbox = useQuery({
    queryKey: ["events"],
    queryFn: () => request<Event[]>("/events"),
  });
  const users = people.data?.pages.flatMap((p) => p.People) ?? [],
    friends = contacts.data?.pages.flatMap((p) => p.People) ?? [];
  const list = tab < 2 ? people : contacts;
  const send: Send = async (p, Kind, Body = "", Room = "") => {
    const Nonce = Crypto.randomUUID();
    await request("/action", "POST", {
      Peer: p.ID,
      Kind,
      Body,
      Room: Kind === "invite" ? Nonce : Room,
      Nonce,
    });
    await cache.invalidateQueries({ queryKey: ["events"] });
  };
  async function choose(p: Profile, k: string) {
    if (busy) return;
    wait(true);
    try {
      await send(p, k, k === "report" ? reason : "");
      if (k === "report") {
        Alert.alert("Report submitted");
        report("");
        return;
      }
      if (k === "pass") remember(p);
      else if (k === "undo") remember(undefined);
      open(undefined);
      await cache.invalidateQueries({ queryKey: ["people"] });
    } catch (e) {
      failure(e);
    } finally {
      wait(false);
    }
  }
  useBack(() => {
    if (chat) talk(undefined);
    else if (detail) {
      open(undefined);
      report("");
    } else if (alerts) notify(false);
    else if (tab !== 0) go(0);
    else return false;
    return true;
  });
  if (chat)
    return (
      <Chat
        peer={chat}
        me={me}
        request={request}
        send={send}
        back={() => talk(undefined)}
      />
    );
  if (detail)
    return (
      <PageView>
        <Btn
          on={() => {
            open(undefined);
            report("");
          }}
        >
          ← Back
        </Btn>
        <Card p={detail} full />
        {detail.Relation === "friends" ? (
          <Btn primary on={() => talk(detail)}>
            Message
          </Btn>
        ) : (
          <Row>
            {detail.Relation !== "sent" && (
              <Btn primary disabled={busy} on={() => choose(detail, "connect")}>
                {detail.Relation === "incoming" ? "Accept" : "Connect"}
              </Btn>
            )}
            <Btn disabled={busy} on={() => choose(detail, "pass")}>
              {detail.Relation === "sent" ? "Withdraw" : "Pass"}
            </Btn>
          </Row>
        )}
        <Field label="Report a concern" value={reason} onChangeText={report} />
        <Row>
          <Btn
            disabled={!reason.trim() || busy}
            on={() => choose(detail, "report")}
          >
            Submit report
          </Btn>
          <Btn
            danger
            on={() =>
              confirm("Block this person?", () => choose(detail, "block"))
            }
          >
            Block
          </Btn>
        </Row>
      </PageView>
    );
  const rows =
    tab === 1
      ? filterPeople(users, query)
      : tab === 3
        ? friends.filter((p) => p.Relation === "friends")
        : friends;
  const listing = !alerts && tab > 0 && tab < 4;
  return (
    <>
      <PageView
        key={alerts ? "alerts" : tab}
        rows={!listing ? undefined : list.isLoading || list.isError ? [] : rows}
        row={(p) => (
          <PersonRow
            p={p}
            tab={tab}
            last={
              tab === 3
                ? inbox.data?.find(
                    (e) =>
                      e.Kind !== "read" &&
                      (e.Peer === p.ID || e.Sender === p.ID),
                  )
                : undefined
            }
            on={() => (tab === 3 ? talk(p) : open(p))}
          />
        )}
        footer={
          !alerts && tab !== 4 ? (
            <>
              {listing && list.hasNextPage && (
                <Btn on={() => list.fetchNextPage()}>Load more</Btn>
              )}
              <Btn on={() => list.refetch()}>Refresh</Btn>
            </>
          ) : undefined
        }
      >
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <T size={32}>{alerts ? "Activity" : tabs[tab]}</T>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Toggle activity"
            style={{ padding: 12 }}
            onPress={() => notify(!alerts)}
          >
            <Bell color={c.accent} />
          </Pressable>
        </View>
        {alerts ? (
          <>
            <Btn on={() => notify(false)}>Close</Btn>
            {friends
              .filter((p) => p.Relation === "incoming")
              .map((p) => (
                <Btn key={p.ID} on={() => open(p)}>
                  {p.Name} wants to connect
                </Btn>
              ))}
            {inbox.isError ? (
              <Btn on={() => inbox.refetch()}>Retry activity</Btn>
            ) : inbox.isLoading ? (
              <ActivityIndicator />
            ) : !inbox.data?.some(
                (e) => e.Sender !== me.ID && e.Kind !== "read",
              ) ? (
              <T>No recent messages.</T>
            ) : (
              inbox.data
                ?.filter((e) => e.Sender !== me.ID && e.Kind !== "read")
                .map((e) => {
                  const who = friends.find((p) => p.ID === e.Sender);
                  const caption =
                    eventTitle[e.Kind] +
                    " · " +
                    new Date(e.Created).toLocaleDateString();
                  return who ? (
                    <Pressable
                      key={e.Seq}
                      accessibilityRole="button"
                      accessibilityLabel={"Chat with " + who.Name}
                      onPress={() => talk(who)}
                      style={{
                        paddingVertical: 10,
                        gap: 6,
                        borderBottomColor: c.line,
                        borderBottomWidth: 1,
                      }}
                    >
                      <T bold>{who.Name}</T>
                      <T size={14} tone="muted">
                        {caption}
                      </T>
                    </Pressable>
                  ) : (
                    <T key={e.Seq}>A friend · {caption}</T>
                  );
                })
            )}
          </>
        ) : tab === 4 ? (
          <Settings me={me} edit={edit} request={request} exit={exit} />
        ) : (
          <>
            {tab < 2 && !!me.Country && (
              <Row>
                <Btn primary={!region} on={() => local(false)}>
                  Worldwide
                </Btn>
                <Btn primary={region} on={() => local(true)}>
                  {me.Country}
                </Btn>
              </Row>
            )}
            {tab === 1 && (
              <Field
                label="Search loaded profiles by artist, movie or interest"
                placeholder="Search people and interests"
                value={query}
                onChangeText={search}
              />
            )}
            {list.isLoading ? (
              <ActivityIndicator />
            ) : list.isError ? (
              <Btn on={() => list.refetch()}>Retry loading</Btn>
            ) : tab === 0 ? (
              <>
                {users.length ? (
                  <Deck
                    key={users[0].ID}
                    p={users[0]}
                    next={users[1]}
                    busy={busy}
                    open={() => open(users[0])}
                    choose={(k) => choose(users[0], k)}
                  />
                ) : (
                  <T>You’re caught up. Check back for new people.</T>
                )}
                {undo && (
                  <Btn disabled={busy} on={() => choose(undo, "undo")}>
                    Undo pass
                  </Btn>
                )}
              </>
            ) : (
              !rows.length && (
                <T tone="muted">
                  {tab === 3
                    ? "Connect with someone to start chatting."
                    : "No people here yet."}
                </T>
              )
            )}
          </>
        )}
      </PageView>
      <View
        style={{ flexDirection: "row", borderTopWidth: 1, borderColor: c.line }}
      >
        {icons.map((Icon, i) => (
          <Pressable
            key={i}
            accessibilityRole="tab"
            accessibilityLabel={tabs[i]}
            accessibilityState={{ selected: tab === i }}
            onPress={() => {
              notify(false);
              go(i);
            }}
            style={{
              flex: 1,
              paddingVertical: 12,
              gap: 4,
              alignItems: "center",
            }}
          >
            <Icon size={22} color={tab === i ? c.accent : c.muted} />
            <T size={11} tone={tab === i ? "accent" : "muted"}>
              {tabs[i]}
            </T>
          </Pressable>
        ))}
      </View>
    </>
  );
}
function Settings({
  me,
  request,
  edit,
  exit,
}: {
  me: Profile;
  request: Request;
  edit: (screen: Editing) => void;
  exit: () => void;
}) {
  const [ready, set] = useState(Updates.useUpdates().isUpdatePending);
  async function check() {
    const result = await Updates.checkForUpdateAsync();
    if (!result.isAvailable) return Alert.alert("You’re up to date");
    await Updates.fetchUpdateAsync();
    set(true);
  }
  async function share() {
    const events: Event[] = [];
    let before = "";
    do {
      const page = await request<Event[]>("/export?before=" + before);
      events.push(...page);
      before = page.length === 100 ? String(page[99].Seq) : "";
    } while (before);
    await Share.share({ message: JSON.stringify({ me, events }) });
  }
  return (
    <>
      <Card p={me} full />
      <Btn primary on={() => edit("photos")}>
        Manage photos · {me.Photos?.length ?? 0} of {photoLimit}
      </Btn>
      <Btn on={() => edit("widgets")}>Edit widgets</Btn>
      <Btn on={() => edit("profile")}>Edit profile and privacy</Btn>
      <T>Watchlist · {me.Tags.watchlist?.join(", ") || "Empty"}</T>
      <T tone="muted">
        {name} · {Constants.expoConfig?.version}
      </T>
      {!__DEV__ && Updates.isEnabled && (
        <Btn
          on={() => {
            (ready ? Updates.reloadAsync() : check()).catch(failure);
          }}
        >
          {ready ? "Restart to update" : "Check for updates"}
        </Btn>
      )}
      <Btn
        on={() =>
          confirm("Share your profile, birth date and sent messages?", () =>
            share().catch(failure),
          )
        }
      >
        Export profile and sent messages
      </Btn>
      <Push request={request} />
      <Btn
        on={() =>
          unregister(request)
            .catch(() =>
              Alert.alert(
                "Could not turn off notifications",
                "You may still receive generic activity alerts on this device.",
              ),
            )
            .finally(exit)
        }
      >
        Sign out
      </Btn>
      <Btn
        danger
        on={() =>
          confirm(
            "Delete your social profile, connections and chat history? Your Phoenix login stays active.",
            () =>
              request("/me", "DELETE")
                .then(() =>
                  Secure.deleteItemAsync("social.device").finally(exit),
                )
                .catch(failure),
          )
        }
      >
        Delete social account
      </Btn>
    </>
  );
}
