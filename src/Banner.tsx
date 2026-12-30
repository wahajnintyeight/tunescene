import React, { useEffect, useRef, useSyncExternalStore } from "react";
import { AccessibilityInfo, Pressable, View } from "react-native";
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  Bell,
  Heart,
  MessageCircle,
  Music2,
  Sparkles,
  ThumbsUp,
  UserPlus,
  Users,
  type LucideIcon,
} from "lucide-react-native";
import { current, dismiss, subscribe, type Notice } from "./notices";
import { settle } from "./motion";
import { T, useColors } from "./ui";

const icons: Record<string, LucideIcon> = {
  request: UserPlus,
  friends: Users,
  message: MessageCircle,
  listen: Music2,
  invite: Music2,
  join: Music2,
  finish: Music2,
  recommend: ThumbsUp,
  react: Heart,
  pick: Sparkles,
};
// Short notices get their usual moment; longer ones earn a little more
// reading time, capped so one never overstays.
const hold = (body?: string) => Math.min(4000 + (body?.length ?? 0) * 20, 7000);
const offscreen = -200;

// Floats whatever notice() is holding over the current screen. Mount once,
// near the root, like Prompts and Rest.
export function Banner() {
  const n = useSyncExternalStore(subscribe, current);
  const inset = useSafeAreaInsets();
  const c = useColors();
  const y = useSharedValue(offscreen);
  const o = useSharedValue(0);
  const shown = useRef<Notice | undefined>(undefined);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const reduced = useRef(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => (reduced.current = v))
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      (v) => (reduced.current = v),
    );
    return () => sub.remove();
  }, []);
  function arm(it: Notice) {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => leave(it), hold(it.body));
  }
  function leave(it: Notice) {
    clearTimeout(timer.current);
    const after = (done?: boolean) => {
      "worklet";
      if (done) runOnJS(dismiss)(it);
    };
    if (reduced.current) o.value = withTiming(0, { duration: 150 }, after);
    else
      y.value = withTiming(
        offscreen,
        { duration: 180, easing: Easing.in(Easing.cubic) },
        after,
      );
  }
  useEffect(() => {
    if (!n) {
      shown.current = undefined;
      return;
    }
    // Already animating in, or showing, this exact notice.
    if (shown.current === n) return;
    shown.current = n;
    if (reduced.current) {
      y.value = 0;
      o.value = withTiming(1, { duration: 150 });
    } else {
      y.value = offscreen;
      o.value = 1;
      y.value = withSpring(0, settle);
    }
    AccessibilityInfo.announceForAccessibility(
      [n.title, n.body].filter(Boolean).join(". "),
    );
    arm(n);
  }, [n]);
  const style = useAnimatedStyle(() => ({
    opacity: o.value,
    transform: [{ translateY: y.value }],
  }));
  // A plain JS-thread function: reading timer.current inside the worklet
  // itself would see a stale snapshot, not the live timeout.
  function pause() {
    clearTimeout(timer.current);
  }
  const pan = usePanGesture({
    onBegin: () => {
      "worklet";
      runOnJS(pause)();
    },
    onUpdate: (e) => {
      "worklet";
      if (e.translationY < 0) y.value = e.translationY;
    },
    onDeactivate: (e) => {
      "worklet";
      if (!n) return;
      if (e.translationY < -40 || e.velocityY < -800) runOnJS(leave)(n);
      else {
        y.value = withSpring(0, settle);
        runOnJS(arm)(n);
      }
    },
  });
  if (!n) return null;
  const Icon = icons[n.kind ?? ""] ?? Bell;
  return (
    <GestureDetector gesture={pan}>
      <Animated.View
        pointerEvents="box-none"
        style={[
          {
            position: "absolute",
            left: 16,
            right: 16,
            top: inset.top + 8,
            zIndex: 50,
          },
          style,
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={[n.title, n.body].filter(Boolean).join(". ")}
          accessibilityHint="Opens it. Swipe up to dismiss."
          onPress={() => {
            n.tap?.();
            leave(n);
          }}
          style={{
            flexDirection: "row",
            gap: 12,
            alignItems: "flex-start",
            backgroundColor: c.panel,
            borderColor: c.line,
            borderWidth: 1,
            borderRadius: 22,
            padding: 14,
          }}
        >
          <View
            style={{
              width: 36,
              height: 36,
              borderRadius: 18,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: c.soft,
            }}
          >
            <Icon size={18} color={c.accent} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <T bold>{n.title}</T>
            {!!n.body && (
              <T tone="muted" size={14}>
                {n.body}
              </T>
            )}
          </View>
        </Pressable>
      </Animated.View>
    </GestureDetector>
  );
}
