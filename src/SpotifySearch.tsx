import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Linking, Pressable, View } from "react-native";
import { useRequest } from "./images";
import { Btn, Field, Row, T, useColors } from "./ui";

export type SpotifyItem = {
  id: string;
  type: "artist" | "track" | "album";
  name: string;
  subtitle: string;
  spotifyUrl: string;
};

export function spotifyMarket(
  locale = Intl.DateTimeFormat().resolvedOptions().locale,
) {
  const region = locale
    .replaceAll("_", "-")
    .split("-")
    .slice(1)
    .find((part) => /^[A-Za-z]{2}$/.test(part));
  return region?.toUpperCase() ?? "US";
}

export function SpotifySearch({
  onChoose,
}: {
  onChoose: (item: SpotifyItem) => void;
}) {
  const c = useColors();
  const request = useRequest();
  const [query, setQuery] = useState(""),
    [items, found] = useState<SpotifyItem[]>([]),
    [busy, wait] = useState(false),
    [failed, fail] = useState(false);
  const generation = useRef(0);
  const market = spotifyMarket();
  useEffect(() => {
    const term = query.trim();
    const id = ++generation.current;
    if (term.length < 2) {
      found([]);
      wait(false);
      fail(false);
      return;
    }
    wait(true);
    fail(false);
    const timer = setTimeout(() => {
      const params = `q=${encodeURIComponent(term)}&market=${encodeURIComponent(market)}`;
      void request<SpotifyItem[]>("/catalog/music/search?" + params)
        .then((result) => {
          if (generation.current === id) found(result);
        })
        .catch(() => {
          if (generation.current === id) {
            found([]);
            fail(true);
          }
        })
        .finally(() => {
          if (generation.current === id) wait(false);
        });
    }, 350);
    return () => clearTimeout(timer);
  }, [market, query, request]);
  return (
    <View style={{ gap: 10 }}>
      <T bold>Search Spotify</T>
      <T size={14} tone="muted">
        Add an artist, song or album to your taste profile.
      </T>
      <Field
        label="Search Spotify"
        placeholder="Try an artist, song or album"
        value={query}
        onChangeText={setQuery}
        autoCapitalize="none"
        returnKeyType="search"
      />
      {busy && (
        <ActivityIndicator
          accessibilityLabel="Searching Spotify"
          color={c.accent}
        />
      )}
      {failed && (
        <T tone="rose">
          Spotify search is unavailable right now. Try again shortly.
        </T>
      )}
      {!busy && !failed && query.trim().length >= 2 && !items.length && (
        <T size={14} tone="muted">
          No Spotify matches. Try another search.
        </T>
      )}
      {items.map((item) => (
        <View
          key={item.type + ":" + item.id}
          style={{
            paddingVertical: 10,
            borderBottomWidth: 1,
            borderColor: c.line,
            gap: 8,
          }}
        >
          <Row>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Add ${item.type} ${item.name}`}
              onPress={() => onChoose(item)}
              style={{
                flex: 1,
                minHeight: 44,
                justifyContent: "center",
                gap: 2,
              }}
            >
              <T bold>{item.name}</T>
              <T size={13} tone="muted">
                {item.type[0].toUpperCase() + item.type.slice(1)}
                {item.subtitle ? " · " + item.subtitle : ""}
              </T>
            </Pressable>
            {item.spotifyUrl && (
              <Btn
                on={() => void Linking.openURL(item.spotifyUrl).catch(() => {})}
              >
                Open in Spotify
              </Btn>
            )}
          </Row>
        </View>
      ))}
      <T size={12} tone="muted">
        Search results from Spotify
      </T>
    </View>
  );
}
