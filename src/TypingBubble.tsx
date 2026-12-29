import React, { useEffect } from "react";
import { View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { useColors } from "./ui";

function Dot({ delay, color }: { delay: number; color: string }) {
  const reduced = useReducedMotion();
  const value = useSharedValue(0);
  useEffect(() => {
    if (!reduced)
      value.value = withDelay(
        delay,
        withRepeat(
          withSequence(
            withTiming(1, { duration: 350 }),
            withTiming(0, { duration: 350 }),
          ),
          -1,
        ),
      );
  }, [reduced, delay]);
  const style = useAnimatedStyle(() => ({
    opacity: 0.4 + value.value * 0.6,
    transform: [{ translateY: -3 * value.value }],
  }));
  return (
    <Animated.View
      style={[
        { width: 6, height: 6, borderRadius: 3, backgroundColor: color },
        style,
      ]}
    />
  );
}
export function TypingBubble({ name }: { name: string }) {
  const c = useColors();
  return (
    <View
      accessible
      accessibilityLabel={name + " is typing"}
      accessibilityLiveRegion="polite"
      style={{
        alignSelf: "flex-start",
        backgroundColor: c.panel,
        padding: 16,
        borderRadius: 22,
        flexDirection: "row",
        gap: 5,
      }}
    >
      {[0, 150, 300].map((delay) => (
        <Dot key={delay} delay={delay} color={c.muted} />
      ))}
    </View>
  );
}
