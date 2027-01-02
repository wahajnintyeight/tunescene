// A still stand-in for react-native-reanimated: values jump to where they end.
const { useRef } = require("react");
const { View } = require("react-native");
const entering = { duration: () => entering, easing: () => entering };
module.exports = {
  __esModule: true,
  default: { View, createAnimatedComponent: (component) => component },
  Easing: { linear: 0, cubic: 0, in: (x) => x, out: (x) => x },
  FadeIn: entering,
  FadeInDown: entering,
  FadeInRight: entering,
  interpolate: (value, from, to) => to[value >= from[1] ? 1 : 0],
  useSharedValue: (value) => useRef({ value }).current,
  useAnimatedStyle: (fn) => fn(),
  useFrameCallback: () => ({ setActive() {} }),
  useReducedMotion: () => true,
  withDelay: (_, x) => x,
  withSpring: (x) => x,
  withTiming: (x) => x,
};
