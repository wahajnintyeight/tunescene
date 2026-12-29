import React from "react";
import { StyleSheet, View, useColorScheme } from "react-native";
import Animated, { useAnimatedStyle } from "react-native-reanimated";
import Svg, { Circle, Defs, RadialGradient, Stop } from "react-native-svg";
import type { Profile } from "../model";
import { Avatar } from "../People";
import { Art } from "./Browse";
import { barAt, type Groove } from "./groove";

// The lamp-lit colours of a room with music on.
export const warm = ["#FFB067", "#FF7A6B", "#E86BA0", "#B46CFF"];

function Light({
  color,
  size,
  style,
  groove,
  i,
}: {
  color: string;
  size: number;
  style: object;
  groove: Groove;
  i: number;
}) {
  const { at, kick, live } = groove;
  const moved = useAnimatedStyle(() => ({
    opacity: 0.55 + 0.25 * live.value + 0.2 * kick.value,
    transform: [
      { translateX: Math.sin(at.value * 0.23 + i * 2.1) * 34 * live.value },
      { translateY: Math.cos(at.value * 0.19 + i * 1.4) * 26 * live.value },
      { scale: 1 + 0.07 * kick.value },
    ],
  }));
  const id = "light" + i;
  return (
    <Animated.View
      style={[
        { position: "absolute", width: size, height: size },
        style,
        moved,
      ]}
    >
      <Svg width={size} height={size}>
        <Defs>
          <RadialGradient id={id} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={color} stopOpacity={0.55} />
            <Stop offset="0.55" stopColor={color} stopOpacity={0.18} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={size / 2} cy={size / 2} r={size / 2} fill={`url(#${id})`} />
      </Svg>
    </Animated.View>
  );
}
// Warm light behind the whole screen, breathing with the song.
export function Glow({ groove }: { groove: Groove }) {
  const light = useColorScheme() === "light";
  return (
    <View
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={[
        StyleSheet.absoluteFill,
        { overflow: "hidden", opacity: light ? 0.55 : 0.75 },
      ]}
    >
      <Light
        i={0}
        color={warm[0]}
        size={420}
        style={{ top: 60, left: -150 }}
        groove={groove}
      />
      <Light
        i={1}
        color={warm[1]}
        size={380}
        style={{ top: 170, right: -160 }}
        groove={groove}
      />
      <Light
        i={2}
        color={warm[3]}
        size={460}
        style={{ bottom: -140, left: -60 }}
        groove={groove}
      />
    </View>
  );
}

function BarLine({
  groove,
  i,
  height,
  width,
  color,
  up,
}: {
  groove: Groove;
  i: number;
  height: number;
  width: number;
  color: string;
  // Grows from the bottom only, not from the middle.
  up?: boolean;
}) {
  const { at, live, bpm } = groove;
  const moved = useAnimatedStyle(() => ({
    transform: [{ scaleY: 0.12 + 0.88 * live.value * barAt(at.value, bpm, i) }],
  }));
  return (
    <Animated.View
      style={[
        {
          width,
          height,
          borderRadius: width / 2,
          backgroundColor: color,
          transformOrigin: up ? "bottom" : "center",
        },
        moved,
      ]}
    />
  );
}
// A row of bars. The small one marks what is playing.
export function Bars({
  groove,
  count,
  height,
  width = 4,
  gap = 4,
  color,
}: {
  groove: Groove;
  count: number;
  height: number;
  width?: number;
  gap?: number;
  color?: string;
}) {
  return (
    <View
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={{
        flexDirection: "row",
        justifyContent: "center",
        alignItems: "center",
        gap,
        height,
      }}
    >
      {Array.from({ length: count }, (_, i) => (
        <BarLine
          key={i}
          i={i}
          groove={groove}
          height={height}
          width={width}
          color={
            color ??
            warm[
              Math.min(warm.length - 1, Math.floor((i / count) * warm.length))
            ]
          }
        />
      ))}
    </View>
  );
}

const spokes = 40;
// A record with the cover in the middle and the beat all round it.
export function Deck({
  uri,
  size,
  groove,
}: {
  uri: string;
  size: number;
  groove: Groove;
}) {
  const { at, kick } = groove;
  const spin = useAnimatedStyle(() => ({
    transform: [{ rotate: `${(at.value * 24) % 360}deg` }],
  }));
  const pulse = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + 0.035 * kick.value }],
  }));
  const disc = size * 0.74;
  const reach = size * 0.11;
  return (
    <View
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={{
        width: size,
        height: size,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {Array.from({ length: spokes }, (_, i) => (
        <View
          key={i}
          style={{
            position: "absolute",
            width: 4,
            height: size,
            transform: [{ rotate: `${(i * 360) / spokes}deg` }],
          }}
        >
          <BarLine
            up
            i={i}
            groove={groove}
            width={4}
            height={reach}
            color={warm[Math.floor((i / spokes) * warm.length)]}
          />
        </View>
      ))}
      <Animated.View style={pulse}>
        <Animated.View
          style={[
            {
              width: disc,
              height: disc,
              borderRadius: disc / 2,
              backgroundColor: "#15110F",
              alignItems: "center",
              justifyContent: "center",
            },
            spin,
          ]}
        >
          {[0.94, 0.84, 0.74].map((r) => (
            <View
              key={r}
              style={{
                position: "absolute",
                width: disc * r,
                height: disc * r,
                borderRadius: disc,
                borderWidth: 1,
                borderColor: "#3A2E28",
              }}
            />
          ))}
          <Art uri={uri} size={disc * 0.62} round />
          <View
            style={{
              position: "absolute",
              width: 12,
              height: 12,
              borderRadius: 6,
              backgroundColor: "#15110F",
              borderWidth: 2,
              borderColor: warm[0],
            }}
          />
        </Animated.View>
      </Animated.View>
    </View>
  );
}

// Someone in the room, nodding along while they are here.
export function Nod({
  p,
  here,
  i,
  groove,
}: {
  p: Profile;
  here: boolean;
  i: number;
  groove: Groove;
}) {
  const { at, live, bpm } = groove;
  const moved = useAnimatedStyle(() => {
    // Half a beat apart, as people are.
    const beat = (at.value * bpm) / 60 + i * 0.5;
    const nod = here ? Math.abs(Math.sin(beat * Math.PI)) * live.value : 0;
    return {
      transform: [
        { translateY: -5 * nod },
        { rotate: `${(i % 2 ? -4 : 4) * nod}deg` },
      ],
    };
  });
  return (
    <Animated.View
      style={[{ marginLeft: i ? -8 : 0, opacity: here ? 1 : 0.4 }, moved]}
    >
      <View
        style={{
          borderRadius: 24,
          borderWidth: 2,
          borderColor: here ? warm[i % warm.length] : "transparent",
        }}
      >
        <Avatar p={p} size={38} />
      </View>
    </Animated.View>
  );
}
