import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { FlatList, Modal, Pressable, StyleSheet, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { Plus } from "lucide-react-native";
import { emojis, groups } from "./emoji";
import { arrive, settle } from "./motion";
import { Text } from "./text";
import { useColors } from "./ui";

export type Box = { y: number; height: number; room: number };
const tall = 52,
  // Under the header, which holds the other options.
  ceiling = 62;

// Over the bubble. Under it when there is no space above, and over the message
// itself when it fills the screen.
export function popTop({ y, height, room }: Box) {
  const above = y - tall - 6,
    below = y + height + 6;
  if (above >= ceiling) return Math.min(above, room - tall - 8);
  return below + tall <= room - 8 ? below : ceiling;
}

// Pops out of a held message.
export function ReactionPop({
  bubble,
  mine,
  chosen,
  on,
  more,
  close,
}: {
  // The held one.
  bubble?: React.ComponentRef<typeof View>;
  mine: boolean;
  chosen?: string;
  on: (emoji: string) => void;
  more: () => void;
  close: () => void;
}) {
  const c = useColors();
  const size = useSharedValue(0.5);
  // Measured here, so that finding the place draws nothing but this.
  const root = useRef<React.ComponentRef<typeof View>>(null);
  const [at, place] = useState<Box>();
  const locate = () =>
    root.current?.measureInWindow((_x, top, _w, room) =>
      bubble?.measureInWindow((_bx, y, _bw, height) =>
        place({ y: y - top, height, room }),
      ),
    );
  useLayoutEffect(() => void locate(), [bubble]);
  const ready = !!at;
  useEffect(() => {
    if (ready) size.value = withSpring(1, settle);
  }, [ready]);
  const grow = useAnimatedStyle(() => ({ transform: [{ scale: size.value }] }));
  // A reaction from behind the plus stays in reach, to take it back.
  const row =
    chosen && !emojis.includes(chosen)
      ? [...emojis.slice(0, -1), chosen]
      : emojis;
  const spot = {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
  } as const;
  return (
    <View
      ref={root}
      // The keyboard opening or closing moves the bubble.
      onLayout={locate}
      style={[StyleSheet.absoluteFill, { zIndex: 1 }]}
    >
      <Pressable
        accessibilityLabel="Dismiss reactions"
        onPress={close}
        style={StyleSheet.absoluteFill}
      />
      <Animated.View
        style={[
          {
            position: "absolute",
            top: at ? popTop(at) : 0,
            [mine ? "right" : "left"]: 12,
            opacity: at ? 1 : 0,
            height: tall,
            flexDirection: "row",
            alignItems: "center",
            paddingHorizontal: 6,
            borderRadius: tall / 2,
            borderWidth: 1,
            borderColor: c.line,
            backgroundColor: c.soft,
            boxShadow: "0 6 18 0 rgba(0, 0, 0, 0.35)",
            transformOrigin: mine ? "bottom right" : "bottom left",
          },
          grow,
        ]}
      >
        {row.map((emoji) => (
          <Pressable
            key={emoji}
            accessibilityRole="button"
            accessibilityLabel={"React " + emoji}
            accessibilityState={{ selected: chosen === emoji }}
            onPress={() => on(emoji)}
            style={[
              spot,
              chosen === emoji && { backgroundColor: c.accent + "55" },
            ]}
          >
            <Text
              maxFontSizeMultiplier={1.1}
              style={{ fontSize: 24, color: c.ink }}
            >
              {emoji}
            </Text>
          </Pressable>
        ))}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="More reactions"
          onPress={more}
          style={spot}
        >
          <View
            style={{
              width: 32,
              height: 32,
              borderRadius: 16,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: c.panel,
            }}
          >
            <Plus size={20} color={c.ink} />
          </View>
        </Pressable>
      </Animated.View>
    </View>
  );
}

const across = 7;
// Every emoji on offer, from the bottom of the screen.
export function ReactionSheet({
  chosen,
  on,
  close,
}: {
  chosen?: string;
  on: (emoji: string) => void;
  close: () => void;
}) {
  const c = useColors();
  const [at, go] = useState(0);
  return (
    <Modal
      transparent
      visible
      statusBarTranslucent
      navigationBarTranslucent
      animationType="fade"
      onRequestClose={close}
    >
      <View style={{ flex: 1, justifyContent: "flex-end" }}>
        <Pressable
          accessibilityLabel="Dismiss"
          onPress={close}
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: "rgba(0,0,0,0.55)" },
          ]}
        />
        <Animated.View
          entering={arrive.rise}
          accessibilityViewIsModal
          style={{
            height: "52%",
            paddingTop: 12,
            paddingHorizontal: 12,
            borderTopLeftRadius: 28,
            borderTopRightRadius: 28,
            backgroundColor: c.bg,
          }}
        >
          <View style={{ flexDirection: "row", paddingBottom: 8 }}>
            {groups.map(({ name, icon }, i) => (
              <Pressable
                key={name}
                accessibilityRole="tab"
                accessibilityLabel={name}
                accessibilityState={{ selected: i === at }}
                onPress={() => go(i)}
                style={{
                  flex: 1,
                  height: 46,
                  borderRadius: 23,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: i === at ? c.soft : undefined,
                }}
              >
                <Text style={{ fontSize: 21, color: c.ink }}>{icon}</Text>
              </Pressable>
            ))}
          </View>
          <FlatList
            // A new list for each group, so it starts from the top.
            key={at}
            data={groups[at].all}
            numColumns={across}
            // Counted in rows. As many as fit at first.
            initialNumToRender={8}
            windowSize={5}
            keyExtractor={(emoji) => emoji}
            contentContainerStyle={{ paddingBottom: 48 }}
            renderItem={({ item }) => (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={"React " + item}
                accessibilityState={{ selected: item === chosen }}
                onPress={() => on(item)}
                style={{
                  width: `${100 / across}%`,
                  height: 50,
                  borderRadius: 16,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor:
                    item === chosen ? c.accent + "40" : undefined,
                }}
              >
                <Text
                  maxFontSizeMultiplier={1.1}
                  style={{ fontSize: 28, color: c.ink }}
                >
                  {item}
                </Text>
              </Pressable>
            )}
          />
        </Animated.View>
      </View>
    </Modal>
  );
}
