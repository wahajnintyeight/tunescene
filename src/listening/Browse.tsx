import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  PixelRatio,
  ScrollView,
  TextInput,
  View,
} from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  ChevronRight,
  Disc3,
  Music2,
  Plus,
  ListPlus,
} from "lucide-react-native";
import type { Request } from "../auth";
import { ClearBtn, clearRoom } from "../ClearBtn";
import { Press } from "../motion";
import { Bar, Btn, Empty, Segment, T, useBack, useColors } from "../ui";
import { Text } from "../text";
import {
  album,
  artist,
  credits,
  explain,
  kinds,
  length,
  search,
  type Found,
  type Kind,
  type Music,
} from "./api";

export type Choice = { Track: string } | { Album: string };
type Place = { at: "album" | "artist"; id: string; title: string };

export function Art({
  uri,
  size,
  round,
}: {
  uri: string;
  size: number;
  round?: boolean;
}) {
  const c = useColors();
  const borderRadius = round ? size / 2 : 10;
  // Google serves any size asked for. The full one is slow in a long list.
  const px = PixelRatio.getPixelSizeForLayoutSize(size);
  const sized = uri.replace(/=w\d+-h\d+/, `=w${px}-h${px}`);
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: c.soft,
      }}
    >
      <Music2 size={size * 0.4} color={c.muted} />
      {uri.startsWith("https://") && (
        <Image
          source={{ uri: sized }}
          fadeDuration={0}
          accessibilityIgnoresInvertColors
          // Rounding the picture itself is smoother than clipping it in a list.
          style={{
            position: "absolute",
            width: size,
            height: size,
            borderRadius,
          }}
        />
      )}
    </View>
  );
}

function Line({
  item,
  note,
  number,
  added,
  busy,
  on,
  warm,
}: {
  item: Music;
  note: string;
  number?: number;
  added?: boolean;
  busy?: boolean;
  on: () => void;
  warm?: () => void;
}) {
  const c = useColors();
  const song = item.Type === "song";
  const off = song && !item.Playable;
  const Icon = added ? Check : song ? Plus : ChevronRight;
  return (
    <Press
      accessibilityRole="button"
      accessibilityLabel={[
        song ? (added ? "Added" : "Add") : "Open",
        item.Title,
        note,
        off ? "unavailable" : "",
      ]
        .filter(Boolean)
        .join(", ")}
      accessibilityState={{ disabled: off || busy }}
      disabled={off || busy}
      dim={off ? 0.45 : 1}
      onPress={on}
      onPressIn={warm}
      style={{
        minHeight: 60,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
      }}
    >
      {number ? (
        <Text style={{ width: 24, color: c.muted, textAlign: "center" }}>
          {number}
        </Text>
      ) : (
        <Art uri={item.Artwork} size={48} round={item.Type === "artist"} />
      )}
      <View style={{ flex: 1, gap: 2 }}>
        <Text
          numberOfLines={1}
          style={{ fontSize: 16, fontWeight: "600", color: c.ink }}
        >
          {item.Title}
        </Text>
        {!!note && (
          <Text numberOfLines={1} style={{ fontSize: 13, color: c.muted }}>
            {off ? "Not available · " + note : note}
          </Text>
        )}
      </View>
      <Icon size={20} color={added ? c.mint : song ? c.accent : c.muted} />
    </Press>
  );
}
const about = (m: Music) =>
  m.Type === "artist"
    ? "Artist"
    : [
        credits(m),
        // Tells a live take or a remix from the original with the same title.
        m.Version && m.Version[0].toUpperCase() + m.Version.slice(1),
        m.Type === "album" ? m.Year : m.Duration ? length(m.Duration) : "",
        m.Explicit && "Explicit",
      ]
        .filter(Boolean)
        .join(" · ");

