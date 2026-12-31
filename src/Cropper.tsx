import { fixedColors } from "./theme";
import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  View,
  useWindowDimensions,
} from "react-native";
import { Text } from "./text";
import {
  GestureDetector,
  usePanGesture,
  usePinchGesture,
  useSimultaneousGestures,
  useTapGesture,
} from "react-native-gesture-handler";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import {
  FlipHorizontal2,
  RotateCw,
  Undo2,
  ZoomIn,
  ZoomOut,
  type LucideIcon,
} from "lucide-react-native";
import {
  centred,
  coverScale,
  cropRect,
  frameFor,
  maxZoom,
  settle,
  zoomAt,
  type Place,
  type Size,
} from "./crop";
import { encode, upright, type Draft, type Source } from "./media";
import { failure } from "./ui";

export function Tool({
  icon: Icon,
  label,
  on,
  disabled,
}: {
  icon: LucideIcon;
  label: string;
  on: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={on}
      style={({ pressed }) => ({
        width: 52,
        height: 52,
        borderRadius: 26,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: fixedColors.hex262A38,
        opacity: disabled ? 0.4 : pressed ? 0.7 : 1,
      })}
    >
      <Icon size={22} color={fixedColors.hexFFFFFF} />
    </Pressable>
  );
}
export function Action({
  children,
  on,
  quiet,
  disabled,
}: {
  children: string;
  on: () => void;
  quiet?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={on}
      style={({ pressed }) => ({
        minHeight: 52,
        borderRadius: 16,
        paddingHorizontal: 20,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: quiet ? fixedColors.hex262A38 : fixedColors.hexB9A1FF,
        opacity: disabled ? 0.45 : pressed ? 0.75 : 1,
      })}
    >
      <Text
        style={{
          fontSize: 17,
          fontWeight: "700",
          color: quiet ? fixedColors.hexFFFFFF : fixedColors.hex130E22,
        }}
      >
        {children}
      </Text>
    </Pressable>
  );
}
const cover = {
  position: "absolute",
  top: 0,
  bottom: 0,
  left: 0,
  right: 0,
} as const;
type Controls = {
  place: () => Place;
  zoom: (by: number) => void;
  reset: () => void;
};
// The image moves behind a fixed frame. Mounted afresh for every source.
function Stage({
  source,
  frame,
  footer,
}: {
  source: Source;
  frame: Size;
  footer: (controls: Controls) => React.ReactNode;
}) {
  const max = useMemo(() => maxZoom(source, frame), [source, frame]);
  const scale = coverScale(source, frame);
  const still = useReducedMotion();
  const x = useSharedValue(0),
    y = useSharedValue(0),
    zoom = useSharedValue(1),
    held = useSharedValue(false);
  function now(): Place {
    "worklet";
    return { x: x.value, y: y.value, zoom: zoom.value };
  }
  function follow(next: Place) {
    "worklet";
    const to = settle(next, source, frame, max);
    x.value = to.x;
    y.value = to.y;
    zoom.value = to.zoom;
  }
  function glide(next: Place) {
    "worklet";
    if (still) return follow(next);
    const to = settle(next, source, frame, max);
    x.value = withTiming(to.x, { duration: 180 });
    y.value = withTiming(to.y, { duration: 180 });
    zoom.value = withTiming(to.zoom, { duration: 180 });
  }
  const pan = usePanGesture({
    minDistance: 2,
    onActivate: () => {
      "worklet";
      held.value = true;
    },
    onUpdate: (e) => {
      "worklet";
      const at = now();
      follow({ x: at.x + e.changeX, y: at.y + e.changeY, zoom: at.zoom });
    },
    onFinalize: () => {
      "worklet";
      held.value = false;
    },
  });
  const pinch = usePinchGesture({
    onUpdate: (e) => {
      "worklet";
      const at = now();
      follow(
        zoomAt(
          at,
          Math.min(max, Math.max(1, at.zoom * e.scaleChange)),
          e.focalX - frame.width / 2,
          e.focalY - frame.height / 2,
        ),
      );
    },
  });
  const tap = useTapGesture({
    numberOfTaps: 2,
    onActivate: (e) => {
      "worklet";
      const at = now();
      glide(
        zoomAt(
          at,
          at.zoom > 1.1 ? 1 : 2,
          e.x - frame.width / 2,
          e.y - frame.height / 2,
        ),
      );
    },
  });
  const gesture = useSimultaneousGestures(pan, pinch, tap);
  const moved = useAnimatedStyle(() => ({
    transform: [
      { translateX: x.value },
      { translateY: y.value },
      { scale: zoom.value },
    ],
  }));
  const guides = useAnimatedStyle(() => ({ opacity: held.value ? 0.7 : 0.3 }));
  const width = source.width * scale,
    height = source.height * scale;
  function step(action: string) {
    const at = now();
    const dx = frame.width / 8,
      dy = frame.height / 8;
    if (action === "increment") glide(zoomAt(at, zoomBy(1.25), 0, 0));
    if (action === "decrement") glide(zoomAt(at, zoomBy(1 / 1.25), 0, 0));
    if (action === "left") glide({ ...at, x: at.x - dx });
    if (action === "right") glide({ ...at, x: at.x + dx });
    if (action === "up") glide({ ...at, y: at.y - dy });
    if (action === "down") glide({ ...at, y: at.y + dy });
  }
  const zoomBy = (by: number) => Math.min(max, Math.max(1, zoom.value * by));
  return (
    <>
      <GestureDetector gesture={gesture}>
        <View
          collapsable={false}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel="Photo crop area"
          accessibilityHint="Drag to move and pinch to zoom, or use the actions menu."
          accessibilityActions={[
            { name: "increment", label: "Zoom in" },
            { name: "decrement", label: "Zoom out" },
            { name: "left", label: "Move photo left" },
            { name: "right", label: "Move photo right" },
            { name: "up", label: "Move photo up" },
            { name: "down", label: "Move photo down" },
          ]}
          onAccessibilityAction={(e) => step(e.nativeEvent.actionName)}
          style={{
            ...frame,
            overflow: "hidden",
            borderRadius: 20,
            backgroundColor: fixedColors.hex191C27,
          }}
        >
          <Animated.View
            style={[
              {
                position: "absolute",
                width,
                height,
                left: (frame.width - width) / 2,
                top: (frame.height - height) / 2,
              },
              moved,
            ]}
          >
            <Image
              source={{ uri: source.uri }}
              accessible={false}
              resizeMode="stretch"
              style={{ width, height }}
            />
          </Animated.View>
          <Animated.View pointerEvents="none" style={[cover, guides]}>
            {[1, 2].map((n) => (
              <React.Fragment key={n}>
                <View
                  style={{
                    position: "absolute",
                    left: (frame.width * n) / 3,
                    top: 0,
                    bottom: 0,
                    width: 1,
                    backgroundColor: fixedColors.hexFFFFFF,
                  }}
                />
                <View
                  style={{
                    position: "absolute",
                    top: (frame.height * n) / 3,
                    left: 0,
                    right: 0,
                    height: 1,
                    backgroundColor: fixedColors.hexFFFFFF,
                  }}
                />
              </React.Fragment>
            ))}
          </Animated.View>
        </View>
      </GestureDetector>
      {footer({
        place: () => settle(now(), source, frame, max),
        zoom: (by) => glide(zoomAt(now(), zoomBy(by), 0, 0)),
        reset: () => glide(centred),
      })}
    </>
  );
}
export function Cropper({
  uri,
  action,
  done,
  skip,
}: {
  uri: string;
  action: string;
  done: (photo: Draft) => void;
  skip?: () => void;
}) {
  const window = useWindowDimensions();
  const frame = useMemo(() => frameFor(window), [window.width, window.height]);
  const [turns, turn] = useState(0),
    [flipped, flip] = useState(false),
    [source, load] = useState<Source>(),
    [broken, fail] = useState(false),
    [busy, wait] = useState(false);
  // Always start from the original, so repeated turns lose no quality.
  useEffect(() => {
    let stale = false;
    load(undefined);
    fail(false);
    upright(uri, turns, flipped)
      .then((next) => {
        if (!stale) load(next);
      })
      .catch(() => {
        if (!stale) fail(true);
      });
    return () => {
      stale = true;
    };
  }, [uri, turns, flipped]);
  async function finish(from: Source, place: Place) {
    if (busy) return;
    wait(true);
    try {
      done(await encode(from.uri, cropRect(place, from, frame)));
    } catch (e) {
      failure(e);
      wait(false);
    }
  }
  const skipButton = skip && (
    <Action quiet disabled={busy} on={skip}>
      Skip this photo
    </Action>
  );
  if (!source)
    return (
      <View style={{ alignItems: "center", gap: 18 }}>
        <View
          style={{
            ...frame,
            alignItems: "center",
            justifyContent: "center",
            borderRadius: 20,
            padding: 24,
            backgroundColor: fixedColors.hex191C27,
          }}
        >
          {broken ? (
            <Text
              style={{
                color: fixedColors.hexFFFFFF,
                fontSize: 17,
                textAlign: "center",
              }}
            >
              This photo couldn’t be opened. Try a different one.
            </Text>
          ) : (
            <ActivityIndicator
              accessibilityLabel="Preparing photo"
              color={fixedColors.hexB9A1FF}
            />
          )}
        </View>
        {broken && skipButton}
      </View>
    );
  return (
    <View style={{ alignItems: "center", gap: 18 }}>
      <Stage
        // A new frame size (rotation, split screen) starts centred again.
        key={source.uri + frame.width}
        source={source}
        frame={frame}
        footer={({ place, zoom, reset }) => (
          <>
            <View style={{ flexDirection: "row", gap: 10 }}>
              <Tool
                icon={RotateCw}
                label="Rotate photo"
                disabled={busy}
                on={() => turn((turns + 1) % 4)}
              />
              <Tool
                icon={FlipHorizontal2}
                label="Flip photo"
                disabled={busy}
                on={() => flip(!flipped)}
              />
              <Tool
                icon={ZoomOut}
                label="Zoom out"
                disabled={busy}
                on={() => zoom(1 / 1.25)}
              />
              <Tool
                icon={ZoomIn}
                label="Zoom in"
                disabled={busy}
                on={() => zoom(1.25)}
              />
              <Tool
                icon={Undo2}
                label="Reset crop"
                disabled={busy}
                on={() => {
                  reset();
                  turn(0);
                  flip(false);
                }}
              />
            </View>
            <View style={{ alignSelf: "stretch", gap: 10 }}>
              <Action disabled={busy} on={() => finish(source, place())}>
                {busy ? "Saving…" : action}
              </Action>
              {skipButton}
            </View>
          </>
        )}
      />
    </View>
  );
}
