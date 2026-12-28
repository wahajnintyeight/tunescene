import React, { useState, useEffect, useMemo } from "react";
import { AppState, View, ActivityIndicator } from "react-native";
import { useFonts } from "expo-font";
import { ask } from "./ask";
import { faces } from "./text";
import { Press } from "./motion";
import { Prompts } from "./Prompt";
import { usePush } from "./Push";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
  useInfiniteQuery,
  useQueryClient,
} from "@tanstack/react-query";
import * as Crypto from "expo-crypto";
import * as Secure from "expo-secure-store";
import Constants from "expo-constants";
import {
  Compass,
  Search,
  Users,
  MessageCircle,
  User,
  Bell,
  Settings as Gear,
} from "lucide-react-native";
import {
  base,
  deviceQA,
  login,
  restore,
  Session,
  client,
  expired,
  identity,
  type Request,
} from "./auth";
import {
  Bar,
  Btn,
  IconBtn,
  Row,
  Segment,
  TabBar,
  T,
  Field,
  PageView,
  useColors,
  failure,
  confirm,
} from "./ui";
import { type Page, type Profile, type Event, filterPeople } from "./model";
import { Editor } from "./Profile";
import { PhotoManager } from "./PhotoEditor";
import { WidgetScreen } from "./Widgets";
import { Me, type Screen } from "./Me";
import { Landing } from "./Landing";
import { SettingsScreen } from "./Settings";
import { RequestProvider } from "./images";
import type { Draft } from "./media";
import { Card, PersonRow, eventTitle } from "./People";
import { useBack } from "./ui";
import { Deck } from "./Deck";
import { Chat, type Send } from "./Chat";
type Editing = "" | Screen;
const name = Constants.expoConfig?.name;
const tabs = ["Discover", "Explore", "Connections", "Messages", "Profile"];
const notes = [
  "People who share your taste",
  "Search by artist, movie or interest",
  "Requests and friends",
  "Pick up where you left off",
  "What people see, and what they don’t",
];
const icons = [Compass, Search, Users, MessageCircle, User];
export default function App() {
  const c = useColors();
  // A font that fails to load falls back to the system one.
  const [loaded, broken] = useFonts(faces);
  const [session, set] = useState<Session | null>(null),
    [busy, wait] = useState(true),
    [pending, sign] = useState(""),
    [retry, again] = useState(false);
  const cache = useMemo(
    () =>
      new QueryClient({
        defaultOptions: { queries: { retry: 1, staleTime: 20000 } },
      }),
    [session],
  );
  async function enter(mode = "restore") {
    // Signing in keeps the landing page up; only restoring replaces it.
    if (mode === "restore") wait(true);
    else sign(mode);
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
      sign("");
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
          {busy || !(loaded || broken) ? (
            <ActivityIndicator style={{ flex: 1 }} color={c.accent} />
          ) : session ? (
            <QueryClientProvider client={cache}>
              <Home session={session} exit={exit} />
            </QueryClientProvider>
          ) : (
            <Landing
              name={name}
              pending={pending}
              retry={retry}
              enter={enter}
            />
          )}
        </SafeAreaView>
        <Prompts />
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
  // A tapped notification asks for the activity list.
  const [activity, showActivity] = useState(false);
  usePush(request, session.uid, !!q.data?.ID, () => {
    showActivity(true);
    void cache.invalidateQueries({
      predicate: (q) => q.queryKey[0] !== "me",
    });
  });
  // Screens with nothing to lose make way for it at once. Editors stay open.
  useEffect(() => {
    if (activity && (editing === "settings" || editing === "preview")) edit("");
  }, [activity, editing]);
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
    // Some networks and proxies refuse live connections. Until one opens, ask
    // for messages and requests instead.
    const poll = setInterval(() => {
      if (socket?.readyState === 1 || AppState.currentState !== "active")
        return;
      void cache.invalidateQueries({ queryKey: ["events"] });
      void cache.invalidateQueries({ queryKey: ["people", "/connections?"] });
    }, 5000);
    const listener = AppState.addEventListener("change", (state) => {
      stop();
      if (state === "active") void connect();
    });
    return () => {
      stopped = true;
      clearInterval(poll);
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
      {editing === "profile" || editing === "taste" || !q.data ? (
        <Editor
          start={editing === "taste" ? 1 : 0}
          current={q.data ?? null}
          draftKey={draftKey}
          identify={() => identity(session)}
          exit={() => (q.data ? edit("") : exit())}
          save={save}
        />
      ) : uploads.length ? (
        <PhotoManager me={q.data} initial={uploads} back={() => queue([])} />
      ) : editing === "photos" ? (
        <PhotoManager me={q.data} back={() => edit("")} />
      ) : editing === "widgets" ? (
        <WidgetScreen me={q.data} save={save} back={() => edit("")} />
      ) : editing === "settings" ? (
        <SettingsScreen
          me={q.data}
          request={request}
          update={(me) => cache.setQueryData(["me"], me)}
          back={() => edit("")}
          exit={exit}
        />
      ) : editing === "preview" ? (
        <Preview me={q.data} back={() => edit("")} />
      ) : (
        <Tabs
          tab={tab}
          go={go}
          me={q.data}
          request={request}
          edit={edit}
          activity={activity}
          seen={() => showActivity(false)}
        />
      )}
    </RequestProvider>
  );
}
function Preview({ me, back }: { me: Profile; back: () => void }) {
  useBack(() => {
    back();
    return true;
  });
  return (
    <PageView bar={<Bar title="Preview" back={back} />}>
      <T tone="muted">This is what people see when they open your profile.</T>
      <Card p={me} />
    </PageView>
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
  edit,
  activity,
  seen,
}: {
  tab: number;
  go: (n: number) => void;
  me: Profile;
  request: Request;
  edit: (screen: Editing) => void;
  activity: boolean;
  seen: () => void;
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
        ask("Report submitted");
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
  useEffect(() => {
    if (!activity) return;
    talk(undefined);
    open(undefined);
    report("");
    notify(true);
    seen();
  }, [activity]);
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
      <PageView
        bar={
          <Bar
            title="Profile"
            back={() => {
              open(undefined);
              report("");
            }}
          />
        }
      >
        <Card p={detail} />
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
        bar={
          alerts ? (
            <Bar title="Activity" back={() => notify(false)} />
          ) : undefined
        }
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
            quick={
              tab !== 2
                ? undefined
                : p.Relation === "incoming"
                  ? {
                      text: "Accept",
                      disabled: busy,
                      on: () => choose(p, "connect"),
                    }
                  : p.Relation === "friends"
                    ? { text: "Message", on: () => talk(p) }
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
              <Row>
                <Btn small on={() => list.refetch()}>
                  Refresh
                </Btn>
              </Row>
            </>
          ) : undefined
        }
      >
        {!alerts && (
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <View style={{ flex: 1 }}>
              <T size={28}>{tabs[tab]}</T>
              <T size={14} tone="muted">
                {notes[tab]}
              </T>
            </View>
            <View style={{ flexDirection: "row" }}>
              <IconBtn Icon={Bell} label="Activity" on={() => notify(true)} />
              {tab === 4 && (
                <IconBtn
                  Icon={Gear}
                  label="Settings"
                  on={() => edit("settings")}
                />
              )}
            </View>
          </View>
        )}
        {alerts ? (
          <>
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
                    <Press
                      key={e.Seq}
                      accessibilityRole="button"
                      accessibilityLabel={"Chat with " + who.Name}
                      onPress={() => talk(who)}
                      style={{
                        padding: 14,
                        gap: 4,
                        borderRadius: 20,
                        backgroundColor: c.panel,
                      }}
                    >
                      <T bold>{who.Name}</T>
                      <T size={14} tone="muted">
                        {caption}
                      </T>
                    </Press>
                  ) : (
                    <T key={e.Seq}>A friend · {caption}</T>
                  );
                })
            )}
          </>
        ) : tab === 4 ? (
          <Me me={me} open={edit} />
        ) : (
          <>
            {tab < 2 && !!me.Country && (
              <Segment
                options={[{ text: "Worldwide" }, { text: me.Country }]}
                at={region ? 1 : 0}
                on={(i) => local(i === 1)}
              />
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
      <TabBar
        tabs={tabs.map((title, i) => ({ title, Icon: icons[i] }))}
        at={tab}
        on={(i) => {
          notify(false);
          go(i);
        }}
      />
    </>
  );
}
