export const photoLimit = 6;
export const widgetLimit = 4;
export const widgetKinds = [
  "song",
  "film",
  "show",
  "playlist",
  "quote",
  "prompt",
] as const;
export type Widget = {
  Kind: (typeof widgetKinds)[number];
  Title: string;
  Body: string;
};
export type SpotifyPick = { Name: string; By: string; URL: string };
export type SpotifyTaste = {
  Artists: SpotifyPick[];
  Songs: SpotifyPick[];
  Updated: string;
};
// What the catalogue says about an artist, song or album in Tags. Name is the tag.
export type MusicPick = {
  Kind: string;
  ID: string;
  Name: string;
  By: string;
  Artwork: string;
};
export type Profile = {
  ID: string;
  Name: string;
  Handle: string;
  Bio: string;
  DOB: string;
  Country: string;
  // No longer asked for or shown. Kept so saving does not erase old answers.
  City: string;
  Prompt: string;
  Tags: Record<string, string[]>;
  Visible: boolean;
  Hidden?: string[];
  Shared?: string[] | null;
  Score?: number;
  Relation?: string;
  // Opaque photo IDs. The first is the main photo. Go may send null.
  Photos?: string[] | null;
  // A link to the main photo, only in lists. keepPhotos takes it off.
  Photo?: string;
  Widgets?: Widget[] | null;
  // Set by the gateway only. Saving the profile leaves it unchanged.
  Spotify?: SpotifyTaste | null;
  // Photo backstories keyed by photo ID. Only the photo endpoint changes them.
  Captions?: Record<string, string> | null;
  // Who to see in Discover. Private, and missing until the member saves some.
  // An empty country means everywhere.
  Preferences?: { Country: string };
  Music?: MusicPick[] | null;
};
export type Attachment = {
  ID: string;
  Name: string;
  Type: string;
  Size: number;
};
export function messageText(e: {
  Body: string;
  Deleted?: boolean;
  Attachment?: Attachment;
}) {
  if (e.Deleted) return "Message deleted";
  if (e.Body) return e.Body;
  if (!e.Attachment) return "";
  return e.Attachment.Type.startsWith("image/") ? "Photo" : e.Attachment.Name;
}
export type Quote = {
  Seq: number;
  Sender: string;
  Body: string;
  Deleted?: boolean;
  Attachment?: Attachment;
};
export type Event = {
  Sender: string;
  Peer: string;
  Kind: string;
  Body: string;
  Room: string;
  Seq: number;
  Created: string;
  Nonce?: string;
  ReplyTo?: number;
  Quote?: Quote;
  Reactions?: Record<string, string>;
  Deleted?: boolean;
  Attachment?: Attachment;
};
// The lists that say most about a person, in the order worth showing.
const telling = ["artists", "movies", "shows", "songs", "genres"];
// A few picks to stand for someone's taste, or to search for.
export const favorites = (p: Profile, most: number) =>
  telling
    .map((k) => (p.Tags?.[k] ?? []).slice(0, 3))
    .flat()
    .slice(0, most);
