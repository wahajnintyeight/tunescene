import type { Request } from "../auth";
import type { Profile } from "../model";
import type { RoomClock } from "./sync";

export type Credit = { ID: string; Name: string };
export type Music = {
  // A song's ID is its YouTube video ID, or its Audius ID after "audius:".
  ID: string;
  Type: "song" | "album" | "artist";
  Title: string;
  Artists: Credit[] | null;
  Album: Credit | null;
  Artwork: string;
  // Seconds, or 0 when unknown.
  Duration: number;
  Year: string;
  Explicit: boolean;
  Disc: number;
  Number: number;
  Playable: boolean;
  Version: string;
  // Not sent by older gateways. "audius", or empty for YouTube.
  Source?: string;
  // Its page at the source.
  Link?: string;
  // Beats a minute, 0 when unknown.
  BPM?: number;
};
export type Found = { Items: Music[]; More: boolean };
export type Album = {
  ID: string;
  Title: string;
  Artists: Credit[] | null;
  Artwork: string;
  Year: string;
  Tracks: Music[];
};
export type Artist = {
  ID: string;
  Name: string;
  Artwork: string;
  About: string;
  Songs: Music[];
  Albums: Music[];
  Singles: Music[];
  // The catalogue gave only some of the releases.
  Partial: boolean;
};
export type Entry = { ID: string; By: string; Track: Music };
// Something said about one second of a song.
export type Moment = {
  ID: string;
  By: string;
  Entry: string;
  Body: string;
  At: number;
};
export type Room = RoomClock & {
  ID: string;
  Host: string;
  Members: { Person: Profile; State: "invited" | "here" | "away" }[];
  Queue: Entry[];
  Current: string;
  Now: number;
  Moments?: Moment[];
};
export type Order =
  | { Command: "play" | "pause" | "next" | "previous" }
  | { Command: "seek"; Position: number }
  | { Command: "select" | "remove" | "ended"; Entry: string }
  | { Command: "move"; Entry: string; To: number }
  | { Command: "add"; Track: string }
  | { Command: "add"; Album: string };
export const kinds = ["songs", "albums", "artists", "indie"] as const;
export type Kind = (typeof kinds)[number];

export const search = (request: Request, q: string, kind: Kind, limit = 20) =>
  request<Found>(
    `/music/search?q=${encodeURIComponent(q)}&type=${kind}&limit=${limit}`,
  );
export const album = (request: Request, id: string) =>
  request<Album>("/music/albums/" + encodeURIComponent(id));
export const artist = (request: Request, id: string) =>
  request<Artist>("/music/artists/" + encodeURIComponent(id));

export const credits = (m: { Artists: Credit[] | null }) =>
  (m.Artists ?? []).map((a) => a.Name).join(", ");
export function length(seconds: number) {
  const s = Math.max(0, Math.floor(seconds));
  const two = (n: number) => String(n).padStart(2, "0");
  const h = Math.floor(s / 3600);
  return h
    ? `${h}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`
    : `${Math.floor(s / 60)}:${two(s % 60)}`;
}

const audius = /^audius:([A-Za-z0-9]{1,20})$/;
// Songs the app plays itself, without a video.
export const soundOnly = (m: Music) => audius.test(m.ID);
// Straight from Audius, whose licence lets music players stream it.
export function stream(id: string) {
  const [, own] = audius.exec(id) ?? [];
  if (!own) throw Error("Not an Audius ID");
  return `https://api.audius.co/v1/tracks/${own}/stream?app_name=Tunescene`;
}

export const statusOf = (e: unknown) =>
  (e as { status?: number } | null)?.status;
// The shared request wording is about profiles, so rooms use their own.
export function explain(e: unknown) {
  switch (statusOf(e)) {
    case 400:
      return "That can’t be played here. Try a different one.";
    case 403:
      return "Only the host can do that.";
    case 404:
      return "That isn’t available any more.";
    case 409:
      return "The room changed just then. Try again.";
    case 429:
      return "That’s a lot at once. Wait a minute and try again.";
    case 502:
      return "The music catalogue isn’t responding. Try again shortly.";
  }
  return "Check your connection and try again.";
}