// Finds songs, albums and artists, and hands back what was chosen.
export function Browse({
  request,
  title,
  choose,
  back,
  previewAdd,
}: {
  request: Request;
  title: string;
  choose: (what: Choice, tracks: Music[]) => Promise<unknown>;
  back: () => void;
  previewAdd?: boolean;
}) {
  const c = useColors();
  const cache = useQueryClient();
  const [stack, show] = useState<Place[]>([]);
  const [text, write] = useState(""),
    [term, look] = useState(""),
    [kind, sort] = useState<Kind>("songs"),
    [limit, widen] = useState(20);
  const [added, mark] = useState<string[]>([]),
    [busy, wait] = useState<string[]>([]),
    [failed, fail] = useState("");
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  // Android shows no keyboard for a field that takes focus as its page opens, so
  // wait until the page has settled.
  const field = useRef<React.ComponentRef<typeof TextInput>>(null);
  useEffect(() => {
    const later = setTimeout(() => field.current?.focus(), 300);
    return () => clearTimeout(later);
  }, []);
  // Searches once typing pauses.
  useEffect(() => {
    const later = setTimeout(() => {
      look(text.trim());
      widen(20);
    }, 180);
    return () => clearTimeout(later);
  }, [text]);
  const top = stack[stack.length - 1];
  const settled = { staleTime: 600000, retry: false } as const;
  const found = useQuery({
    ...settled,
    queryKey: ["music", kind, term, limit],
    enabled: !top && !!term,
    queryFn: ({ signal }) => search(request, term, kind, limit, signal),
    // Leaves the last results up while the next ones load.
    placeholderData: (old: Found | undefined, before) =>
      before?.queryKey[1] === kind ? old : undefined,
  });
  const albumOptions = (id: string) => ({
    ...settled,
    queryKey: ["music", "album", id],
    queryFn: ({ signal }: { signal: AbortSignal }) =>
      album(request, id, signal),
  });
  const artistOptions = (id: string) => ({
    ...settled,
    queryKey: ["music", "artist", id],
    queryFn: ({ signal }: { signal: AbortSignal }) =>
      artist(request, id, signal),
  });
  const record = useQuery({
    ...albumOptions(top?.id ?? ""),
    enabled: top?.at === "album",
  });
  const person = useQuery({
    ...artistOptions(top?.id ?? ""),
    enabled: top?.at === "artist",
  });
  const leave = () => {
    fail("");
    if (stack.length) show((s) => s.slice(0, -1));
    else back();
  };
  useBack(() => {
    leave();
    return true;
  });
  // Songs for a room line up behind each other, so the next can be tapped at
  // once. The first song opens a room, and that happens only once.
  const locked = (id: string) =>
    previewAdd ? busy.includes(id) : !!busy.length;
  async function pick(what: Choice, id: string, tracks: Music[]) {
    if (locked(id)) return;
    wait((all) => [...all, id]);
    fail("");
    try {
      await choose(what, tracks);
      if (alive.current) mark((a) => [...a, id]);
    } catch (e) {
      if (alive.current) fail(explain(e));
    } finally {
      if (alive.current) wait((all) => all.filter((x) => x !== id));
    }
  }
  const line = (m: Music, number?: number) => (
    <Line
      key={m.Type + m.ID}
      item={m}
      note={about(m)}
      number={number}
      busy={locked(m.ID)}
      added={added.includes(m.ID) || (previewAdd && busy.includes(m.ID))}
      warm={() => {
        if (m.Type === "album") void cache.prefetchQuery(albumOptions(m.ID));
        if (m.Type === "artist") void cache.prefetchQuery(artistOptions(m.ID));
      }}
      on={() => {
        if (m.Type === "song") return void pick({ Track: m.ID }, m.ID, [m]);
        const at = m.Type;
        fail("");
        show((s) => [...s, { at, id: m.ID, title: m.Title }]);
      }}
    />
  );
  const active = !top ? found : top.at === "album" ? record : person;
  const heading = (s: string) => (
    <View style={{ marginTop: 10 }}>
      <T size={14} tone="muted" bold>
        {s}
      </T>
    </View>
  );
  const tracks = record.data?.Tracks ?? [];
  const playable = tracks.filter((m) => m.Playable).length;
  const several = new Set(tracks.map((m) => m.Disc || 1)).size > 1;
  const items = found.data?.Items ?? [];
  const sections = person.data
    ? ([
        ["Popular songs", person.data.Songs],
        ["Albums", person.data.Albums],
        ["Singles and EPs", person.data.Singles],
      ] as const)
    : [];
  return (
    <View style={{ flex: 1 }}>
      <Bar title={top?.title ?? title} back={leave} />
      {!top && (
        <View style={{ paddingHorizontal: 20, gap: 10, paddingBottom: 6 }}>
          <View>
            <TextInput
              ref={field}
              accessibilityLabel="Search music"
              placeholder="Songs, albums or artists"
              placeholderTextColor={c.muted}
              value={text}
              onChangeText={write}
              autoCapitalize="none"
              autoCorrect={false}
              maxLength={100}
              returnKeyType="search"
              onSubmitEditing={() => look(text.trim())}
              style={{
                minHeight: 48,
                borderRadius: 24,
                paddingLeft: 18,
                paddingRight: clearRoom,
                fontFamily: "Figtree",
                fontSize: 16,
                color: c.ink,
                backgroundColor: c.panel,
              }}
            />
            {!!text && <ClearBtn color={c.muted} on={() => write("")} />}
          </View>
          <Segment
            options={[
              { text: "Songs" },
              { text: "Albums" },
              { text: "Artists" },
            ]}
            at={kinds.indexOf(kind)}
            on={(i) => {
              sort(kinds[i]);
              widen(20);
            }}
          />
        </View>
      )}
      {!!failed && (
        <View
          accessibilityLiveRegion="polite"
          style={{ paddingHorizontal: 20, paddingVertical: 4 }}
        >
          <T size={14} tone="rose">
            {failed}
          </T>
        </View>
      )}
      <ScrollView
        key={top ? top.at + top.id : "search"}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingBottom: 24,
          gap: 4,
          flexGrow: 1,
        }}
      >
        {active.isError && !active.data ? (
          <Empty
            Icon={Music2}
            title="Couldn’t load that"
            detail={explain(active.error)}
            action={{ text: "Try again", on: () => void active.refetch() }}
          />
        ) : active.isLoading ? (
          <ActivityIndicator
            accessibilityLabel="Loading"
            color={c.accent}
            style={{ marginTop: 24 }}
          />
        ) : !top ? (
          !term ? (
            <Empty
              Icon={Music2}
              title="What shall we play?"
              detail="Search for a song, an album or an artist."
            />
          ) : !items.length ? (
            <Empty
              Icon={Music2}
              title={`Nothing found for “${term}”`}
              detail="Check the spelling, or look in another tab."
            />
          ) : (
            <>
              {items.map((m) => line(m))}
              {found.data?.More && limit < 40 && (
                <Btn disabled={found.isFetching} on={() => widen(40)}>
                  Show more
                </Btn>
              )}
            </>
          )
        ) : top.at === "album" && record.data ? (
          <>
            <View
              style={{ flexDirection: "row", gap: 14, alignItems: "center" }}
            >
              <Art uri={record.data.Artwork} size={84} />
              <View style={{ flex: 1, gap: 6, alignItems: "flex-start" }}>
                <T size={14} tone="muted">
                  {[
                    credits(record.data),
                    record.data.Year,
                    tracks.length + (tracks.length === 1 ? " song" : " songs"),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </T>
                <Btn
                  small
                  primary
                  Icon={
                    added.includes(top.id) ||
                    (previewAdd && busy.includes(top.id))
                      ? Check
                      : ListPlus
                  }
                  disabled={
                    !playable || locked(top.id) || added.includes(top.id)
                  }
                  on={() => void pick({ Album: top.id }, top.id, tracks)}
                >
                  {added.includes(top.id) ||
                  (previewAdd && busy.includes(top.id))
                    ? "Added"
                    : busy.includes(top.id)
                      ? "Adding…"
                      : "Add all"}
                </Btn>
              </View>
            </View>
            {!tracks.length && <T tone="muted">No songs are listed here.</T>}
            {tracks.map((m, i) => (
              <React.Fragment key={i}>
                {several &&
                  (!i || tracks[i - 1].Disc !== m.Disc) &&
                  heading("Disc " + (m.Disc || 1))}
                {line(m, m.Number || i + 1)}
              </React.Fragment>
            ))}
          </>
        ) : top.at === "artist" && person.data ? (
          <>
            {sections.map(
              ([name, list]) =>
                !!list.length && (
                  <View key={name} style={{ gap: 4 }}>
                    {heading(name)}
                    {list.map((m) => line(m))}
                  </View>
                ),
            )}
            {!sections.some(([, list]) => list.length) ? (
              <Empty Icon={Disc3} title="Nothing is listed for this artist" />
            ) : (
              person.data.Partial && (
                <View style={{ marginTop: 10 }}>
                  <T size={13} tone="muted">
                    This isn’t everything. Search by title for the rest.
                  </T>
                </View>
              )
            )}
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}
