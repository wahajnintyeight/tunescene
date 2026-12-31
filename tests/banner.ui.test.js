// A still stand-in for reanimated, with the pieces Banner.tsx itself needs
// beyond tests/motion.js: an Easing.in, a runOnJS that copies objects, as
// crossing between threads really does,
// and a withTiming whose completion callback fires at once.
const base = require("./motion");
jest.mock("react-native-reanimated", () => ({
  ...require("./motion"),
  Easing: { ...require("./motion").Easing, in: (x) => x },
  runOnJS:
    (fn) =>
    (...a) =>
      fn(...a.map((x) => (x && typeof x === "object" ? { ...x } : x))),
  withTiming: (value, _config, callback) => {
    callback?.(true);
    return value;
  },
}));
// Gesture callbacks are kept so a test can play a swipe, the way
// photos.ui.test.js does for Cropper's pan and pinch.
const mockGestures = {};
jest.mock("react-native-gesture-handler", () => ({
  GestureDetector: ({ children }) => children,
  usePanGesture: (g) => (mockGestures.pan = g),
}));
jest.mock(
  "react-native-safe-area-context",
  () => require("react-native-safe-area-context/jest/mock").default,
);
jest.mock(
  "lucide-react-native",
  () => new Proxy({}, { get: () => () => null }),
);
const React = require("react");
const {
  render,
  fireEvent,
  act,
  cleanup,
} = require("@testing-library/react-native");
const { AccessibilityInfo } = require("react-native");
const { Banner } = require("../src/Banner");
const { current, notice, dismiss } = require("../src/notices");

const h = React.createElement;

beforeEach(() => {
  jest
    .spyOn(AccessibilityInfo, "isReduceMotionEnabled")
    .mockResolvedValue(false);
  jest
    .spyOn(AccessibilityInfo, "addEventListener")
    .mockReturnValue({ remove() {} });
  jest
    .spyOn(AccessibilityInfo, "announceForAccessibility")
    .mockImplementation(() => {});
  jest.useFakeTimers();
});
afterEach(() => {
  cleanup();
  jest.useRealTimers();
  jest.restoreAllMocks();
  // Nothing should carry a notice over between tests.
  let left;
  while ((left = current())) dismiss(left.id);
});
const settle = () => act(() => Promise.resolve());

test("shows a queued notice and dismisses on tap", async () => {
  const tap = jest.fn();
  const screen = render(h(Banner));
  act(() =>
    notice({ title: "Maya", body: "Sent a photo.", kind: "message", tap }),
  );
  await settle();
  expect(screen.getByText("Maya")).toBeTruthy();
  expect(screen.getByText("Sent a photo.")).toBeTruthy();
  fireEvent.press(screen.getByLabelText("Maya. Sent a photo."));
  expect(tap).toHaveBeenCalledTimes(1);
  await settle();
  expect(screen.queryByText("Maya")).toBeNull();
});
test("a second notice waits its turn instead of stacking", async () => {
  const screen = render(h(Banner));
  act(() => {
    notice({ title: "Maya", kind: "message" });
    notice({ title: "Diego", kind: "listen" });
  });
  await settle();
  expect(screen.getByText("Maya")).toBeTruthy();
  expect(screen.queryByText("Diego")).toBeNull();
  act(() => fireEvent.press(screen.getByLabelText("Maya")));
  await settle();
  expect(screen.getByText("Diego")).toBeTruthy();
});
test("auto-dismisses after its hold", async () => {
  const screen = render(h(Banner));
  act(() => notice({ title: "Maya", kind: "message" }));
  await settle();
  expect(screen.getByText("Maya")).toBeTruthy();
  act(() => jest.advanceTimersByTime(4000));
  await settle();
  expect(screen.queryByText("Maya")).toBeNull();
});
test("swiping it up dismisses it before its hold", async () => {
  const screen = render(h(Banner));
  act(() => notice({ title: "Maya", kind: "message" }));
  await settle();
  act(() =>
    mockGestures.pan.onDeactivate({ translationY: -60, velocityY: -50 }),
  );
  await settle();
  expect(screen.queryByText("Maya")).toBeNull();
});
test("a small swipe down snaps back and keeps the hold running", async () => {
  const screen = render(h(Banner));
  act(() => notice({ title: "Maya", kind: "message" }));
  await settle();
  act(() => {
    mockGestures.pan.onBegin({});
    mockGestures.pan.onDeactivate({ translationY: 10, velocityY: 0 });
    mockGestures.pan.onFinalize({});
  });
  await settle();
  expect(screen.getByText("Maya")).toBeTruthy();
  act(() => jest.advanceTimersByTime(4000));
  await settle();
  expect(screen.queryByText("Maya")).toBeNull();
});
test("a touch that never becomes a swipe does not keep it there", async () => {
  const screen = render(h(Banner));
  act(() => notice({ title: "Maya", kind: "message" }));
  await settle();
  act(() => mockGestures.pan.onBegin({}));
  act(() => jest.advanceTimersByTime(9000));
  await settle();
  expect(screen.getByText("Maya")).toBeTruthy();
  act(() => mockGestures.pan.onFinalize({}));
  act(() => jest.advanceTimersByTime(4000));
  await settle();
  expect(screen.queryByText("Maya")).toBeNull();
});
