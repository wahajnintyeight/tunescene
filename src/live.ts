import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { base, expired, type Request, type Session } from "./auth";
import { refreshChat } from "./room";

// Which friends have the app open, by profile ID. Undefined until the gateway
// says anything, which older ones never do. Null when this phone lost its own
// connection, so nobody can be vouched for.
export type Friends = Record<string, boolean> | null | undefined;

export const discovering = (key: readonly unknown[]) =>
  key[0] === "people" && String(key[1]).startsWith("/people?");

// How long the last known statuses stand without a connection.
const trusted = 10000;

// Keeps everything on screen current for as long as the app is open.
export function useLive(
  session: Session,
  request: Request,
  me: string | undefined,
  exit: () => void,
): Friends {
  const cache = useQueryClient();
  const [friends, know] = useState<Friends>();
  useEffect(() => {
    if (!me) return;
    let socket: WebSocket | undefined,
      timer: ReturnType<typeof setTimeout>,
      lost: ReturnType<typeof setTimeout> | undefined,
      stopped = false,
      attempt = 0,
      generation = 0;
    const connected = () => socket?.readyState === 1;
    function news() {
      refreshChat(cache);
      void cache.invalidateQueries({
        predicate: (q) =>
          !["me", "events", "chats", "music", "room", "rooms"].includes(
            String(q.queryKey[0]),
          ) && !discovering(q.queryKey),
      });
      // Every swipe is news too. Discover reloads when it is next opened,
      // rather than between two cards.
      void cache.invalidateQueries({
        predicate: (q) => discovering(q.queryKey),
        refetchType: "none",
      });
    }
    // Counts from the first sign of trouble, not from the latest failed try.
    function doubt() {
      lost ??= setTimeout(() => know((x) => x && null), trusted);
    }
    function trust() {
      clearTimeout(lost);
      lost = undefined;
    }
    function learn(online: Record<string, boolean>, all: boolean) {
      trust();
      know((x) => (all ? online : { ...x, ...online }));
    }
    async function connect() {
      const id = ++generation;
      try {
        const token = await session.get();
        if (stopped || id !== generation) return;
        const ws = new (WebSocket as any)(
          base.replace(/^http/, "ws") + "/live?friends=1",
          null,
          { headers: { Authorization: "Bearer " + token } },
        ) as WebSocket;
        socket = ws;
        // The first word is about every friend, the rest about changes.
        let first = true;
        ws.onopen = () => {
          attempt = 0;
          void cache.invalidateQueries();
        };
        ws.onmessage = (message) => {
          if (id !== generation) return;
          let online;
          try {
            online = JSON.parse(String(message.data))?.Online;
          } catch {
            /* Anything else means there is something new. */
          }
          if (!online) return news();
          learn(online, first);
          first = false;
        };
        ws.onclose = () => {
          if (!stopped && id === generation) {
            doubt();
            later();
          }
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
      trust();
      // Closing it on purpose is what shows this member offline right away.
      socket?.close();
      socket = undefined;
    }
    // A push can start the app with nobody looking at it.
    let away = AppState.currentState === "background";
    if (!away) void connect();
    // Some networks and proxies refuse live connections. Until one opens, ask
    // what is new. The server answers when there is something.
    let mark = "",
      seen = "",
      works = false,
      waiting = false,
      next: ReturnType<typeof setTimeout> | undefined;
    async function ask() {
      if (stopped || waiting) return;
      let pause = 5000;
      if (!connected() && AppState.currentState === "active") {
        waiting = true;
        try {
          const got = await request<{
            Mark?: string;
            Friends?: string;
            Online?: Record<string, boolean>;
          }>(
            "/changes?seen=" +
              encodeURIComponent(mark) +
              "&friends=" +
              encodeURIComponent(seen),
          );
          if (typeof got?.Mark !== "string") throw Error("No mark");
          if (mark && got.Mark !== mark && !stopped) news();
          mark = got.Mark;
          // A socket that opened meanwhile knows better.
          if (got.Online && !stopped && !connected()) {
            seen = got.Friends ?? "";
            learn(got.Online, true);
          }
          works = true;
          pause = 50;
        } catch {
          works = false;
          doubt();
        }
        waiting = false;
      }
      clearTimeout(next);
      if (!stopped) next = setTimeout(ask, pause);
    }
    // Long enough for a socket to open first. Both at once would keep this
    // member online for a while after leaving.
    const soon = () => {
      clearTimeout(next);
      next = setTimeout(ask, 2000);
    };
    soon();
    // A server that cannot do that is asked for messages and requests.
    const poll = setInterval(() => {
      if (works || connected() || AppState.currentState !== "active") return;
      void cache.invalidateQueries({ queryKey: ["events"] });
      void cache.invalidateQueries({ queryKey: ["chats"] });
      void cache.invalidateQueries({ queryKey: ["people", "/connections?"] });
      void cache.invalidateQueries({ queryKey: ["people", "/requests"] });
    }, 5000);
    const listener = AppState.addEventListener("change", (state) => {
      // iOS says inactive under a notification or an alert. Nobody left.
      if (state === "inactive") return;
      if (state === "active") {
        if (!away) return;
        away = false;
        doubt();
        void connect();
        soon();
      } else {
        away = true;
        stop();
      }
    });
    return () => {
      stopped = true;
      clearTimeout(next);
      clearInterval(poll);
      listener.remove();
      stop();
    };
  }, [me]);
  return friends;
}
