import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Linking, Pressable, View } from "react-native";
import { MusicBusy, musicMarket, searchMusic, type MusicItem } from "./music";
import { Btn, Field, Row, T, useColors } from "./ui";

export function MusicSearch({
  onChoose,
  isAdded = () => false,
}: {
  onChoose: (item: MusicItem) => void;
  isAdded?: (item: MusicItem) => boolean;
}) {
  const c = useColors();
  const [query, setQuery] = useState(""),
    [items, found] = useState<MusicItem[]>([]),
    [busy, wait] = useState(false),
    [failed, fail] = useState("");
  const generation = useRef(0);
  const edit = useRef({ before: "", at: 0 });
  const market = musicMarket();
  useEffect(() => {
    const term = query.trim();
    const id = ++generation.current;
    if (term.length < 2) {
      found([]);
      wait(false);
      fail("");
      return;
    }
    wait(true);
    fail("");
    const timer = setTimeout(() => {
      void searchMusic(term, market)
        .then((result) => {
          if (generation.current === id) found(result);
        })
        .catch((e) => {
          if (generation.current === id) {
            found([]);
            fail(
              e instanceof MusicBusy
                ? "Too many searches right now. Wait a minute and try again."
                : "Music search is unavailable right now. Try again shortly.",
            );
          }
        })
        .finally(() => {
          if (generation.current === id) wait(false);
        });
    }, 600);
    return () => clearTimeout(timer);
  }, [market, query]);
  return (
    <View style={{ gap: 10 }}>
      <T bold>Search music</T>
      <T size={14} tone="muted">
        Add an artist, song or album to your taste profile.
      </T>
      <Field
        label="Search music"
        placeholder="Try an artist, song or album"
        value={query}
        onChangeText={(text) => {
          edit.current = { before: query, at: Date.now() };
          setQuery(text);
        }}
        // Android keyboards can still autocorrect a title as Enter is pressed,
        // so "overagain" becomes "over again". Put back what was typed.
        onSubmitEditing={() => {
          const { before, at } = edit.current;
          if (before && Date.now() - at < 150) setQuery(before);
        }}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
      />
      {busy && (
        <ActivityIndicator
          accessibilityLabel="Searching music"
          color={c.accent}
        />
      )}
      {failed && <T tone="rose">{failed}</T>}
      {!busy && !failed && query.trim().length >= 2 && !items.length && (
        <T size={14} tone="muted">
          No matches. Try another search, or type it in below.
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
              accessibilityLabel={`${isAdded(item) ? "Added" : "Add"} ${item.type} ${item.name}`}
              disabled={isAdded(item)}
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
                {item.type !== "artist" && item.subtitle
                  ? " · " + item.subtitle
                  : ""}
              </T>
              <T size={13} bold tone={isAdded(item) ? "mint" : "accent"}>
                {isAdded(item) ? "✓ Added" : "+ Add"}
              </T>
            </Pressable>
            {!!item.url && (
              <Btn on={() => void Linking.openURL(item.url).catch(() => {})}>
                Apple Music ↗
              </Btn>
            )}
          </Row>
        </View>
      ))}
      <T size={12} tone="muted">
        Results from Apple Music
      </T>
    </View>
  );
}
