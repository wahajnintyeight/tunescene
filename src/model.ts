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
export type Profile = {
  ID: string;
  Name: string;
  Handle: string;
  Bio: string;
  DOB: string;
  Country: string;
  City: string;
  Prompt: string;
  Tags: Record<string, string[]>;
  Visible: boolean;
  Hidden?: string[];
  Shared?: string[];
  Score?: number;
  Relation?: string;
  // Opaque photo IDs. The first is the main photo. Go may send null.
  Photos?: string[] | null;
  Widgets?: Widget[] | null;
};
export type Event = {
  Sender: string;
  Peer: string;
  Kind: string;
  Body: string;
  Room: string;
  Seq: number;
  Created: string;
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
export const tags = (s: string) => [
  ...new Set(
    s
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean),
  ),
];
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
export function roomState(events: Event[], room: string) {
  const list = events.filter((e) => e.Room === room);
  return {
    joined: list.some((e) => e.Kind === "join"),
    finished: list.some((e) => e.Kind === "finish"),
    collection: list.filter((e) => e.Kind === "recommend").map((e) => e.Body),
  };
}
export function filterPeople(people: Profile[], query: string) {
  return people.filter((p) =>
    [p.Name, p.Handle, ...Object.values(p.Tags ?? {}).flat()]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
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
