import React, { useEffect } from "react";
import {
  Pressable,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  FadeInRight,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";

// Shared timing, so everything moves alike. Reanimated drops these movements
// by itself when the device asks for reduced motion.
export const ease = Easing.out(Easing.cubic);
export const settle = { damping: 20, stiffness: 220, mass: 0.8 };
export const arrive = {
  // A screen opened from another one.
  push: FadeInRight.duration(180).easing(ease),
  // A tab, or the first screen.
  fade: FadeIn.duration(160).easing(ease),
  // A card or message landing in place.
  rise: FadeInDown.duration(260).easing(ease),
};
const Touch = Animated.createAnimatedComponent(Pressable);
// Sinks slightly under the finger and springs back.
export function Press({
  style,
  dim = 1,
  onPressIn,
  onPressOut,
  ...props
}: Omit<PressableProps, "style"> & {
  style?: StyleProp<ViewStyle>;
  // Resting opacity, for controls that are off.
  dim?: number;
}) {
  const down = useSharedValue(0);
  const moved = useAnimatedStyle(() => ({
    opacity: dim * (1 - down.value * 0.15),
    transform: [{ scale: 1 - down.value * 0.03 }],
  }));
  return (
    <Touch
      {...props}
      onPressIn={(e) => {
        down.value = withTiming(1, { duration: 90 });
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        down.value = withSpring(0, settle);
        onPressOut?.(e);
      }}
      style={[style, moved]}
    />
  );
}
// Follows a number smoothly, starting at its first value.
export function useGlide(to: number) {
  const at = useSharedValue(to);
  useEffect(() => {
    at.value = withSpring(to, settle);
  }, [to]);
  return at;
}
