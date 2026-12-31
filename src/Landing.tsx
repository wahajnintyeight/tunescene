import { fixedColors } from "./theme";
import React, { useEffect } from "react";
import {
  ActivityIndicator,
  Linking,
  Pressable,
  View,
  useColorScheme,
  useWindowDimensions,
} from "react-native";
import { Text } from "./text";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Ellipse, Path } from "react-native-svg";
import {
  BookOpen,
  Clapperboard,
  Gamepad2,
  Headphones,
  Music2,
  Tv,
  type LucideIcon,
} from "lucide-react-native";
import { configured, deviceQA, googleAvailable, appleAvailable } from "./auth";
import { legal } from "./Settings";
import { Btn, Note, PageView, Row, T, failure, useColors } from "./ui";

// Every movement completes a whole number of turns per loop, so the clock can
// restart without a visible jump.
const LOOP = 48000;
const TURN = Math.PI * 2;
const TILT = 0.42;
type Clock = SharedValue<number>;
type Body = {
  Icon: LucideIcon;
  colors: [string, string];
  phase: number;
  orbit: 1 | -1;
};
// The orbits turn in opposite directions. These phases keep any two interests
// from reaching a crossing point at the same time.
const bodies: Body[] = [
  {
    Icon: Music2,
    colors: [fixedColors.hex8B6BE8, fixedColors.hex5A3CB0],
    phase: 0,
    orbit: 1,
  },
  {
    Icon: Clapperboard,
    colors: [fixedColors.hexE0607A, fixedColors.hexA32B49],
    phase: 1 / 3,
    orbit: 1,
  },
  {
    Icon: BookOpen,
    colors: [fixedColors.hex2FA894, fixedColors.hex0F6B5E],
    phase: 2 / 3,
    orbit: 1,
  },
  {
    Icon: Tv,
    colors: [fixedColors.hex3FB6A2, fixedColors.hex14726A],
    phase: 1 / 12,
    orbit: -1,
  },
  {
    Icon: Headphones,
    colors: [fixedColors.hexA184F2, fixedColors.hex6344A6],
    phase: 5 / 12,
    orbit: -1,
  },
  {
    Icon: Gamepad2,
    colors: [fixedColors.hexE58A5B, fixedColors.hexA94F26],
    phase: 3 / 4,
    orbit: -1,
  },
];

// An interest travelling a tilted ellipse, passing in front of and behind the core.
function Interest({
  body: { Icon, colors, phase, orbit },
  clock,
  intro,
  radius,
}: {
  body: Body;
  clock: Clock;
  intro: Clock;
  radius: number;
}) {
  const style = useAnimatedStyle(() => {
    const angle = TURN * (phase + orbit * 2 * clock.value);
    const reach = radius * (0.4 + 0.6 * intro.value);
    const x = Math.cos(angle) * reach;
    const y = Math.sin(angle) * reach * 0.38;
    const depth = (Math.sin(angle) + 1) / 2;
    const tilt = TILT * orbit;
    return {
      zIndex: depth > 0.5 ? 3 : 1,
      opacity: intro.value * (0.5 + 0.5 * depth),
      transform: [
        { translateX: x * Math.cos(tilt) - y * Math.sin(tilt) },
        { translateY: x * Math.sin(tilt) + y * Math.cos(tilt) },
        { scale: 0.68 + 0.4 * depth },
      ],
    };
  });
  return (
    <Animated.View style={[{ position: "absolute" }, style]}>
      <LinearGradient
        colors={colors}
        style={{
          width: 52,
          height: 52,
          borderRadius: 18,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Icon size={24} color={fixedColors.hexfff} strokeWidth={1.8} />
      </LinearGradient>
    </Animated.View>
  );
}

function Ripple({
  clock,
  offset,
  size,
  color,
}: {
  clock: Clock;
  offset: number;
  size: number;
  color: string;
}) {
  const style = useAnimatedStyle(() => {
    const p = (clock.value * 10 + offset) % 1;
    return { opacity: (1 - p) * 0.45, transform: [{ scale: 1 + p * 1.7 }] };
  });
  return (
    <Animated.View
      style={[
        {
          position: "absolute",
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth: 1.5,
          borderColor: color,
        },
        style,
      ]}
    />
  );
}

function Bar({ clock, index }: { clock: Clock; index: number }) {
  const style = useAnimatedStyle(() => {
    const beat = Math.sin(TURN * (clock.value * (34 + index * 5) + index / 5));
    const sway = Math.sin(TURN * (clock.value * 13 + index / 3));
    return { transform: [{ scaleY: 0.58 + 0.28 * beat + 0.14 * sway }] };
  });
  return (
    <Animated.View
      style={[
        {
          width: 6,
          height: 50,
          borderRadius: 3,
          backgroundColor: fixedColors.hexfff,
        },
        style,
      ]}
    />
  );
}

function Orbits({ clock, intro }: { clock: Clock; intro: Clock }) {
  const c = useColors();
  const { width, height } = useWindowDimensions();
  const size = Math.min(width, 420, height * 0.46);
  const radius = size / 2 - 30;
  const core = size * 0.3;
  const style = useAnimatedStyle(() => ({
    transform: [{ scale: 0.7 + 0.3 * intro.value }],
  }));
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      pointerEvents="none"
      style={{
        height: size * 0.86,
        marginHorizontal: -20,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Svg width={size} height={size} style={{ position: "absolute" }}>
        {[TILT, -TILT].map((tilt) => (
          <Ellipse
            key={tilt}
            cx={size / 2}
            cy={size / 2}
            rx={radius}
            ry={radius * 0.38}
            fill="none"
            stroke={c.line}
            strokeWidth={1.5}
            transform={`rotate(${(tilt * 360) / TURN} ${size / 2} ${size / 2})`}
          />
        ))}
      </Svg>
      {[0, 1 / 3, 2 / 3].map((offset) => (
        <Ripple
          key={offset}
          clock={clock}
          offset={offset}
          size={core}
          color={c.accent}
        />
      ))}
      {bodies.map((body, i) => (
        <Interest
          key={i}
          body={body}
          clock={clock}
          intro={intro}
          radius={radius}
        />
      ))}
      <Animated.View style={[{ zIndex: 2 }, style]}>
        <LinearGradient
          colors={[
            fixedColors.hex7C5AD0,
            fixedColors.hex4B3290,
            fixedColors.hex14726A,
          ]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            width: core,
            height: core,
            borderRadius: core / 2,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: 5,
          }}
        >
          {[0, 1, 2, 3, 4].map((i) => (
            <Bar key={i} clock={clock} index={i} />
          ))}
        </LinearGradient>
      </Animated.View>
    </View>
  );
}

function GoogleMark() {
  return (
    <Svg width={20} height={20} viewBox="0 0 48 48">
      <Path
        fill={fixedColors.hexEA4335}
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <Path
        fill={fixedColors.hex4285F4}
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <Path
        fill={fixedColors.hexFBBC05}
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <Path
        fill={fixedColors.hex34A853}
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </Svg>
  );
}
function AppleMark({ color }: { color: string }) {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24">
      <Path
        fill={color}
        d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701"
      />
    </Svg>
  );
}

function ProviderBtn({
  title,
  mark,
  bg,
  ink,
  line,
  busy,
  disabled,
  on,
}: {
  title: string;
  mark: React.ReactNode;
  bg: string;
  ink: string;
  line: string;
  busy: boolean;
  disabled: boolean;
  on: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ busy, disabled }}
      disabled={disabled}
      onPress={on}
      style={({ pressed }) => ({
        minHeight: 54,
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderRadius: 27,
        borderWidth: 1,
        borderColor: line,
        backgroundColor: bg,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 12,
        opacity: disabled && !busy ? 0.5 : pressed ? 0.8 : 1,
        transform: [{ scale: pressed ? 0.98 : 1 }],
      })}
    >
      {busy ? <ActivityIndicator size="small" color={ink} /> : mark}
      <Text style={{ color: ink, fontSize: 16, fontWeight: "600" }}>
        {title}
      </Text>
    </Pressable>
  );
}

