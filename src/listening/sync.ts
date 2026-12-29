export type ClockSample = { sent: number; received: number; now: number };
export type RoomClock = {
  Position: number;
  At: number;
  Status: "playing" | "paused" | "ended";
  Version: number;
};

// Prefer the least delayed sample; callers should retain only recent samples.
export function clockOffset(samples: ClockSample[]): number {
  const valid = samples.filter(
    (s) =>
      Number.isFinite(s.sent) &&
      Number.isFinite(s.received) &&
      Number.isFinite(s.now) &&
      s.received >= s.sent,
  );
  if (!valid.length) return 0;
  const best = valid.reduce((a, b) =>
    b.received - b.sent < a.received - a.sent ? b : a,
  );
  return best.now - (best.sent + best.received) / 2;
}

export function targetPosition(
  room: RoomClock,
  clientNow: number,
  offset: number,
  duration = 0,
): number {
  const elapsed =
    room.Status === "playing"
      ? Math.max(0, (clientNow + offset - room.At) / 1000)
      : 0;
  const position = Math.max(0, room.Position + elapsed);
  return duration > 0 ? Math.min(position, duration) : position;
}

export function drift(target: number, actual: number): number {
  return target - actual;
}

export function shouldSeek(
  delta: number,
  now: number,
  lastSeek: number,
  buffering: boolean,
): boolean {
  return !buffering && Math.abs(delta) > 1 && now - lastSeek >= 3000;
}

export function acceptRoom<T extends { Version: number }>(
  held: T | undefined,
  incoming: T,
): T {
  return held && incoming.Version < held.Version ? held : incoming;
}
