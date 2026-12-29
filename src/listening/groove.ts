import { useEffect } from "react";
import { Platform } from "react-native";
import {
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";

// Nobody tells us a song's tempo, so all get a calm one.
export const bpm = 92;

// How hard the beat hits at this point of the song: 1 on it, fading after.
export function kickAt(seconds: number) {
  "worklet";
  const beat = (Math.max(0, seconds) * bpm) / 60;
  return Math.exp(-4 * (beat - Math.floor(beat)));
}
// The height of one bar, between 0 and 1. It rises with the beat and drifts in
// between. It follows the room's clock, not the sound itself, which the
// player does not let an app listen to.
export function barAt(seconds: number, i: number) {
  "worklet";
  const beat = (Math.max(0, seconds) * bpm) / 60;
  const drift =
    Math.sin(beat * 1.7 + i * 0.9) * 0.5 + Math.sin(beat * 0.6 + i * 2.3) * 0.5;
  // Every bar leans on the beat, some more than others.
  const lean = 0.35 + 0.3 * Math.abs(Math.sin(i * 1.3));
  return Math.min(
    1,
    0.18 + 0.27 * (drift + 1) * 0.8 + lean * kickAt(seconds) * 0.6,
  );
}

export type Groove = {
  // Seconds into the song, on every frame.
  at: SharedValue<number>;
  kick: SharedValue<number>;
  // 0 at rest, 1 while playing.
  live: SharedValue<number>;
};
// Everything on screen moves by this, so two phones in a room move together.
export function useGroove(target: () => number, playing: boolean): Groove {
  const still = useReducedMotion();
  const at = useSharedValue(target()),
    kick = useSharedValue(0),
    live = useSharedValue(0),
    // The moment, by this phone's clock, when the song was at 0.
    start = useSharedValue(Date.now() - target() * 1000),
    last = useSharedValue(0);
  const moving = playing && !still;
  const slow = Platform.OS === "android";
  const frame = useFrameCallback(({ timestamp }) => {
    // Keep the same clock and beat with fewer view updates on Android.
    if (slow && timestamp - last.value < 30) return;
    last.value = timestamp;
    at.value = (Date.now() - start.value) / 1000;
    kick.value = kickAt(at.value) * live.value;
  }, false);
  useEffect(() => {
    live.value = withTiming(moving ? 1 : 0, { duration: 500 });
    const line = () => {
      start.value = Date.now() - target() * 1000;
    };
    line();
    if (!moving) {
      // Long enough to come to rest.
      const rest = setTimeout(() => frame.setActive(false), 550);
      return () => clearTimeout(rest);
    }
    frame.setActive(true);
    const timer = setInterval(line, 1000);
    return () => clearInterval(timer);
  }, [moving, target]);
  return { at, kick, live };
}
