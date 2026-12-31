import React, { useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { Check, Plus } from "lucide-react-native";
import { musicMarket, tagName } from "./music";
import { Btn, Field, T, useColors } from "./ui";

type Movie = { trackId: number; trackName: string; releaseDate?: string };

export function MovieSearch({
  onChoose,
  isAdded,
}: {
  onChoose: (name: string) => void;
  isAdded: (name: string) => boolean;
}) {
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<Movie[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const c = useColors();
  useEffect(() => {
    const term = query.trim();
    let active = true;
    if (term.length < 2) {
      setItems([]);
      setBusy(false);
      setError(false);
      return;
    }
    setBusy(true);
    setError(false);
    setItems([]);
    const timer = setTimeout(() => {
      const search = async (country: string): Promise<Response> =>
        fetch(
          `https://itunes.apple.com/search?media=movie&entity=movie&limit=20&term=${encodeURIComponent(term)}&country=${country}`,
        );
      void (async () => {
        let response = await search(musicMarket());
        if (response.status === 400) response = await search("US");
        if (!response.ok) throw Error("Search failed");
        const data = await response.json();
        if (active)
          setItems(
            (data.results ?? []).filter((m: Movie) => m.trackId && m.trackName),
          );
      })()
        .catch(() => {
          if (active) setError(true);
        })
        .finally(() => {
          if (active) setBusy(false);
        });
    }, 600);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query]);
  return (
    <View style={{ gap: 10 }}>
      <Field
        label="Search movies"
        placeholder="Try a movie title"
        value={query}
        onChangeText={setQuery}
        autoCorrect={false}
        returnKeyType="search"
      />
      {busy && (
        <ActivityIndicator
          accessibilityLabel="Searching movies"
          color={c.accent}
        />
      )}
      {error && (
        <T tone="rose">Movie search is unavailable. Try again shortly.</T>
      )}
      {!busy && !error && query.trim().length >= 2 && !items.length && (
        <T tone="muted">No matches. Try another search, or type it in below.</T>
      )}
      {items.map((item) => {
        const name = tagName({ name: item.trackName });
        return (
          <View
            key={item.trackId}
            style={{
              borderBottomWidth: 1,
              borderColor: c.line,
              paddingVertical: 8,
              gap: 4,
            }}
          >
            <T bold>
              {item.trackName}
              {item.releaseDate ? ` (${item.releaseDate.slice(0, 4)})` : ""}
            </T>
            <Btn
              Icon={isAdded(name) ? Check : Plus}
              label={(isAdded(name) ? "Added " : "Add movie ") + item.trackName}
              disabled={!name || isAdded(name)}
              on={() => onChoose(name)}
            >
              {isAdded(name) ? "Added" : "Add movie"}
            </Btn>
          </View>
        );
      })}
      <T size={12} tone="muted">
        Results from the Apple movie catalog
      </T>
    </View>
  );
}
