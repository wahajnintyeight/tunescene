import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  View,
  useWindowDimensions,
} from "react-native";
import { useQueries, useQuery } from "@tanstack/react-query";
import { Check, X } from "lucide-react-native";
import { countryNamed } from "./countries";
import { useRequest } from "./images";
import { Art } from "./listening/Browse";
import {
  artist,
  chart,
  credits,
  explain,
  search,
  type Artist,
  type Found,
  type Kind,
  type Music,
} from "./listening/api";
import { pickFor, type MusicPick } from "./model";
import { Press } from "./motion";
import { musicMarket, tagName } from "./music";
import { rest } from "./Rest";
import { Text } from "./text";
import { Btn, Field, Row, Segment, T, useColors } from "./ui";

const tabs = ["artists", "songs", "albums"] as const;
const one = { artists: "artist", songs: "song", albums: "album" } as const;
// The gateway takes this many of each.
const most = 60;
const across = 3;
// The catalogue sends 20 at a time, and the service asks for one extra. More
// than 19 would take a second trip and twice as long.
const shown = 18;
const gap = 12;
const settled = { staleTime: 600000, retry: false } as const;
const nameOf = (m: Music) => tagName({ name: m.Title });
const byOf = (m: Music) => (m.Type === "artist" ? "" : credits(m));
const plain = (s: string) => s.trim().toLowerCase();

// Keeps the first of each name, because a name is what a member picks.
const distinct = (items: Music[]) => {
  const seen = new Set<string>();
  return items.filter((m) => {
    const key = plain(nameOf(m)) + "|" + plain(byOf(m));
    return !!plain(nameOf(m)) && !seen.has(key) && seen.add(key);
  });
};
// One from each list in turn, so no artist fills the page.
const mixed = (lists: Music[][]) =>
  Array.from({ length: Math.max(0, ...lists.map((l) => l.length)) }, (_, i) =>
    lists.flatMap((l) => l[i] ?? []),
  ).flat();

// Puts a row of similar artists under the row of each one just picked. Whole
// rows, so nothing above or beside the finger moves.
export function grow(
  start: Music[],
  picked: Music[],
  similar: (id: string) => Music[] | undefined,
) {
  let list = start;
  for (const m of picked) {
    let at = list.findIndex((x) => x.ID === m.ID);
    const fresh = distinct([...list, ...(similar(m.ID) ?? [])]).slice(
      distinct(list).length,
    );
    if (at < 0) {
      // Found by searching.
      list = [m, ...fresh.slice(0, across - 1), ...list];
      continue;
    }
    at = (Math.floor(at / across) + 1) * across;
    list = [...list.slice(0, at), ...fresh.slice(0, across), ...list.slice(at)];
  }
  return list;
}

function Tile({
  item,
  size,
  chosen,
  full,
  on,
}: {
  item: Music;
  size: number;
  chosen: boolean;
  full: boolean;
  on: () => void;
}) {
  const c = useColors();
  const round = item.Type === "artist";
  const by = byOf(item);
  const off = full && !chosen;
  return (
    <Press
      accessibilityRole="button"
      accessibilityLabel={[nameOf(item), by].filter(Boolean).join(", ")}
      accessibilityState={{ selected: chosen, disabled: off }}
      disabled={off}
      dim={off ? 0.45 : 1}
      onPress={on}
      style={{ width: size, gap: 6, alignItems: round ? "center" : undefined }}
    >
      <View>
        <Art uri={item.Artwork} size={size} round={round} />
        {chosen && (
          <View
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              width: size,
              height: size,
              borderRadius: round ? size / 2 : 10,
              borderWidth: 3,
              borderColor: c.accent,
            }}
          />
        )}
        {chosen && (
          <View
            style={{
              position: "absolute",
              right: 4,
              bottom: 4,
              width: 26,
              height: 26,
              borderRadius: 13,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: c.accent,
            }}
          >
            <Check size={16} color={c.on} />
          </View>
        )}
      </View>
      <View style={{ alignSelf: "stretch" }}>
        <Text
          numberOfLines={1}
          style={{
            fontSize: 14,
            fontWeight: "600",
            color: c.ink,
            textAlign: round ? "center" : "left",
          }}
        >
          {item.Title}
        </Text>
        {!!by && (
          <Text numberOfLines={1} style={{ fontSize: 12, color: c.muted }}>
            {by}
          </Text>
        )}
      </View>
    </Press>
  );
}