export function Landing({
  name,
  pending,
  retry,
  enter,
}: {
  name?: string;
  pending: string;
  retry: boolean;
  enter: (mode?: string) => void;
}) {
  const light = useColorScheme() === "light";
  const reduce = useReducedMotion();
  const clock = useSharedValue(0),
    intro = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    if (reduce) return;
    intro.value = withTiming(1, {
      duration: 1100,
      easing: Easing.out(Easing.cubic),
    });
    clock.value = withRepeat(
      withTiming(1, { duration: LOOP, easing: Easing.linear }),
      -1,
    );
  }, [reduce]);
  const rise = useAnimatedStyle(() => ({
    opacity: intro.value,
    transform: [{ translateY: (1 - intro.value) * 28 }],
  }));
  return (
    <PageView>
      <T bold>{name}</T>
      <Orbits clock={clock} intro={intro} />
      <Animated.View style={[{ flexGrow: 1, gap: 16 }, rise]}>
        <Note>one song at a time</Note>
        <T size={38}>Find your kind of people.</T>
        <T tone="muted" size={18}>
          Make friends over the songs, films and shows you love.
        </T>
        <View style={{ flexGrow: 1 }} />
        {retry && <Btn on={() => enter()}>Retry session</Btn>}
        {deviceQA ? (
          <>
            <T tone="mint">Device QA · local test accounts</T>
            <Btn primary on={() => enter("qa00")}>
              New member
            </Btn>
            <Row>
              {Array.from({ length: 20 }, (_, i) => {
                const id = "qa" + String(i + 1).padStart(2, "0");
                return (
                  <Btn small key={id} on={() => enter(id)}>
                    {id}
                  </Btn>
                );
              })}
            </Row>
          </>
        ) : (
          <>
            {googleAvailable && (
              <ProviderBtn
                title="Continue with Google"
                mark={<GoogleMark />}
                bg={fixedColors.hexFFFFFF}
                ink={fixedColors.hex1F1F1F}
                line={light ? fixedColors.hex747775 : fixedColors.hexFFFFFF}
                busy={pending === "google"}
                disabled={!!pending}
                on={() => enter("google")}
              />
            )}
            {appleAvailable && (
              <ProviderBtn
                title="Continue with Apple"
                mark={
                  <AppleMark
                    color={
                      light ? fixedColors.hexFFFFFF : fixedColors.hex000000
                    }
                  />
                }
                bg={light ? fixedColors.hex000000 : fixedColors.hexFFFFFF}
                ink={light ? fixedColors.hexFFFFFF : fixedColors.hex000000}
                line={light ? fixedColors.hex000000 : fixedColors.hexFFFFFF}
                busy={pending === "apple"}
                disabled={!!pending}
                on={() => enter("apple")}
              />
            )}
            <Btn
              primary={!googleAvailable && !appleAvailable}
              disabled={!!pending}
              on={() => enter("email")}
            >
              Continue with email
            </Btn>
            {__DEV__ && !configured && (
              <T size={13} tone="muted">
                Development build: add the gateway to .env to sign in.
              </T>
            )}
          </>
        )}
        <Row>
          {legal.map(([title, url]) => (
            <Btn
              small
              key={title}
              on={() => Linking.openURL(url).catch(failure)}
            >
              {title}
            </Btn>
          ))}
        </Row>
      </Animated.View>
    </PageView>
  );
}
