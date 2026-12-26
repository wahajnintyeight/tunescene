// Public iTunes catalog search. It needs no account or key, but Apple allows
// only about 20 calls a minute, so one song search supplies all three types.
export type MusicItem = {
  id: string;
  type: "artist" | "track" | "album";
  name: string;
  subtitle: string;
  url: string;
};
type Song = {
  artistId?: number;
  artistName?: string;
  artistViewUrl?: string;
  collectionId?: number;
  collectionName?: string;
  collectionViewUrl?: string;
  trackId?: number;
  trackName?: string;
  trackViewUrl?: string;
};
export class MusicBusy extends Error {}

const bytes = (s: string) =>
  encodeURIComponent(s).replace(/%[0-9A-F]{2}/g, "x").length;

// Commas separate picks in the profile fields, and the gateway rejects the
// whole profile if a tag is over 120 bytes.
export function tagName(item: Pick<MusicItem, "name">) {
  const chars = [...item.name.replace(/\s*,\s*/g, " ").trim()];
  while (bytes(chars.join("")) > 120) chars.pop();
  return chars.join("").trim();
}

export function musicMarket(
  locale = Intl.DateTimeFormat().resolvedOptions().locale,
) {
  const region = locale
    .replaceAll("_", "-")
    .split("-")
    .slice(1)
    .find((part) => /^[A-Za-z]{2}$/.test(part));
  return region?.toUpperCase() ?? "US";
}

const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

export function musicResults(songs: Song[], query: string): MusicItem[] {
  const wanted = plain(query);
  const related = (name: string) =>
    plain(name).includes(wanted) || ` ${wanted} `.includes(` ${plain(name)} `);
  const artists = new Map<number, MusicItem>();
  const albums = new Map<string, MusicItem & { artist: number }>();
  const tracks = new Map<string, MusicItem>();
  for (const s of songs) {
    if (!s.artistId || !s.artistName) continue;
    // Collaborations share the lead artist's ID, so keep the shortest name.
    const known = artists.get(s.artistId);
    if (!known || s.artistName.length < known.name.length)
      artists.set(s.artistId, {
        id: String(s.artistId),
        type: "artist",
        name: s.artistName,
        subtitle: "",
        url: s.artistViewUrl ?? "",
      });
    if (s.trackId && s.trackName) {
      const key = plain(s.trackName + "|" + s.artistName);
      if (!tracks.has(key))
        tracks.set(key, {
          id: String(s.trackId),
          type: "track",
          name: s.trackName,
          subtitle: s.artistName,
          url: s.trackViewUrl ?? "",
        });
    }
    if (
      s.collectionId &&
      s.collectionName &&
      !/ - Single$/.test(s.collectionName)
    ) {
      const name = s.collectionName.replace(/ - EP$/, "");
      const key = plain(name) + "|" + s.artistId;
      if (!albums.has(key))
        albums.set(key, {
          id: String(s.collectionId),
          type: "album",
          name,
          subtitle: s.artistName,
          url: s.collectionViewUrl ?? "",
          artist: s.artistId,
        });
    }
  }
  const everyone = [...artists.values()];
  const same = everyone.filter((a) => plain(a.name) === wanted);
  const matched = same.length ? same : everyone.filter((a) => related(a.name));
  // A song or album title may match no artist. Offer the top song's artist.
  const people = (matched.length ? matched : everyone).slice(
    0,
    matched.length ? 2 : 1,
  );
  const ids = new Set(people.map((a) => a.id));
  const records = [...albums.values()];
  const titled = records.filter((a) => related(a.name));
  const shelf = [
    ...titled,
    ...records.filter((a) => !titled.includes(a) && ids.has(String(a.artist))),
  ]
    .slice(0, 4)
    .map(({ artist, ...item }) => ({
      ...item,
      subtitle: artists.get(artist)?.name ?? item.subtitle,
    }));
  const items = [...people, ...[...tracks.values()].slice(0, 6), ...shelf];
  const exact = (i: MusicItem) => plain(i.name) === wanted;
  return [...items.filter(exact), ...items.filter((i) => !exact(i))];
}

const recent = new Map<string, MusicItem[]>();
export async function searchMusic(
  query: string,
  market: string,
): Promise<MusicItem[]> {
  const key = market + "|" + plain(query);
  const saved = recent.get(key);
  if (saved) return saved;
  const response = await fetch(
    "https://itunes.apple.com/search?media=music&entity=song&limit=50" +
      `&term=${encodeURIComponent(query)}&country=${encodeURIComponent(market)}`,
    { method: "GET" },
  );
  if (response.status === 403 || response.status === 429) throw new MusicBusy();
  // Apple answers 400 for countries that have no store.
  if (response.status === 400 && market !== "US")
    return searchMusic(query, "US");
  if (!response.ok) throw Error("Music search failed");
  const items = musicResults((await response.json()).results ?? [], query);
  recent.set(key, items);
  if (recent.size > 50) recent.delete(recent.keys().next().value!);
  return items;
}
