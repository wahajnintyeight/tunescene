import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as Crypto from "expo-crypto";
import type { Request } from "../auth";
import {
  statusOf,
  type Moment,
  type Music,
  type Order,
  type Room,
} from "./api";
import { canRetry, previewRoom } from "./preview";
import {
  acceptRoom,
  clockOffset,
  targetPosition,
  type ClockSample,
} from "./sync";

// Follows one room. The server decides what plays and where. This phone only
// asks, estimates the server's clock, and works out where it should be.
export function useListening(
  request: Request,
  me: string,
  id: string,
  // Only matters for a server that answers at once: on screen it is asked every
  // 2 s, and minimised just often enough to count as present.
  shown: boolean,
) {
  const cache = useQueryClient();
  const samples = useRef<ClockSample[]>([]);
  const [front, focus] = useState(AppState.currentState !== "background");
  const [pending, count] = useState(0);
  const [preview, showPreview] = useState<Room>();
  const [marks, showMarks] = useState<(Moment & { room: string })[]>([]);
  const aliases = useRef(new Map<string, string>());
  const key = ["room", id];
  // Every reply carries the server's time, commands included.
  const timed = useCallback(
    async (path: string, method?: string, body?: unknown) => {
      const sent = Date.now();
      const room = await request<Room>("/rooms/" + id + path, method, body);
      // Ten recent samples, so a changed device clock is soon forgotten. An
      // "add" waits for the catalogue, and its slow reply loses to the others.
      samples.current = [
        ...samples.current,
        // Time spent waiting at the server says nothing about the way there.
        { sent: sent + (room.Held ?? 0), received: Date.now(), now: room.Now },
      ].slice(-10);
      return acceptRoom(cache.getQueryData<Room>(["room", id]), room);
    },
    [request, id, cache],
  );
  useEffect(() => {
    samples.current = [];
  }, [id]);
  useEffect(() => {
    const listener = AppState.addEventListener("change", (s) => {
      if (s === "active") {
        // The device may have slept, or its clock may have been set.
        samples.current = [];
        void cache.invalidateQueries({ queryKey: ["room"] });
      }
      focus(s !== "background");
    });
    return () => listener.remove();
  }, [cache]);
  const query = useQuery({
    queryKey: key,
    enabled: !!id && front,
    queryFn: () => {
      const seen = cache.getQueryData<Room>(key)?.Tag;
      return timed(seen ? "?seen=" + encodeURIComponent(seen) : "");
    },
    retry: false,
    staleTime: 0,
  });
  // Ask again as soon as there is an answer. The server holds the question
  // until the room changes, so a pause arrives at once.
  const { isFetching, refetch, dataUpdatedAt, errorUpdatedAt } = query;
  const over = statusOf(query.error) === 404;
  const wait =
    query.data?.Tag && !query.isError
      ? 50
      : shown || query.isError
        ? 2000
        : 8000;
  useEffect(() => {
    if (!id || !front || isFetching || over) return;
    const timer = setTimeout(
      () => void refetch({ cancelRefetch: false }),
      wait,
    );
    return () => clearTimeout(timer);
  }, [
    id,
    front,
    isFetching,
    over,
    wait,
    refetch,
    dataUpdatedAt,
    errorUpdatedAt,
  ]);
  const confirmed = id ? query.data : undefined;
  const room = useMemo(() => {
    if (!confirmed) return;
    let visible = confirmed;
    if (
      preview &&
      confirmed.ID === preview.ID &&
      confirmed.Version === preview.Version &&
      confirmed.Host === me
    ) {
      visible = {
        ...confirmed,
        Current: preview.Current,
        // The same version, so the same songs apart from this order.
        Queue: preview.Queue,
        Status: preview.Status,
        At: preview.At,
        Position: preview.Position,
      };
    }
    const local = marks.filter((m) => m.room === id);
    if (!local.length && !aliases.current.size) return visible;
    const saved = (visible.Moments ?? []).map((m) => {
      const ID = aliases.current.get(m.ID);
      return ID ? { ...m, ID } : m;
    });
    const posted = new Set(saved.map((m) => m.ID));
    return {
      ...visible,
      Moments: [...saved, ...local.filter((m) => !posted.has(m.ID))],
    };
  }, [confirmed, id, marks, me, preview]);
  const keep = (next: Room) =>
    cache.setQueryData<Room>(["room", next.ID], (held) =>
      acceptRoom(held, next),
    );

  // One at a time, each against the newest version this phone has seen.
  const line = useRef<Promise<unknown>>(Promise.resolve());
  const commands = useRef(0);
  function command(order: Order, tracks: Music[] = []): Promise<Room> {
    const Nonce = Crypto.randomUUID();
    const base = cache.getQueryData<Room>(key);
    const predicting =
      base?.Host === me && commands.current === 0 && order.Command !== "ended";
    if (predicting)
      showPreview(
        previewRoom(
          base,
          order,
          Date.now() + clockOffset(samples.current),
          Nonce,
          tracks,
        ),
      );
    commands.current++;
    count((n) => n + 1);
    const send = async () => {
      const once = () =>
        timed("/commands", "POST", {
          ...order,
          Version: cache.getQueryData<Room>(key)?.Version ?? 0,
          Nonce,
        });
      try {
        return keep(await once())!;
      } catch (e) {
        const status = statusOf(e);
        if (status === 409) {
          const now = keep(await timed(""))!;
          if (!canRetry(order, now, me)) throw e;
          return keep(await once())!;
        }
        // It may have arrived although the reply did not. The same nonce makes
        // asking again safe.
        if (status === undefined) return keep(await once())!;
        throw e;
      }
    };
    const result = line.current.then(send).finally(() => {
      if (predicting) showPreview(undefined);
      commands.current--;
      count((n) => n - 1);
    });
    line.current = result.catch(() => {});
    return result;
  }
  const enter = async () => keep(await timed("/join", "POST"))!;
  const leave = async () => {
    await cache.cancelQueries({ queryKey: key });
    await request("/rooms/" + id + "/leave", "POST");
    cache.removeQueries({ queryKey: key });
    void cache.invalidateQueries({ queryKey: ["rooms"] });
  };
  // One at a time: several at once only get in each other's way at the server.
  const invite = (Peer: string) => {
    const result = line.current.then(async () =>
      keep(await timed("/invite", "POST", { Peer }))!,
    );
    line.current = result.catch(() => {});
    return result;
  };

  // Pins a remark to a second of a song.
  const mark = async (Entry: string, Position: number, Body: string) => {
    const Nonce = Crypto.randomUUID();
    const text = Body.trim().replace(/\s+/g, " ");
    const once = () =>
      timed("/moments", "POST", { Entry, Position, Body, Nonce });
    showMarks((all) => [
      ...all,
      { room: id, ID: Nonce, By: me, Entry, Body: text, At: Position },
    ]);
    const result = line.current
      .then(async () => {
        const before = new Set(
          cache.getQueryData<Room>(key)?.Moments?.map((m) => m.ID),
        );
        const next = await once().catch((e) => {
          if (statusOf(e) !== undefined) throw e;
          return once();
        });
        await cache.cancelQueries({ queryKey: key, exact: true });
        const saved = next.Moments?.find(
          (m) =>
            !before.has(m.ID) &&
            m.By === me &&
            m.Entry === Entry &&
            m.Body === text,
        );
        if (saved) {
          aliases.current.set(saved.ID, Nonce);
          if (aliases.current.size > 200)
            aliases.current.delete(aliases.current.keys().next().value!);
        }
        return keep(next)!;
      })
      .finally(() => {
        showMarks((all) => all.filter((m) => m.ID !== Nonce));
      });
    line.current = result.catch(() => {});
    return result;
  };
  const current = room?.Queue.find((e) => e.ID === room.Current);
  const latest = useRef({ room, current });
  latest.current = { room, current };
  // Where the music should be now. Stable, so the player can call it any time.
  const target = useCallback(() => {
    const { room, current } = latest.current;
    return room
      ? targetPosition(
          room,
          Date.now(),
          clockOffset(samples.current),
          current?.Track.Duration,
        )
      : 0;
  }, []);
  const mine = room?.Members.find((m) => m.Person.ID === me);
  return {
    room,
    current,
    target,
    command,
    enter,
    leave,
    invite,
    mark,
    busy: pending > 0,
    hosting: room?.Host === me,
    joined: !!mine && mine.State !== "invited",
    // Closed, or this member is no longer in it.
    closed: statusOf(query.error) === 404,
    // Playback carries on from the last known state meanwhile.
    offline: !!room && query.isError && statusOf(query.error) !== 404,
    failed: !room && query.isError && statusOf(query.error) !== 404,
    refetch: query.refetch,
  };
}
export type Listening = ReturnType<typeof useListening>;
