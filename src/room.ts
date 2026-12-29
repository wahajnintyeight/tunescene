import { useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import type { Session } from "./auth";
import type { Event } from "./model";

const pending = new WeakMap<QueryClient, ReturnType<typeof setTimeout>>();
export function refreshChat(cache: QueryClient) {
  clearTimeout(pending.get(cache));
  pending.set(
    cache,
    setTimeout(() => {
      pending.delete(cache);
      void cache.invalidateQueries({ queryKey: ["events"] });
      void cache.invalidateQueries({ queryKey: ["chats"] });
      // An invitation to listen arrives as a message.
      void cache.invalidateQueries({ queryKey: ["rooms"] });
    }, 250),
  );
}

export function useRoom(
  session: Session | undefined,
  peer: string,
  events: Event[],
) {
  const cache = useQueryClient();
  const [visible, show] = useState(false);
  const api = useRef({ change: (_text: string) => {}, stop: () => {} });
  const newest = events.find(
    (e) => e.Sender === peer && e.Kind === "message",
  )?.Seq;
  const previous = useRef(newest);
  useEffect(() => {
    if (newest !== previous.current && newest !== undefined) show(false);
    previous.current = newest;
  }, [newest, peer]);
  useEffect(() => {
    const url = process.env.EXPO_PUBLIC_SOCKET;
    if (!url || !session || session.closed) return;
    let ws: WebSocket | undefined,
      generation = 0,
      attempt = 0,
      joined = false,
      stopped = false,
      sending = false,
      lastStart = 0;
    let retry: ReturnType<typeof setTimeout> | undefined,
      idle: ReturnType<typeof setTimeout> | undefined,
      expiry: ReturnType<typeof setTimeout> | undefined;
    const send = (typing: boolean) => {
      if (joined && ws?.readyState === 1)
        ws.send(JSON.stringify({ action: "chatTyping", data: { typing } }));
    };
    const stopTyping = () => {
      clearTimeout(idle);
      if (sending) send(false);
      sending = false;
      lastStart = 0;
    };
    api.current = {
      stop: stopTyping,
      change: (text) => {
        if (!text.trim()) return stopTyping();
        if (!joined) return;
        if (!sending || Date.now() - lastStart >= 2500) {
          send(true);
          sending = true;
          lastStart = Date.now();
        }
        clearTimeout(idle);
        idle = setTimeout(stopTyping, 4000);
      },
    };
    const close = () => {
      generation++;
      clearTimeout(retry);
      clearTimeout(expiry);
      stopTyping();
      joined = false;
      show(false);
      const old = ws;
      ws = undefined;
      old?.close();
    };
    const later = () => {
      if (!stopped && AppState.currentState === "active")
        retry = setTimeout(connect, Math.min(30000, 1000 * 2 ** attempt++));
    };
    async function connect() {
      const id = ++generation;
      try {
        const token = await session!.get();
        if (stopped || id !== generation || session!.closed) return;
        const socket = new WebSocket(url!);
        ws = socket;
        socket.onopen = () => {
          if (id === generation)
            socket.send(
              JSON.stringify({ action: "joinChatRoom", data: { token, peer } }),
            );
        };
        socket.onmessage = (message) => {
          if (id !== generation) return;
          try {
            const frame = JSON.parse(message.data);
            if (frame.action === "chatJoinResult") {
              if (frame.data?.ok === true) {
                joined = true;
                attempt = 0;
              } else {
                close();
                later();
              }
            } else if (joined && frame.action === "chatChanged")
              refreshChat(cache);
            else if (
              joined &&
              frame.action === "chatTyping" &&
              frame.data?.sender === peer
            ) {
              clearTimeout(expiry);
              show(frame.data.typing === true);
              if (frame.data.typing === true)
                expiry = setTimeout(() => show(false), 5000);
            }
          } catch {
            /* Ignore malformed frames. */
          }
        };
        socket.onclose = () => {
          if (id !== generation) return;
          close();
          later();
        };
        socket.onerror = () => {
          if (id === generation) socket.close();
        };
      } catch {
        if (id === generation) later();
      }
    }
    if (AppState.currentState === "active") void connect();
    const listener = AppState.addEventListener("change", (state) => {
      close();
      if (state === "active") void connect();
    });
    return () => {
      stopped = true;
      listener.remove();
      close();
      api.current = { change: () => {}, stop: () => {} };
    };
  }, [session, peer, cache]);
  return {
    visible,
    change: (text: string) => api.current.change(text),
    stop: () => api.current.stop(),
  };
}