// Mount the first rows immediately, then spread the remaining image and text
// work across frames instead of blocking the first visible results.
function Grid({
  items,
  size,
  chosen,
  full,
  toggle,
}: {
  items: Music[];
  size: number;
  chosen: (item: Music) => boolean;
  full: (item: Music) => boolean;
  toggle: (item: Music) => void;
}) {
  const signature = JSON.stringify(items.map((item) => item.ID));
  const [progress, setProgress] = useState({ signature, count: 6 });
  const count = progress.signature === signature ? progress.count : 6;
  useEffect(() => {
    if (count >= items.length) return;
    const frame = requestAnimationFrame(() =>
      setProgress({ signature, count: Math.min(count + 6, items.length) }),
    );
    return () => cancelAnimationFrame(frame);
  }, [signature, count, items.length]);
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap, rowGap: 16 }}>
      {items.slice(0, count).map((m) => (
        <Tile
          key={m.ID}
          item={m}
          size={size}
          chosen={chosen(m)}
          full={full(m)}
          on={() => toggle(m)}
        />
      ))}
    </View>
  );
}

// What is picked so far. It keeps its height when empty, so the first pick does
// not push the covers away.
function Shelf({
  kind,
  names,
  picks,
  remove,
}: {
  kind: Kind;
  names: string[];
  picks?: MusicPick[] | null;
  remove: (name: string) => void;
}) {
  const c = useColors();
  const view = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const before = useRef(names.length);
  return (
    <ScrollView
      ref={view}
      horizontal
      style={{ flexGrow: 0, height: 80 }}
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ gap, flexGrow: 1, paddingTop: 2 }}
      // Shows the newest pick.
      onContentSizeChange={() => {
        if (names.length > before.current) view.current?.scrollToEnd();
        before.current = names.length;
      }}
    >
      {!names.length && (
        <View style={{ flex: 1, justifyContent: "center" }}>
          <T tone="muted">Tap what you love.</T>
        </View>
      )}
      {names.map((name) => (
        <Press
          key={name}
          accessibilityRole="button"
          accessibilityLabel={"Remove " + name}
          onPress={() => remove(name)}
          style={{ width: 60, gap: 4, alignItems: "center" }}
        >
          <View>
            <Art
              uri={pickFor(picks, kind, name)?.Artwork ?? ""}
              size={56}
              round={kind === "artists"}
            />
            <View
              style={{
                position: "absolute",
                top: -1,
                right: -3,
                width: 20,
                height: 20,
                borderRadius: 10,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: c.panel,
              }}
            >
              <X size={12} color={c.ink} />
            </View>
          </View>
          <Text numberOfLines={1} style={{ fontSize: 11, color: c.muted }}>
            {name}
          </Text>
        </Press>
      ))}
    </ScrollView>
  );
}

