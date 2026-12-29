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
  interpolate,
} from "react-native-reanimated";
import { arrive, ease, settle } from "./motion";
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
  // The card behind rises as the front one leaves.
  const behind = useAnimatedStyle(() => {
    const gone = Math.min(1, Math.abs(x.value) / (width * 0.6));
    return {
      transform: [
        { translateY: interpolate(gone, [0, 1], [0, -8]) },
        { scaleX: interpolate(gone, [0, 1], [1, 1.05]) },
      ],
    };
  });
  async function submit(kind: string) {
    try {
      await choose(kind);
    } finally {
      x.value = reduce ? 0 : withSpring(0, settle);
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
      { duration: 280, easing: ease },
      (finished) => {
        if (finished) runOnJS(submit)(kind);
      },
    );
  }
  return (
    <>
      <View style={{ flex: 1, minHeight: 300, marginBottom: 8 }}>
        <Animated.View
          style={[
            {
              position: "absolute",
              left: 14,
              right: 14,
              bottom: -8,
              height: 80,
              borderRadius: 28,
              backgroundColor: c.soft,
            },
            behind,
          ]}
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
              x.value = reduce ? 0 : withSpring(0, settle);
          }}
        >
          <Animated.View entering={arrive.fade} style={[{ flex: 1 }, style]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={[
                "Open profile for " + p.Name,
                place(p),
                p.Shared?.length &&
                  "You both like " + p.Shared.slice(0, 3).join(", "),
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
