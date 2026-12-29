import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as Crypto from "expo-crypto";
import type { Request } from "../auth";
import { statusOf, type Order, type Room } from "./api";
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
  // On screen it asks every 2 s. Minimised it asks just often enough to count
  // as present, so a host who opens a chat keeps the room.
  shown: boolean,
) {
  const cache = useQueryClient();
  const samples = useRef<ClockSample[]>([]);
  const [front, focus] = useState(AppState.currentState !== "background");
  const [pending, count] = useState(0);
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
        { sent, received: Date.now(), now: room.Now },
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
    queryFn: () => timed(""),
    refetchInterval: (q) =>
      statusOf(q.state.error) === 404 ? false : shown ? 2000 : 8000,
    retry: false,
    staleTime: 0,
  });
  const room = id ? query.data : undefined;
  const keep = (next: Room) =>
    cache.setQueryData<Room>(["room", next.ID], (held) =>
      acceptRoom(held, next),
    );

  // One at a time, each against the newest version this phone has seen.
  const line = useRef<Promise<unknown>>(Promise.resolve());
  function command(order: Order): Promise<Room> {
    count((n) => n + 1);
    const send = async () => {
      const Nonce = Crypto.randomUUID();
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
          // Skipping again could skip a song nobody has heard. The rest still
          // mean the same thing, unless somebody else is host by now.
          if (
            order.Command === "next" ||
            order.Command === "previous" ||
            now.Host !== me
          )
            throw e;
          return keep(await once())!;
        }
        // It may have arrived although the reply did not. The same nonce makes
        // asking again safe.
        if (status === undefined) return keep(await once())!;
        throw e;
      }
    };
    const result = line.current.then(send);
    line.current = result.catch(() => {}).finally(() => count((n) => n - 1));
    return result;
  }
  const enter = async () => keep(await timed("/join", "POST"))!;
  const leave = async () => {
    await cache.cancelQueries({ queryKey: key });
    await request("/rooms/" + id + "/leave", "POST");
    cache.removeQueries({ queryKey: key });
    void cache.invalidateQueries({ queryKey: ["rooms"] });
  };
  const invite = async (Peer: string) =>
    keep(await timed("/invite", "POST", { Peer }))!;

  // Pins a remark to a second of a song.
  const mark = async (Entry: string, Position: number, Body: string) => {
    const Nonce = Crypto.randomUUID();
    const once = () =>
      timed("/moments", "POST", { Entry, Position, Body, Nonce });
    return keep(
      await once().catch((e) => {
        if (statusOf(e) !== undefined) throw e;
        return once();
      }),
    )!;
  };
  // Called while there is sound. In the background timers stop, so this keeps
  // the room informed and brings the next song.
  const asked = useRef(0);
  const beat = useCallback(() => {
    if (AppState.currentState === "active" || Date.now() - asked.current < 5000)
      return;
    asked.current = Date.now();
    void query.refetch();
  }, [query.refetch]);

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
    beat,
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
