import React, {
  memo,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { Image, Pressable, View, useWindowDimensions } from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import * as Haptics from "expo-haptics";
import { Check, Undo2, UserPlus, X } from "lucide-react-native";
import { ease, settle } from "./motion";
import { Cover, place } from "./People";
import { usePhoto } from "./images";
import { RoundBtn } from "./ui";
import type { Profile } from "./model";

export type Swipe = "connect" | "pass";
// A pass that can be taken back. left is missing until the server has said.
export type Undo = { left?: number; on: () => void };
type Fling = { fling: (kind: Swipe) => void };

// Downloads a photo that is still a few cards away.
function Ready({ id }: { id?: string }) {
  const link = usePhoto(id);
  useEffect(() => {
    if (link?.startsWith("http")) void Image.prefetch(link).catch(() => {});
  }, [link]);
  return null;
}
// One card, from waiting at the back until it has flown off. It keeps its place
// in the tree throughout, so coming to the front draws nothing again. Dragging
// runs on the UI thread and stays smooth while the app is busy.
const SwipeCard = memo(function SwipeCard({
  p,
  at,
  open,
  swiped,
  cleared,
  ref,
}: {
  p: Profile;
  at: "behind" | "front" | "gone";
  open: (p: Profile) => void;
  swiped: (p: Profile, kind: Swipe) => void;
  cleared: (id: string) => void;
  ref?: React.Ref<Fling>;
}) {
  const { width } = useWindowDimensions();
  const reduce = useReducedMotion();
  const front = at === "front";
  const x = useSharedValue(0),
    // 1 while waiting behind, 0 once in front.
    depth = useSharedValue(at === "behind" ? 1 : 0),
    // Decided about, known here before the screen has been drawn again. A quick
    // second swipe must not grab the same card.
    flown = useSharedValue(false);
  const from = useRef<number>(undefined);
  useEffect(() => {
    const to = at === "behind" ? 1 : 0;
    depth.value = reduce ? to : withTiming(to, { duration: 180, easing: ease });
    // An undone pass brings the card back, even halfway out.
    if (at !== "gone") {
      flown.value = false;
      x.value = reduce ? 0 : withSpring(0, settle);
    }
  }, [at]);
  const style = useAnimatedStyle(() => ({
    transform: [
      { translateX: x.value },
      { translateY: depth.value * 10 },
      { rotate: (reduce ? 0 : x.value / 24) + "deg" },
      { scale: 1 - depth.value * 0.06 },
    ],
  }));
  function leave(kind: Swipe) {
    void Haptics.selectionAsync().catch(() => {});
    swiped(p, kind);
    if (reduce) cleared(p.ID);
  }
  useImperativeHandle(ref, () => ({
    fling(kind) {
      flown.value = true;
      if (!reduce)
        x.value = withTiming(
          (kind === "connect" ? 1.5 : -1.5) * width,
          { duration: 260, easing: ease },
          (done) => {
            "worklet";
            if (done) runOnJS(cleared)(p.ID);
          },
        );
      leave(kind);
    },
  }));
  const pan = usePanGesture({
    // Ready before the card is in front, so a fast swipe is never taken for a tap.
    enabled: at !== "gone",
    activeOffsetX: [-14, 14],
    failOffsetY: [-15, 15],
    onUpdate: (e) => {
      "worklet";
      if (!flown.value) x.value = e.translationX;
    },
    onDeactivate: (e) => {
      "worklet";
      if (flown.value) return;
      const flicked =
        Math.abs(e.velocityX) > 700 &&
        Math.abs(e.translationX) > 30 &&
        e.velocityX > 0 === e.translationX > 0;
      if (e.canceled || (Math.abs(e.translationX) < 110 && !flicked)) {
        x.value = reduce ? 0 : withSpring(0, settle);
        return;
      }
      const right = e.translationX > 0;
      flown.value = true;
      if (!reduce)
        x.value = withTiming(
          (right ? 1.5 : -1.5) * width,
          // A quick flick leaves quicker.
          { duration: flicked ? 180 : 240, easing: ease },
          (done) => {
            "worklet";
            if (done) runOnJS(cleared)(p.ID);
          },
        );
      runOnJS(leave)(right ? "connect" : "pass");
    },
  });
  return (
    <GestureDetector gesture={pan}>
      <Animated.View
        pointerEvents={front ? "auto" : "none"}
        accessibilityElementsHidden={!front}
        importantForAccessibility={front ? "auto" : "no-hide-descendants"}
        style={[
          {
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            transformOrigin: "bottom",
          },
          style,
        ]}
      >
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
          onPressIn={(e) => (from.current = e.nativeEvent.pageX)}
          onPress={(e) => {
            const moved = e?.nativeEvent?.pageX - (from.current ?? NaN);
            if (!(Math.abs(moved) > 10)) open(p);
          }}
          style={{ flex: 1 }}
        >
          <Cover p={p} />
        </Pressable>
      </Animated.View>
    </GestureDetector>
  );
});
export const UndoBtn = ({ undo }: { undo?: Undo }) => (
  <RoundBtn
    Icon={Undo2}
    small
    label="Undo pass"
    hint={
      undo?.left === undefined
        ? undefined
        : `${undo.left} left. You get 2 every 24 hours.`
    }
    count={undo?.left}
    // Still answers when none are left, to say when the next one is back.
    dim={undo?.left === 0}
    disabled={!undo}
    on={() => undo?.on()}
  />
);
// Pass and Connect, the same in Discover and on an open profile.
export const Choices = ({
  incoming,
  disabled,
  on,
}: {
  incoming: boolean;
  disabled?: boolean;
  on: (kind: Swipe) => void;
}) => (
  <>
    <RoundBtn Icon={X} label="Pass" disabled={disabled} on={() => on("pass")} />
    <RoundBtn
      Icon={incoming ? Check : UserPlus}
      label={incoming ? "Accept" : "Connect"}
      primary
      disabled={disabled}
      on={() => on("connect")}
    />
  </>
);
export const Buttons = ({ children }: { children: React.ReactNode }) => (
  <View
    style={{
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 24,
    }}
  >
    {children}
  </View>
);
// The first person is in front, the next two are drawn behind them so that fast
// swipes never wait for a card, and the photos of three more are on their way.
export function Deck({
  people,
  open,
  swipe,
  undo,
}: {
  people: Profile[];
  open: (p: Profile) => void;
  swipe: (p: Profile, kind: Swipe) => void;
  // Missing when there is nothing to undo.
  undo?: Undo;
}) {
  const [leaving, leave] = useState<Profile[]>([]);
  const front = useRef<Fling>(null),
    last = useRef(0);
  const [p, next, third] = people;
  const latest = useRef({ open, swipe });
  latest.current = { open, swipe };
  const show = useCallback((who: Profile) => latest.current.open(who), []);
  const swiped = useCallback((who: Profile, kind: Swipe) => {
    leave((all) => [...all.filter((x) => x.ID !== who.ID), who]);
    latest.current.swipe(who, kind);
  }, []);
  const cleared = useCallback(
    (id: string) => leave((all) => all.filter((x) => x.ID !== id)),
    [],
  );
  function press(kind: Swipe) {
    // A double tap must not also decide about the next person.
    if (Date.now() - last.current < 300) return;
    last.current = Date.now();
    front.current?.fling(kind);
  }
  const waiting = [third, next, p].filter((x) => !!x);
  // One brought back mid-flight is no longer leaving.
  useEffect(() => {
    leave((all) =>
      all.some((x) => waiting.includes(x))
        ? all.filter((x) => !waiting.includes(x))
        : all,
    );
  }, [p, next, third]);
  // Drawn back to front, with those flying off on top.
  const cards = [
    ...waiting,
    ...leaving.filter((x) => !waiting.some((w) => w.ID === x.ID)),
  ];
  return (
    <>
      <View style={{ flex: 1, minHeight: 300, marginBottom: 8 }}>
        {cards.map((x) => (
          <SwipeCard
            key={x.ID}
            ref={x === p ? front : undefined}
            p={x}
            at={x === p ? "front" : waiting.includes(x) ? "behind" : "gone"}
            open={show}
            swiped={swiped}
            cleared={cleared}
          />
        ))}
        {people.slice(3, 6).map((x) => (
          <Ready key={x.ID} id={x.Photos?.[0]} />
        ))}
      </View>
      {!!p && (
        <Buttons>
          {/* Always there, so that the others never move mid-swipe. */}
          <UndoBtn undo={undo} />
          <Choices incoming={p.Relation === "incoming"} on={press} />
          {/* As wide as Undo, to keep the pair centered. */}
          <View style={{ width: 48 }} />
        </Buttons>
      )}
    </>
  );
}
