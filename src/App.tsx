import { refreshChat } from "./room";
import { chatHistory } from "./chatHistory";
import React, { useState, useEffect, useMemo } from "react";
import {
  AppState,
  Pressable,
  StatusBar,
  View,
  ActivityIndicator,
  useColorScheme,
} from "react-native";
import { useFonts } from "expo-font";
import { ask } from "./ask";
import { faces } from "./text";
import { Prompts } from "./Prompt";
import { Banner } from "./Banner";
import { notice } from "./notices";
import { usePush, type Tap } from "./Push";
import { useOutbox, type Outbox } from "./outbox";
import { Safety } from "./Safety";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
  useInfiniteQuery,
  type InfiniteData,
  keepPreviousData,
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
  MoreHorizontal,
  Settings as Gear,
  X,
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
  Empty,
  IconBtn,
  Row,
  Segment,
  TabBar,
  T,
  Field,
  PageView,
  useColors,
  failure,
} from "./ui";
import {
  favorites,
  type Page,
  type Profile,
  type Event,
  type Talk,
} from "./model";
import { Editor } from "./Profile";
import { PhotoManager } from "./PhotoEditor";
import { WidgetScreen } from "./Widgets";
import { Me, type Screen } from "./Me";
import { Landing } from "./Landing";
import { EmailScreen } from "./EmailScreen";
import { SettingsScreen } from "./Settings";
import { RequestProvider } from "./images";
import type { Draft } from "./media";
import { Card, PersonRow } from "./People";
import { useBack } from "./ui";
import { Rest, rest } from "./Rest";
import { Deck } from "./Deck";
import { Chat, type Send } from "./Chat";
import { ListeningProvider } from "./listening/Listening";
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
  const c = useColors(),
    light = useColorScheme() === "light";
  const [loaded, broken] = useFonts(faces);
  const [session, set] = useState<Session | null>(null),
    [busy, wait] = useState(true),
    [pending, sign] = useState(""),
    [retry, again] = useState(false),
    [emailPage, showEmail] = useState(false);
  const cache = useMemo(
    () =>
      new QueryClient({
        defaultOptions: { queries: { retry: 1, staleTime: 20000 } },
      }),
    [session],
  );
  async function enter(mode = "restore") {
    if (mode === "email") {
      showEmail(true);
      return;
    }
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
          ) : emailPage ? (
            <EmailScreen
              back={() => showEmail(false)}
              done={(s) => {
                showEmail(false);
                set(s);
              }}
            />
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
        <Banner />
        <Rest />
        <StatusBar barStyle={light ? "dark-content" : "light-content"} />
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
  const outbox = useOutbox(
    request,
    () => {
      void cache.invalidateQueries({ queryKey: ["events"] });
      void cache.invalidateQueries({ queryKey: ["chats"] });
    },
    session,
    exit,
  );
  // What a tapped notification is about, until its screen opens.
  const [target, aim] = useState<Tap>();
  // The chat open on screen right now, if any, so a banner for it is left
  // out: its new message already lands in the open thread. Tabs reports
  // this; must not itself trigger a render here.
  const openPeer = React.useRef<string | undefined>(undefined);
  function open(about: Tap) {
    void cache.invalidateQueries({
      predicate: (q) => q.queryKey[0] !== "me",
    });
    aim(about);
  }
  usePush(request, session.uid, !!q.data?.ID, open, (about) => {
    if (about.peer && about.peer === openPeer.current) return;
    notice({
      title: about.title || "New activity",
      body: about.body,
      kind: about.kind,
      tap: () => open(about),
    });
  });
  // Screens with nothing to lose make way for it at once. Editors stay open.
  useEffect(() => {
    if (target && (editing === "settings" || editing === "preview")) edit("");
  }, [target, editing]);
  const draftKey = "onboarding." + session.uid;
  useEffect(() => {
    if (!q.data?.ID) return;
    let socket: WebSocket | undefined,
      timer: ReturnType<typeof setTimeout>,
      stopped = false,
      attempt = 0,
      generation = 0;
    function news() {
      refreshChat(cache);
      void cache.invalidateQueries({
        predicate: (q) =>
          !["me", "events", "chats", "music", "room", "rooms"].includes(
            String(q.queryKey[0]),
          ),
      });
    }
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
        ws.onmessage = news;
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
    // what is new. The server answers when there is something.
    let mark = "",
      works = false,
      waiting = false,
      next: ReturnType<typeof setTimeout> | undefined;
    async function ask() {
      if (stopped || waiting) return;
      let pause = 5000;
      if (socket?.readyState !== 1 && AppState.currentState === "active") {
        waiting = true;
        try {
          const got = await request<{ Mark?: string }>(
            "/changes?seen=" + encodeURIComponent(mark),
          );
          if (typeof got?.Mark !== "string") throw Error("No mark");
          if (mark && got.Mark !== mark && !stopped) news();
          mark = got.Mark;
          works = true;
          pause = 50;
        } catch {
          works = false;
        }
        waiting = false;
      }
      clearTimeout(next);
      if (!stopped) next = setTimeout(ask, pause);
    }
    next = setTimeout(ask, 1000);
    // A server that cannot do that is asked for messages and requests.
    const poll = setInterval(() => {
      if (
        works ||
        socket?.readyState === 1 ||
        AppState.currentState !== "active"
      )
        return;
      void cache.invalidateQueries({ queryKey: ["events"] });
      void cache.invalidateQueries({ queryKey: ["chats"] });
      void cache.invalidateQueries({ queryKey: ["people", "/connections?"] });
      void cache.invalidateQueries({ queryKey: ["people", "/requests"] });
    }, 5000);
    const listener = AppState.addEventListener("change", (state) => {
      stop();
      if (state === "active") {
        void connect();
        void ask();
      }
    });
    return () => {
      stopped = true;
      clearTimeout(next);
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
  const page = (
    <>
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
          session={session}
          tab={tab}
          go={go}
          me={q.data}
          request={request}
          edit={edit}
          outbox={outbox}
          target={target}
          reached={() => aim(undefined)}
          reportOpen={(peer) => (openPeer.current = peer)}
        />
      )}
    </>
  );
  return (
    <RequestProvider value={request}>
      {/* Around every page, so the music outlasts whichever is open. */}
      {q.data ? (
        <ListeningProvider request={request} me={q.data.ID}>
          {page}
        </ListeningProvider>
      ) : (
        page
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
function usePeople(
  request: Request,
  path: string,
  enabled: boolean,
  // Leaves the last results up while the next search loads.
  keep = false,
) {
  return useInfiniteQuery({
    enabled,
    placeholderData: keep ? keepPreviousData : undefined,
    queryKey: ["people", path],
    initialPageParam: "",
    queryFn: ({ pageParam }) => request<Page>(path + "&after=" + pageParam),
    getNextPageParam: (last) => last.Next || undefined,
  });
}
function Tabs({
  session,
  tab,
  go,
  me,
  request,
  edit,
  outbox,
  target,
  reached,
  reportOpen,
}: {
  session: Session;
  tab: number;
  go: (n: number) => void;
  me: Profile;
  request: Request;
  edit: (screen: Editing) => void;
  outbox: Outbox;
  target?: Tap;
  reached: () => void;
  // The peer of the chat now open over the tabs, if any.
  reportOpen: (peer?: string) => void;
}) {
  const cache = useQueryClient(),
    c = useColors();
  const [query, search] = useState(""),
    [term, look] = useState(""),
    [region, local] = useState(false),
    [undo, remember] = useState<Profile>(),
    // Profiles and chats opened over the tabs. Back closes the top one.
    [stack, show] = useState<{ at: "profile" | "chat"; p: Profile }[]>([]),
    [busy, wait] = useState(false),
    [safety, protect] = useState(false),
    [alerts, notify] = useState(false);
  // Each screen only loads what it shows. The gateway allows 150 requests a
  // minute, and every message received asks for all of these again.
  const top = stack[stack.length - 1];
  useEffect(() => {
    reportOpen(top?.at === "chat" ? top.p.ID : undefined);
  }, [top]);
  // Searches once typing pauses.
  useEffect(() => {
    const later = setTimeout(() => look(query.trim()), 350);
    return () => clearTimeout(later);
  }, [query]);
  const people = usePeople(
    request,
    "/people?country=" +
      encodeURIComponent(region ? me.Country : "") +
      (tab === 1 && term ? "&q=" + encodeURIComponent(term) : ""),
    !top && !alerts && tab < 2,
    tab === 1,
  );
  const contacts = usePeople(
    request,
    "/connections?",
    !top && !alerts && tab === 2,
  );
  const asking = useQuery({
    enabled: !top,
    queryKey: ["people", "/requests"],
    queryFn: () => request<Profile[]>("/requests"),
  });
  const inbox = useQuery({
    enabled: !top && alerts,
    queryKey: ["events"],
    queryFn: () => request<Event[]>("/events"),
  });
  const chats = useQuery({
    queryKey: ["chats"],
    queryFn: () => request<Talk[]>("/chats"),
  });
  const talks = useMemo(() => chats.data ?? [], [chats.data]);
  const talkByPerson = useMemo(
    () => new Map(talks.map((t) => [t.Person.ID, t])),
    [talks],
  );
  const warmChat = (id: string) =>
    void cache.prefetchInfiniteQuery(chatHistory(request, id));
  const back = () => {
    rest();
    protect(false);
    show((s) => s.slice(0, -1));
  };
  // A chat and its person's profile lead to each other. Going back to the one
  // underneath beats piling up copies.
  const over = (at: "profile" | "chat") => (p: Profile) => {
    rest();
    show((s) => {
      const under = s[s.length - 2];
      return under?.at === at && under.p.ID === p.ID
        ? s.slice(0, -1)
        : [...s, { at, p }];
    });
  };
  const open = over("profile"),
    talk = over("chat");
  // Requests refresh more often than this list, so they correct it.
  const users = (people.data?.pages.flatMap((p) => p.People) ?? []).map((p) =>
      p.Relation === "new" ? (asking.data?.find((x) => x.ID === p.ID) ?? p) : p,
    ),
    friends = contacts.data?.pages.flatMap((p) => p.People) ?? [];
  const list = tab < 2 ? people : contacts,
    loading = tab === 3 ? chats : list;
  const send: Send = async (p, Kind, Body = "", Room = "") => {
    const Nonce = Crypto.randomUUID();
    await request("/action", "POST", {
      Peer: p.ID,
      Kind,
      Body,
      Room: Kind === "invite" ? Nonce : Room,
      Nonce,
    });
    void cache.invalidateQueries({ queryKey: ["chats"] });
    await cache.invalidateQueries({ queryKey: ["events"] });
  };
  // Shows the result in lists already on screen, ahead of the refresh.
  function settle(id: string, k: string) {
    if (k === "undo") return;
    const change = (path: string, list: Profile[]) =>
      list.flatMap((p) =>
        p.ID !== id
          ? [p]
          : k === "block" || path === "/requests"
            ? []
            : k === "pass"
              ? path.includes("&q=")
                ? [p]
                : []
              : path.startsWith("/people") && !path.includes("&q=")
                ? []
                : [
                    {
                      ...p,
                      Relation:
                        p.Relation === "incoming" || p.Relation === "friends"
                          ? "friends"
                          : "sent",
                    },
                  ],
      );
    for (const [key, data] of cache.getQueriesData<
      Profile[] | InfiniteData<Page>
    >({ queryKey: ["people"] })) {
      if (!data) continue;
      const path = String(key[1]);
      cache.setQueryData(
        key,
        Array.isArray(data)
          ? change(path, data)
          : {
              ...data,
              pages: data.pages.map((x) => ({
                ...x,
                People: change(path, x.People),
              })),
            },
      );
    }
  }
  async function choose(p: Profile, k: string, reason = "") {
    if (busy) return;
    wait(true);
    try {
      await send(p, k, reason);
      protect(false);
      if (k === "report") {
        ask("Report submitted", "Thank you. You can also block them.");
        return;
      }
      if (k === "pass") remember(p);
      else if (k === "undo") remember(undefined);
      settle(p.ID, k);
      show([]);
      await cache.invalidateQueries({ queryKey: ["people"] });
    } catch (e) {
      failure(e);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    if (!target) return;
    const { kind, peer } = target;
    const who = kind !== "request" && peer && talkByPerson.get(peer)?.Person;
    // A new friend may not be in the list this device last loaded.
    if (peer && kind !== "request" && !who && chats.isFetching) return;
    protect(false);
    show(who ? [{ at: "chat", p: who }] : []);
    if (who) go(3);
    notify(!who);
    reached();
  }, [target, chats.data, chats.isFetching]);
  useBack(() => {
    if (top) back();
    else if (alerts) notify(false);
    else if (tab !== 0) go(0);
    else return false;
    return true;
  });
  const guard = safety && top && (
    <Safety
      p={top.p}
      busy={busy}
      close={() => protect(false)}
      report={(reason) => choose(top.p, "report", reason)}
      block={() => choose(top.p, "block")}
    />
  );
  if (top?.at === "chat")
    return (
      <>
        <Chat
          key={top.p.ID}
          peer={top.p}
          session={session}
          me={me}
          request={request}
          send={send}
          back={back}
          profile={() => open(top.p)}
          protect={() => {
            rest();
            protect(true);
          }}
          outbox={outbox}
        />
        {guard}
      </>
    );
  if (top) {
    const detail = top.p;
    return (
      <PageView
        bar={
          <Bar
            title="Profile"
            back={back}
            menu={{
              Icon: MoreHorizontal,
              label: "Report or block",
              on: () => protect(true),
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
        {guard}
      </PageView>
    );
  }
  const requests =
    asking.data ?? friends.filter((p) => p.Relation === "incoming");
  // Requests sit above this list, so they are left out of it.
  const rows =
    tab === 1
      ? users
      : tab === 3
        ? talks.map((t) => t.Person)
        : friends.filter((p) => p.Relation !== "incoming");
  const searching =
    tab === 1 && (query.trim() !== term || people.isPlaceholderData);
  const asks = requests.map((p) => (
    <PersonRow
      key={p.ID}
      p={p}
      tab={2}
      quick={{
        text: "Accept",
        disabled: busy,
        on: () => choose(p, "connect"),
      }}
      decline={() => choose(p, "pass")}
      on={() => open(p)}
    />
  ));
  // Messages have their own tab, so this is everything else friends did.
  const happened = (inbox.data ?? []).flatMap((e) => {
    const who = talkByPerson.get(e.Sender)?.Person;
    return who && !["read", "message"].includes(e.Kind) ? [{ e, who }] : [];
  });
  const tasted = Object.entries(me.Tags ?? {}).some(
    ([k, v]) => v.length && !["watched", "watchlist"].includes(k),
  );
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
        rows={
          !listing
            ? undefined
            : loading.isLoading || (loading.isError && !loading.data)
              ? []
              : rows
        }
        row={(p) => (
          <PersonRow
            p={p}
            tab={tab}
            talk={tab === 3 ? talkByPerson.get(p.ID) : undefined}
            unsent={
              tab === 3
                ? outbox.items.findLast(
                    (m) => m.Peer === p.ID && m.state !== "sent",
                  )
                : undefined
            }
            quick={
              tab !== 2
                ? undefined
                : p.Relation === "friends"
                  ? { text: "Message", on: () => talk(p) }
                  : undefined
            }
            on={() => (tab === 3 ? talk(p) : open(p))}
            onPressIn={tab === 3 ? () => warmChat(p.ID) : undefined}
          />
        )}
        refresh={() =>
          alerts
            ? Promise.all([inbox.refetch(), asking.refetch(), chats.refetch()])
            : tab === 4
              ? cache.refetchQueries({ queryKey: ["me"] })
              : tab === 2
                ? Promise.all([contacts.refetch(), asking.refetch()])
                : loading.refetch()
        }
        more={
          tab !== 3 && list.hasNextPage && !list.isFetching
            ? () => void list.fetchNextPage()
            : undefined
        }
        footer={
          !listing || tab === 3 ? undefined : list.isFetchingNextPage ? (
            <ActivityIndicator color={c.accent} />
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
              <IconBtn
                Icon={Bell}
                label="Activity"
                on={() => {
                  rest();
                  notify(true);
                }}
              />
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
            {asks}
            {inbox.isError && !inbox.data ? (
              <Btn on={() => inbox.refetch()}>Retry activity</Btn>
            ) : inbox.isLoading || asking.isLoading ? (
              <ActivityIndicator />
            ) : (
              !requests.length &&
              !happened.length && (
                <Empty
                  Icon={Bell}
                  title="Nothing new yet"
                  detail="Connection requests, session invitations and picks show up here."
                />
              )
            )}
            {happened.map(({ e, who }) => (
              <PersonRow
                key={e.Seq}
                p={who}
                tab={3}
                talk={{ Person: who, Last: e, Unread: 0 }}
                on={() => talk(who)}
              />
            ))}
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
              <View style={{ justifyContent: "center" }}>
                <Field
                  bare
                  label="Search people and interests"
                  placeholder="Search people and interests"
                  value={query}
                  onChangeText={search}
                  maxLength={80}
                />
                {!!query && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Clear search"
                    onPress={() => search("")}
                    style={{
                      position: "absolute",
                      right: 4,
                      width: 48,
                      height: 48,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <X size={20} color={c.muted} />
                  </Pressable>
                )}
              </View>
            )}
            {tab === 1 && !query && !!favorites(me, 8).length && (
              <View style={{ gap: 8 }}>
                <T size={14} tone="muted">
                  Who else likes…
                </T>
                <Row>
                  {favorites(me, 8).map((x) => (
                    <Btn small key={x} on={() => search(x)}>
                      {x}
                    </Btn>
                  ))}
                </Row>
              </View>
            )}
            {tab === 2 && !!asks.length && (
              <View style={{ gap: 8 }}>
                <T size={14} tone="muted" bold>
                  Wants to connect
                </T>
                {asks}
                {!!rows.length && (
                  <View style={{ marginTop: 8 }}>
                    <T size={14} tone="muted" bold>
                      Everyone else
                    </T>
                  </View>
                )}
              </View>
            )}
            {loading.isLoading ? (
              <ActivityIndicator />
            ) : loading.isError && !loading.data ? (
              <Btn on={() => void loading.refetch()}>Retry loading</Btn>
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
                  <Empty
                    Icon={Compass}
                    title={
                      region
                        ? `You’re caught up in ${me.Country}`
                        : "You’re caught up"
                    }
                    detail={
                      region
                        ? "There may be more people elsewhere."
                        : tasted
                          ? "New people show up here as they join. More picks help us place you."
                          : "Add what you love, so we can show who shares it."
                    }
                    action={
                      region
                        ? { text: "Look worldwide", on: () => local(false) }
                        : tasted
                          ? { text: "Add more taste", on: () => edit("taste") }
                          : { text: "Add your taste", on: () => edit("taste") }
                    }
                  />
                )}
                {undo && (
                  <Btn disabled={busy} on={() => choose(undo, "undo")}>
                    Undo pass
                  </Btn>
                )}
              </>
            ) : (
              !rows.length &&
              (searching ? (
                <ActivityIndicator color={c.accent} />
              ) : tab === 1 ? (
                <Empty
                  Icon={Search}
                  title={
                    term ? `No one matches “${term}”` : "No people here yet"
                  }
                  detail={
                    term
                      ? region
                        ? "Try Worldwide, or another artist, movie or name."
                        : "Try another artist, movie or name."
                      : "New people show up here as they join."
                  }
                />
              ) : tab === 2 && requests.length ? null : (
                <Empty
                  Icon={tab === 3 ? MessageCircle : Users}
                  title={tab === 3 ? "No chats yet" : "No people here yet"}
                  detail="Connect with someone who shares your taste to start talking."
                  action={{ text: "Find people", on: () => go(0) }}
                />
              ))
            )}
          </>
        )}
      </PageView>
      <TabBar
        tabs={tabs.map((title, i) => ({
          title,
          Icon: icons[i],
          ...(i === 2 && { count: requests.length, unit: "new" }),
          ...(i === 3 && { count: talks.reduce((n, t) => n + t.Unread, 0) }),
        }))}
        at={tab}
        on={(i) => {
          rest();
          notify(false);
          go(i);
        }}
      />
    </>
  );
}
