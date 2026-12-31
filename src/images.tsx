import { fixedColors } from "./theme";
import React, { createContext, useContext, useState } from "react";
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from "react-native";
import { X } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "./text";
import { useQuery, type QueryClient } from "@tanstack/react-query";
import type { Request } from "./auth";
import type { Profile } from "./model";

const Access = createContext<Request | null>(null);
export const RequestProvider = Access.Provider;
export function useRequest() {
  const request = useContext(Access);
  if (!request) throw Error("RequestProvider is missing");
  return request;
}

// Photos are immutable, so inline ones never refetch. Links expire after 15
// minutes, so a photo shown again after 10 asks for a new one. Offscreen photos
// are dropped by then too, or sooner once they exceed this many base64 characters.
const fresh = 600_000;
const idleBudget = 12_000_000;
export function trimPhotos(client: QueryClient, budget = idleBudget) {
  const cache = client.getQueryCache();
  let kept = 0;
  cache
    .findAll({ queryKey: ["photo"], type: "inactive" })
    .filter((q) => q.state.data)
    .sort((a, b) => b.state.dataUpdatedAt - a.state.dataUpdatedAt)
    .forEach((q) => {
      kept += (q.state.data as string).length;
      if (kept > budget) cache.remove(q);
    });
}
// Lists come with a link to each main photo. Keeps the ones this device lacks
// and takes them off the people, because a new link is not a change to a person.
export function keepPhotos(client: QueryClient, people: Profile[]) {
  for (const p of people) {
    const link = p.Photo,
      id = p.Photos?.[0];
    delete p.Photo;
    if (!link || !id) continue;
    const now = client.getQueryState<string>(["photo", id]);
    // Another link would download a photo again that is already on screen.
    if (
      now?.fetchStatus === "fetching" ||
      now?.data?.startsWith("data:") ||
      (now?.data && Date.now() - now.dataUpdatedAt < fresh)
    )
      continue;
    client.setQueryData(["photo", id], link);
  }
}
// Up to four downloads at once. Requests scrolled away while queued are skipped.
let running = 0;
const waiting: (() => void)[] = [];
async function queued<R>(signal: AbortSignal, task: () => Promise<R>) {
  if (running < 4) running++;
  else await new Promise<void>((next) => waiting.push(next));
  try {
    if (signal.aborted) throw Error("Cancelled");
    return await task();
  } finally {
    const next = waiting.shift();
    if (next) next();
    else running--;
  }
}
export function usePhoto(id?: string) {
  const request = useContext(Access);
  return useQuery({
    queryKey: ["photo", id],
    enabled: !!id && !!request,
    queryFn: async ({ signal, client }) => {
      const { URL, JPEG } = await queued(signal, () =>
        request!<{ URL?: string; JPEG?: string }>(
          "/photos/" + encodeURIComponent(id!) + "?link=1",
        ),
      );
      trimPhotos(client);
      return URL ?? "data:image/jpeg;base64," + JPEG;
    },
    // "static" also ignores the refresh that every live update triggers.
    staleTime: ({ state }) =>
      state.data?.startsWith("data:") ||
      Date.now() - state.dataUpdatedAt < fresh
        ? "static"
        : 0,
    gcTime: fresh,
    structuralSharing: false,
  }).data;
}
export type Picture = { id?: string; uri?: string; caption?: string };
// Fills its parent. Renders nothing until loaded so the parent's fallback shows.
export function Photo({
  id,
  uri,
  label,
  whole,
}: Picture & {
  label?: string;
  // Shows all of it, rather than cropping to fill.
  whole?: boolean;
}) {
  const loaded = usePhoto(uri ? undefined : id);
  const source = uri ?? loaded;
  if (!source) return null;
  return (
    <Image
      source={{ uri: source }}
      resizeMode={whole ? "contain" : "cover"}
      // Decode at display size rather than full size on Android.
      resizeMethod="resize"
      // Android fades every picture in, even one it has already shown.
      fadeDuration={0}
      accessible={!!label}
      accessibilityLabel={label}
      style={StyleSheet.absoluteFill}
    />
  );
}
// Whole photos on black, one swipe apart.
function Viewer({
  items,
  name,
  start,
  close,
}: {
  items: Picture[];
  name: string;
  start: number;
  close: () => void;
}) {
  const { width } = useWindowDimensions(),
    inset = useSafeAreaInsets();
  const [page, turn] = useState(start);
  const caption = items[page]?.caption;
  return (
    <Modal
      visible
      statusBarTranslucent
      navigationBarTranslucent
      animationType="fade"
      onRequestClose={close}
    >
      <View
        accessibilityViewIsModal
        style={{ flex: 1, backgroundColor: fixedColors.hex000000 }}
      >
        <ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          contentOffset={{ x: start * width, y: 0 }}
          scrollEventThrottle={64}
          onScroll={(e) =>
            turn(
              Math.min(
                items.length - 1,
                Math.max(0, Math.round(e.nativeEvent.contentOffset.x / width)),
              ),
            )
          }
        >
          {items.map((item, i) => (
            <View key={item.id ?? item.uri} style={{ width, height: "100%" }}>
              {Math.abs(i - page) < 2 && (
                <Photo
                  {...item}
                  whole
                  label={`Full photo ${i + 1} of ${items.length}, ${name}`}
                />
              )}
            </View>
          ))}
        </ScrollView>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close photo"
          onPress={close}
          style={{
            position: "absolute",
            top: inset.top + 8,
            left: 12,
            width: 48,
            height: 48,
            borderRadius: 24,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: fixedColors.hex0B0D12B3,
          }}
        >
          <X size={22} color={fixedColors.hexFFFFFF} />
        </Pressable>
        {items.length > 1 && (
          <Text
            style={{
              position: "absolute",
              top: inset.top + 22,
              right: 20,
              color: fixedColors.hexFFFFFF,
              fontSize: 15,
              fontWeight: "600",
            }}
          >
            {page + 1} of {items.length}
          </Text>
        )}
        {!!caption && (
          <View
            pointerEvents="none"
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              bottom: 0,
              padding: 20,
              paddingBottom: inset.bottom + 24,
              backgroundColor: fixedColors.hex0B0D12B3,
            }}
          >
            <Text
              style={{
                color: fixedColors.hexFFFFFF,
                fontSize: 16,
                lineHeight: 23,
              }}
            >
              {caption}
            </Text>
          </View>
        )}
      </View>
    </Modal>
  );
}
export function Gallery({ items, name }: { items: Picture[]; name: string }) {
  const window = useWindowDimensions().width;
  const [width, measure] = useState(window - 40),
    [page, turn] = useState(0),
    [full, open] = useState<number>();
  const current = Math.min(page, items.length - 1);
  return (
    <View
      style={StyleSheet.absoluteFill}
      onLayout={(e) => measure(e.nativeEvent.layout.width)}
    >
      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        scrollEnabled={items.length > 1}
        scrollEventThrottle={64}
        onScroll={(e) =>
          turn(
            Math.max(
              0,
              Math.round(e.nativeEvent.contentOffset.x / Math.max(1, width)),
            ),
          )
        }
      >
        {items.map((item, i) => (
          <View key={item.id ?? item.uri} style={{ width, height: "100%" }}>
            {Math.abs(i - current) < 2 && (
              <Pressable
                accessibilityRole="imagebutton"
                accessibilityLabel={`Photo ${i + 1} of ${items.length}, ${name}`}
                accessibilityHint="Opens the whole photo"
                onPress={() => open(i)}
                style={StyleSheet.absoluteFill}
              >
                <Photo {...item} />
              </Pressable>
            )}
          </View>
        ))}
      </ScrollView>
      {!!items[current]?.caption && (
        <View
          pointerEvents="none"
          accessibilityLabel={"Photo story: " + items[current].caption}
          style={{
            position: "absolute",
            top: 14,
            left: 14,
            maxWidth: width - 100,
            borderRadius: 14,
            paddingHorizontal: 12,
            paddingVertical: 8,
            backgroundColor: fixedColors.hex0B0D12B3,
          }}
        >
          <Text
            style={{
              color: fixedColors.hexFFFFFF,
              fontSize: 14,
              lineHeight: 19,
            }}
          >
            {items[current].caption}
          </Text>
        </View>
      )}
      {items.length > 1 && (
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            top: 14,
            right: 14,
            borderRadius: 12,
            paddingHorizontal: 10,
            paddingVertical: 4,
            backgroundColor: fixedColors.hex0B0D12B3,
          }}
        >
          <Text
            style={{
              color: fixedColors.hexFFFFFF,
              fontSize: 13,
              fontWeight: "600",
            }}
          >
            {current + 1} / {items.length}
          </Text>
        </View>
      )}
      {full !== undefined && (
        <Viewer
          items={items}
          name={name}
          start={full}
          close={() => open(undefined)}
        />
      )}
    </View>
  );
}