// First lines for a new chat, from what the two share or the other one likes.
export function openers(p: Profile) {
  const shared = p.Shared ?? [];
  return [
    shared[0] && `We both like ${shared[0]}. What got you into it?`,
    shared[1] && `${shared[0]} or ${shared[1]}, if you had to choose?`,
    !shared.length &&
      p.Tags?.artists?.[0] &&
      `Where should I start with ${p.Tags.artists[0]}?`,
    "What have you had on repeat lately?",
  ]
    .filter((x): x is string => !!x)
    .slice(0, 3);
}
// What each kind of session asks both people.
export const questions: Record<string, string> = {
  Music: "Which song would you put on repeat?",
  Movies: "Which movie would you love to see again for the first time?",
  Mixed: "Which song would fit the ending of your favorite movie?",
};
// A row of the inbox, newest first. Last is null until someone writes.
export type Talk = {
  Person: Profile;
  Last: Event | null;
  Unread: number;
  // Has the app open. Older gateways leave it out.
  Online?: boolean;
};
export type Page = { People: Profile[]; Next: string };
export const blank: Profile = {
  ID: "",
  Name: "",
  Handle: "",
  DOB: "",
  Bio: "",
  Country: "",
  City: "",
  Prompt: "",
  Tags: {},
  Visible: true,
};
// Reads the address Spotify returned to. A code only counts when the state is
// the one this device made for this attempt.
export function spotifyReturn(url: string, state: string) {
  const query: Record<string, string> = {};
  for (const [, k, v] of url.split("#")[0].matchAll(/[?&]([^=&]+)=([^&]*)/g))
    query[k] = decodeURIComponent(v);
  if (query.state !== state) return { cancelled: false, code: "" };
  return {
    cancelled: query.error === "access_denied",
    code: query.error ? "" : (query.code ?? ""),
  };
}
export const tags = (s: string) => [
  ...new Set(
    s
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean),
  ),
];
// Adds picks to a list, ignoring ones already there in any case.
export const addTags = (list: string[], more: string[]) =>
  more.reduce(
    (all, x) =>
      all.some((y) => y.toLowerCase() === x.toLowerCase()) ? all : [...all, x],
    list,
  );
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
export const pickFor = (
  picks: MusicPick[] | null | undefined,
  kind: string,
  name: string,
) => picks?.find((m) => m.Kind === kind && same(m.Name, name));
// Adds or replaces what is known about a tag, or forgets it without a pick.
export const setPick = (
  picks: MusicPick[] | null | undefined,
  kind: string,
  name: string,
  pick?: MusicPick,
) => [
  ...(picks ?? []).filter((m) => m.Kind !== kind || !same(m.Name, name)),
  ...(pick ? [pick] : []),
];
// Starts a username from a display name. The number makes a clash less likely.
// Names without enough Latin letters get no suggestion.
export function suggestHandle(
  name: string,
  number = 100 + Math.floor(Math.random() * 900),
) {
  const plain = name
    .normalize("NFKD")
    .replace(/[^a-z0-9]/gi, "")
    .toLowerCase()
    .slice(0, 21);
  return plain.length < 3 ? "" : plain + number;
}
export function adult(date: string, now = new Date()) {
  const d = new Date(date + "T00:00:00Z");
  if (
    isNaN(+d) ||
    d.toISOString().slice(0, 10) !== date ||
    d.getUTCFullYear() < 1900
  )
    return false;
  d.setUTCFullYear(d.getUTCFullYear() + 18);
  return d <= now;
}
export const months = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
// "1997-03-04" as "4 March 1997", so a swapped day and month is easy to spot.
export function spelledDate(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  return `${d} ${months[m - 1]} ${y}`;
}
// What is wrong with each required field, in the order they appear on screen.
export function profileProblems(
  p: Pick<Profile, "Name" | "Handle" | "DOB">,
  now = new Date(),
) {
  const out: Partial<Record<"Name" | "Handle" | "DOB", string>> = {};
  if (!p.Name.trim()) out.Name = "Enter a display name.";
  if (!/^\w{3,24}$/.test(p.Handle))
    out.Handle = "Use 3–24 letters, numbers or underscores.";
  if (!adult(p.DOB, now)) {
    const born = new Date(p.DOB + "T00:00:00Z");
    const real = !isNaN(+born) && born.toISOString().slice(0, 10) === p.DOB;
    out.DOB =
      real && born.getUTCFullYear() >= 1900
        ? "You must be 18 or older."
        : "Choose your birth date.";
  }
  return out;
}
export function roomState(events: Event[], room: string) {
  const list = events.filter((e) => e.Room === room);
  return {
    joined: list.some((e) => e.Kind === "join"),
    finished: list.some((e) => e.Kind === "finish"),
    collection: list
      .filter((e) => (e.Kind === "recommend" || e.Kind === "pick") && e.Body)
      .map((e) => e.Body),
  };
}
const dayStart = (d: Date) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
const daysAgo = (d: Date, now: Date) =>
  Math.round((dayStart(now) - dayStart(d)) / 86400000);
export const sameDay = (a: string, b: string) =>
  dayStart(new Date(a)) === dayStart(new Date(b));
export const clock = (date: string) =>
  new Date(date).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
// "Today", "Yesterday", "Monday" within a week, then "4 March 2026".
export function dayName(date: string, now = new Date()) {
  const d = new Date(date),
    ago = daysAgo(d, now);
  if (ago <= 0) return "Today";
  if (ago === 1) return "Yesterday";
  if (ago < 7) return d.toLocaleDateString([], { weekday: "long" });
  return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
}
// The gateway limits a message by its size in UTF-8, not its length.
export const messageLimit = 2000;
export function byteSize(s: string) {
  let n = 0;
  for (const x of s) {
    const code = x.codePointAt(0)!;
    n += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
  }
  return n;
}
export const captionLimit = 240;
export const pickLimit = 100;
// Blind swap: the gateway hides a friend's pick until you have made your own,
// so seeing theirs means both are in.
export function swapState(events: Event[], room: string, me: string) {
  const picks = events.filter((e) => e.Room === room && e.Kind === "pick");
  const mine = picks.find((e) => e.Sender === me);
  const theirs = picks.find((e) => e.Sender !== me);
  return { mine, theirs, revealed: !!mine && !!theirs };
}
export function shift<T>(list: T[], from: number, to: number) {
  if (from < 0 || from >= list.length || to < 0 || to >= list.length)
    return list;
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}
// The gateway rejects widgets with neither a title nor a body.
export const cleanWidgets = (list?: Widget[] | null) =>
  (list ?? [])
    .map((w) => ({ ...w, Title: w.Title.trim(), Body: w.Body.trim() }))
    .filter((w) => w.Title || w.Body)
    .slice(0, widgetLimit);
// People already on screen keep their places when a list reloads in another
// order. Anyone no longer in it is dropped.
export function steady<P extends { ID: string }>(shown: string[], people: P[]) {
  const kept = shown.flatMap((id) => people.find((p) => p.ID === id) ?? []);
  return [...kept, ...people.filter((p) => !shown.includes(p.ID))];
}
// Next is when the earliest used undo comes back.
export type Undos = { Left: number; Next?: string };
// Missing while unknown. The server has the last word.
export const undosLeft = (undos?: Undos, now = Date.now()) =>
  undos && !undos.Left && undos.Next && Date.parse(undos.Next) <= now
    ? 1
    : undos?.Left;
export function untilNext(next: string, now = Date.now()) {
  const minutes = Math.max(1, Math.ceil((Date.parse(next) - now) / 60000));
  if (minutes < 60) return minutes === 1 ? "a minute" : `${minutes} minutes`;
  const hours = Math.ceil(minutes / 60);
  return hours === 1 ? "about an hour" : `about ${hours} hours`;
}
