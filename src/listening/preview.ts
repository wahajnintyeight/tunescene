import type { Music, Order, Room } from "./api";
import { targetPosition } from "./sync";

export function previewRoom(
  room: Room,
  order: Order,
  now: number,
  nonce: string,
  tracks: Music[],
): Room {
  const i = room.Queue.findIndex((e) => e.ID === room.Current);
  const duration = room.Queue[i]?.Track.Duration;
  const current = targetPosition(room, now, 0, duration);
  const set = (entry: string, Status: Room["Status"], Position: number) => ({
    ...room,
    Current: entry,
    Status,
    Position,
    At: now,
  });
  if (order.Command === "add") {
    const entries = tracks
      .filter((m) => m.Playable && /^[A-Za-z0-9_-]{11}$/.test(m.ID))
      .slice(0, 200 - room.Queue.length)
      .map((Track, j) => ({ ID: nonce + ":" + j, Track, By: room.Host }));
    if (!entries.length) return room;
    return {
      ...(room.Status === "ended" ? set(entries[0].ID, "playing", 0) : room),
      Queue: [...room.Queue, ...entries],
    };
  }
  if (i < 0) return room;
  switch (order.Command) {
    case "play":
      return set(
        room.Current,
        "playing",
        room.Status === "ended" ? 0 : current,
      );
    case "pause":
      return room.Status === "ended"
        ? room
        : set(room.Current, "paused", current);
    case "seek":
      if (!(order.Position >= 0 && order.Position <= 86400)) return room;
      return set(
        room.Current,
        room.Status === "ended" ? "playing" : room.Status,
        duration ? Math.min(order.Position, duration) : order.Position,
      );
    case "next":
      return room.Queue[i + 1]
        ? set(room.Queue[i + 1].ID, "playing", 0)
        : set(room.Current, "ended", duration ?? 0);
    case "previous":
      return set(
        room.Queue[current <= 3 ? Math.max(0, i - 1) : i].ID,
        "playing",
        0,
      );
    case "select":
      return room.Queue.some((e) => e.ID === order.Entry)
        ? set(order.Entry, "playing", 0)
        : room;
    case "move": {
      const moved = room.Queue.find((e) => e.ID === order.Entry);
      if (!moved || !room.Queue[order.To]) return room;
      const Queue = room.Queue.filter((e) => e !== moved);
      Queue.splice(order.To, 0, moved);
      return { ...room, Queue };
    }
    case "remove":
      // What plays after the current song goes is for the server to say.
      return order.Entry === room.Current
        ? room
        : { ...room, Queue: room.Queue.filter((e) => e.ID !== order.Entry) };
    default:
      return room;
  }
}

export function canRetry(order: Order, room: Room, me: string) {
  return (
    room.Host === me && order.Command !== "next" && order.Command !== "previous"
  );
}