// Picks artists, songs and albums by their covers, from the same catalogue as
// listening rooms. Picked artists lead to similar ones, and to their songs.
export function MusicTaste({
  tags,
  picks,
  country,
  set,
  children,
}: {
  tags: Record<string, string[]>;
  picks?: MusicPick[] | null;
  country: string;
  // Adds a pick, or takes the name off without one.
  set: (kind: Kind, name: string, pick?: MusicPick) => void;
  // The genres, on a tab of their own.
  children?: React.ReactNode;
}) {
  const c = useColors();
  const request = useRequest();
  const { width } = useWindowDimensions();
  const size = Math.floor((width - 40 - gap * (across - 1)) / across);
  const [tab, show] = useState(0),
    [text, type] = useState(""),
    [term, ask] = useState("");
  const edit = useRef({ before: "", at: 0 });
  const kind: Kind = tabs[tab] ?? "artists";
  useEffect(() => {
    const later = setTimeout(() => ask(text.trim()), text.trim() ? 300 : 0);
    return () => clearTimeout(later);
  }, [text]);
  const typed = text.trim();

  const artistOptions = (id: string) => ({
    ...settled,
    queryKey: ["music", "artist", id],
    queryFn: ({ signal }: { signal: AbortSignal }) =>
      artist(request, id, signal),
  });
  const code = countryNamed(country)?.ID ?? musicMarket();
  const popular = useQuery({
    ...settled,
    queryKey: ["music", "chart", code],
    queryFn: ({ signal }) => chart(request, code, signal),
  });
  const known = (picks ?? []).filter(
    (m) =>
      m.Kind === "artists" &&
      m.ID &&
      tags.artists?.some((name) => plain(name) === plain(m.Name)),
  );
  // Where the page started. Later picks add to it and never reorder it.
  const [roots] = useState(() => known.slice(-2).map((m) => m.ID));
  const [taken, take] = useState<Music[]>([]);
  const first = useQueries({ queries: roots.map(artistOptions) });
  const next = useQueries({ queries: taken.map((m) => artistOptions(m.ID)) });
  const latest = known.slice(-3).reverse();
  const from = useQueries({
    queries: latest.map((m) => ({
      ...artistOptions(m.ID),
      enabled: kind !== "artists",
    })),
  });
  const found = useQuery({
    ...settled,
    queryKey: ["music", kind, term, shown],
    enabled: !!term,
    queryFn: ({ signal }) => search(request, term, kind, shown, signal),
    // Leaves the last results up while the next ones load.
    placeholderData: (old: Found | undefined, before) =>
      before?.queryKey[1] === kind ? old : undefined,
  });

  const data = (q: { data?: Artist }) => q.data;
  let items: Music[] = [],
    busy = false;
  if (typed) {
    items = term ? distinct(found.data?.Items ?? []) : [];
    busy = term !== typed || found.isFetching;
  } else if (kind === "artists") {
    busy = popular.isLoading || first.some((q) => q.isLoading);
    if (!busy) {
      const similar = mixed(first.map((q) => data(q)?.Related ?? []));
      items = grow(
        distinct([...similar, ...(popular.data?.Items ?? [])]).slice(0, 30),
        taken,
        (id) => data(next[taken.findIndex((m) => m.ID === id)])?.Related,
      );
    }
  } else {
    busy = from.some((q) => q.isLoading);
    items = distinct(
      mixed(
        from.map(
          (q) => (kind === "songs" ? q.data?.Songs : q.data?.Albums) ?? [],
        ),
      ),
    ).slice(0, 30);
  }

  const names = tags[kind] ?? [];
  const full = names.length >= most;
  const chosen = (m: Music) => {
    const name = names.find((x) => plain(x) === plain(nameOf(m)));
    if (!name) return false;
    // Two songs can share a title. Only the one picked is marked.
    const pick = pickFor(picks, kind, name);
    return !pick?.By || pick.ID === m.ID || plain(pick.By) === plain(byOf(m));
  };
  function toggle(m: Music) {
    const name = nameOf(m);
    if (chosen(m)) return set(kind, name);
    set(kind, name, {
      Kind: kind,
      ID: m.ID,
      Name: name,
      By: byOf(m),
      Artwork: m.Artwork,
    });
    if (m.Type === "artist" && !taken.some((x) => x.ID === m.ID))
      take([...taken, m]);
  }
  const own = tagName({ name: typed });
  const failed = !!typed && term === typed && found.isError;
  const segment = (
    <Segment
      options={[...tabs, "genres"].map((k) => {
        const title = k[0].toUpperCase() + k.slice(1);
        const n = tags[k]?.length;
        return { text: n ? `${title} ${n}` : title, label: title };
      })}
      at={tab}
      on={(i) => {
        // The search field is not on the genres tab, so its keyboard goes too.
        if (i === tabs.length) rest();
        show(i);
      }}
    />
  );
  if (tab === tabs.length)
    return (
      <View style={{ gap: 16 }}>
        {segment}
        {children}
      </View>
    );
  return (
    <View style={{ gap: 14 }}>
      {segment}
      <Field
        bare
        label="Search music"
        placeholder={"Search " + kind}
        value={text}
        onChangeText={(s) => {
          edit.current = { before: text, at: Date.now() };
          type(s);
        }}
        // Android keyboards can still autocorrect a title as Enter is pressed,
        // so "overagain" becomes "over again". Put back what was typed.
        onSubmitEditing={() => {
          const { before, at } = edit.current;
          if (before && Date.now() - at < 150) type(before);
        }}
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={100}
        returnKeyType="search"
        clear={() => type("")}
      />
      <Shelf
        key={kind}
        kind={kind}
        names={names}
        picks={picks}
        remove={(name) => set(kind, name)}
      />
      {full && <T tone="muted">{`${most} is the most you can pick.`}</T>}
      {failed && <T tone="muted">{explain(found.error)}</T>}
      {busy && !items.length && (
        <ActivityIndicator
          accessibilityLabel="Loading music"
          color={c.accent}
        />
      )}
      {!busy && !items.length && !failed && (
        <T tone="muted">
          {typed
            ? "No matches."
            : kind === "artists"
              ? "Search for artists you love."
              : `Pick an artist to see their ${kind}, or search.`}
        </T>
      )}
      {!busy && !items.length && !!own && !full && (
        <Row>
          <Btn
            small
            label={`Add ${one[kind]} ${own}`}
            on={() => {
              set(kind, own, {
                Kind: kind,
                ID: "",
                Name: own,
                By: "",
                Artwork: "",
              });
              type("");
            }}
          >
            {`Add “${own}”`}
          </Btn>
        </Row>
      )}
      <Grid
        items={items}
        size={size}
        chosen={chosen}
        full={(m) => full && !names.some((x) => plain(x) === plain(nameOf(m)))}
        toggle={toggle}
      />
    </View>
  );
}
