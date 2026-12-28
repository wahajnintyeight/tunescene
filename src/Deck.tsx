import React, { useRef } from "react";
import { Pressable, View, useWindowDimensions } from "react-native";
import { PanGestureHandler, State } from "react-native-gesture-handler";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  useReducedMotion,
  withTiming,
  runOnJS,
} from "react-native-reanimated";
import * as Haptics from "expo-haptics";
import { Cover, place } from "./People";
import { usePhoto } from "./images";
import { Row, Btn, useColors } from "./ui";
import type { Profile } from "./model";
export function Deck({
  p,
  open,
  choose,
  busy,
  next,
}: {
  p: Profile;
  open: () => void;
  choose: (kind: string) => Promise<void>;
  busy: boolean;
  next?: Profile;
}) {
  // Have the following card's photo ready before this one is dismissed.
  usePhoto(next?.Photos?.[0]);
  const x = useSharedValue(0),
    reduce = useReducedMotion(),
    c = useColors();
  const { width } = useWindowDimensions();
  const moving = useRef(false);
  const style = useAnimatedStyle(() => ({
    transform: [
      { translateX: x.value },
      { rotate: (reduce ? 0 : x.value / 24) + "deg" },
    ],
  }));
  async function submit(kind: string) {
    try {
      await choose(kind);
    } finally {
      x.value = reduce ? 0 : withSpring(0);
      moving.current = false;
    }
  }
  function act(kind: string) {
    if (busy || moving.current) return;
    moving.current = true;
    void Haptics.selectionAsync().catch(() => {});
    if (reduce) {
      void submit(kind);
      return;
    }
    x.value = withTiming(
      kind === "connect" ? width * 1.5 : -width * 1.5,
      { duration: 240 },
      (finished) => {
        if (finished) runOnJS(submit)(kind);
      },
    );
  }
  return (
    <>
      <View style={{ flex: 1, minHeight: 300, marginBottom: 8 }}>
        <View
          style={{
            position: "absolute",
            left: 12,
            right: 12,
            bottom: -8,
            height: 80,
            borderRadius: 24,
            backgroundColor: c.line,
          }}
        />
        <PanGestureHandler
          enabled={!busy}
          activeOffsetX={[-18, 18]}
          failOffsetY={[-15, 15]}
          onGestureEvent={(e) => {
            x.value = e.nativeEvent.translationX * 0.8;
          }}
          onHandlerStateChange={({ nativeEvent: e }) => {
            if (e.state === State.END && Math.abs(e.translationX) > 100) {
              act(e.translationX > 0 ? "connect" : "pass");
            } else if (e.state !== State.ACTIVE && !moving.current)
              x.value = reduce ? 0 : withSpring(0);
          }}
        >
          <Animated.View style={[{ flex: 1 }, style]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={[
                "Open profile for " + p.Name,
                place(p),
                p.Score && p.Score + "% taste overlap",
              ]
                .filter(Boolean)
                .join(", ")}
              onPress={open}
              style={{ flex: 1 }}
            >
              <Cover p={p} />
            </Pressable>
          </Animated.View>
        </PanGestureHandler>
      </View>
      <Row>
        <Btn grow disabled={busy} on={() => act("pass")}>
          ← Pass
        </Btn>
        <Btn grow primary disabled={busy} on={() => act("connect")}>
          {p.Relation === "incoming" ? "Accept" : "Connect"} →
        </Btn>
      </Row>
    </>
  );
}
