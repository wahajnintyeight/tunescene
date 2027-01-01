import React, { useEffect, useRef, useSyncExternalStore } from "react";
import { AccessibilityInfo, Pressable, View } from "react-native";
import Animated, {
  FadeIn,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import * as Haptics from "expo-haptics";
import { Handshake, MessageCircle } from "lucide-react-native";
import { celebrated, current, subscribe } from "./matches";
import { ease } from "./motion";
import { Avatar } from "./People";
import type { Profile } from "./model";
import { Btn, T, useBack, useColors } from "./ui";

const size = 132;
// Taps meant for the next card must not close it unseen.
const guard = 500;

function Moment({
  p,
  me,
  talk,
}: {
  p: Profile;
  me: Profile;
  talk: (p: Profile) => void;
}) {
  const c = useColors(),
    reduce = useReducedMotion();
  const since = useRef(Date.now());
  // The two come together, the handshake lands, and a ring spreads from it.
  const meet = useSharedValue(reduce ? 1 : 0),
    badge = useSharedValue(reduce ? 1 : 0),
    ring = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    void Haptics.notificationAsync(
      Haptics.NotificationFeedbackType.Success,
    ).catch(() => {});
    AccessibilityInfo.announceForAccessibility(
      `It’s a match. You and ${p.Name} can chat now.`,
    );
    if (reduce) return;
    meet.value = withSpring(1, { damping: 15, stiffness: 150, mass: 0.8 });
    badge.value = withDelay(240, withSpring(1, { damping: 9, stiffness: 220 }));
    ring.value = withDelay(280, withTiming(1, { duration: 700, easing: ease }));
  }, []);
  const left = useAnimatedStyle(() => ({
    transform: [
      { translateX: (1 - meet.value) * -260 },
      { rotate: (1 - meet.value) * -24 + "deg" },
    ],
  }));
  const right = useAnimatedStyle(() => ({
    transform: [
      { translateX: (1 - meet.value) * 260 },
      { rotate: (1 - meet.value) * 24 + "deg" },
    ],
  }));
  const beat = useAnimatedStyle(() => ({
    transform: [{ scale: badge.value }],
  }));
  const spread = useAnimatedStyle(() => ({
    opacity: interpolate(ring.value, [0, 1], [0.5, 0]),
    transform: [{ scale: interpolate(ring.value, [0, 1], [0.6, 5]) }],
  }));
  function close() {
    if (Date.now() - since.current < guard) return false;
    celebrated(p);
    return true;
  }
  useBack(() => {
    close();
    return true;
  });
  const face = { borderRadius: size, borderWidth: 4, borderColor: c.bg };
  return (
    <Animated.View
      entering={FadeIn.duration(120)}
      accessibilityViewIsModal
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 40,
        backgroundColor: c.bg,
      }}
    >
      <Pressable
        accessible={false}
        onPress={close}
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          padding: 24,
          gap: 32,
        }}
      >
        <View style={{ alignItems: "center", justifyContent: "center" }}>
          <Animated.View
            style={[
              {
                position: "absolute",
                width: 72,
                height: 72,
                borderRadius: 36,
                borderWidth: 2,
                borderColor: c.accent,
              },
              spread,
            ]}
          />
          <View style={{ flexDirection: "row" }}>
            <Animated.View style={[face, { marginRight: -16 }, left]}>
              <Avatar p={me} size={size} />
            </Animated.View>
            <Animated.View style={[face, { marginLeft: -16 }, right]}>
              <Avatar p={p} size={size} />
            </Animated.View>
          </View>
          <Animated.View
            style={[
              {
                position: "absolute",
                width: 56,
                height: 56,
                borderRadius: 28,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: c.accent,
                borderWidth: 4,
                borderColor: c.bg,
              },
              beat,
            ]}
          >
            <Handshake size={26} color={c.on} />
          </Animated.View>
        </View>
        <View style={{ alignItems: "center", gap: 4 }}>
          <T size={28}>It’s a match</T>
          <T tone="muted">{p.Name}</T>
        </View>
        <View style={{ alignSelf: "stretch", gap: 8 }}>
          <Btn
            primary
            Icon={MessageCircle}
            on={() => {
              if (close()) talk(p);
            }}
          >
            Message
          </Btn>
          <Btn on={close}>Keep swiping</Btn>
        </View>
      </Pressable>
    </Animated.View>
  );
}
// Covers the app for a moment when two people have both said yes.
export function Match({
  me,
  talk,
}: {
  me: Profile;
  talk: (p: Profile) => void;
}) {
  const p = useSyncExternalStore(subscribe, current);
  return p ? <Moment key={p.ID} p={p} me={me} talk={talk} /> : null;
}
