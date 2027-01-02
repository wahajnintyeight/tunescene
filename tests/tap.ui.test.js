// A tapped notification, through the whole app, with no gateway.
const React = require("react");
const {
  render,
  fireEvent,
  act,
  cleanup,
} = require("@testing-library/react-native");
process.env.EXPO_PUBLIC_PUSH = "true";
process.env.EXPO_PUBLIC_GATEWAY = "http://127.0.0.1:1";
jest.mock(
  "react-native-safe-area-context",
  () => require("react-native-safe-area-context/jest/mock").default,
);
jest.mock("react-native-gesture-handler", () => ({
  GestureHandlerRootView: require("react-native").View,
  GestureDetector: ({ children }) => children,
  usePanGesture: () => ({}),
}));
jest.mock("react-native-reanimated", () => ({
  ...require("./motion"),
  Easing: { ...require("./motion").Easing, in: (x) => x },
  runOnJS:
    (fn) =>
    (...a) =>
      fn(...a),
  withTiming: (value, _config, callback) => {
    callback?.(true);
    return value;
  },
}));
jest.mock("expo-font", () => ({ useFonts: () => [true, null] }));
jest.mock(
  "lucide-react-native",
  () => new Proxy({}, { get: () => () => null }),
);
jest.mock("expo-constants", () => ({
  expoConfig: { name: "Tunescene", extra: { eas: { projectId: "project" } } },
}));
jest.mock("expo-updates", () => ({
  useUpdates: () => ({ isUpdatePending: false }),
  isEnabled: false,
}));
jest.mock("expo-crypto", () => ({ randomUUID: () => "nonce" }));
jest.mock("expo-haptics", () => ({ selectionAsync: async () => {} }));
jest.mock("expo-apple-authentication", () => ({}));
jest.mock("@react-native-google-signin/google-signin", () => ({
  GoogleSignin: { configure() {}, async signOut() {} },
}));
jest.mock("expo-web-browser", () => ({}));
jest.mock("expo-secure-store", () => ({
  getItemAsync: async () => null,
  setItemAsync: async () => {},
  deleteItemAsync: async () => {},
}));
let mockTap;
jest.mock("expo-notifications", () => ({
  AndroidImportance: { DEFAULT: 3 },
  setNotificationHandler: () => {},
  setNotificationChannelAsync: async () => {},
  addNotificationResponseReceivedListener: (fn) => {
    mockTap = fn;
    return { remove() {} };
  },
  addNotificationReceivedListener: () => ({ remove() {} }),
  addPushTokenListener: () => ({ remove() {} }),
  getLastNotificationResponse: () => null,
  clearLastNotificationResponse: () => {},
}));
const mockSend = jest.fn();
const mockChats = jest.fn(() => true);
jest.mock("../src/auth", () => {
  const auth = jest.requireActual("../src/auth");
  const me = { ID: "me", Name: "Ari", Handle: "ari", Tags: {}, Visible: true };
  return {
    ...auth,
    configured: true,
    restore: async () =>
      new auth.Session({ localId: "uid1", idToken: "token" }),
    client: () => async (path, method, body) =>
      path === "/me"
        ? me
        : path === "/action"
          ? mockSend(body)
          : path === "/chats" && mockChats()
            ? [
                {
                  Person: {
                    ID: "tala",
                    Name: "Tala",
                    Handle: "tala",
                    Tags: {},
                    Relation: "friends",
                  },
                  Last: null,
                  Unread: 0,
                },
              ]
            : path.startsWith("/events") || path === "/requests"
              ? []
              : { People: [], Next: "" },
  };
});
global.WebSocket = class {
  close() {}
};
const App = require("../src/App").default;
// Banner.tsx asks these on mount, regardless of whether a notice is showing.
const { AccessibilityInfo } = require("react-native");
jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(false);
jest
  .spyOn(AccessibilityInfo, "addEventListener")
  .mockReturnValue({ remove() {} });
jest
  .spyOn(AccessibilityInfo, "announceForAccessibility")
  .mockImplementation(() => {});

// The app keeps its query cache to itself. Left alone, its five minute timers
// keep the test process open.
const { QueryClient } = require("@tanstack/react-query");
const mounted = jest.spyOn(QueryClient.prototype, "mount");
afterEach(() => {
  cleanup();
  for (const cache of mounted.mock.contexts) cache.clear();
});

test("a tapped notification opens the activity list over Settings", async () => {
  jest.spyOn(require("../src/ask"), "ask").mockImplementation(() => {});
  const screen = render(React.createElement(App));
  await screen.findByRole("tab", { name: "Profile" });
  fireEvent.press(screen.getByRole("tab", { name: "Profile" }));
  fireEvent.press(await screen.findByLabelText("Settings"));
  await screen.findByText("Delete social account");
  await act(async () => mockTap({}));
  await screen.findByText("Nothing new yet");
  expect(screen.queryByText("Delete social account")).toBeNull();
  // Closing it leaves it closed.
  fireEvent.press(screen.getByLabelText("Back"));
  expect(screen.queryByText("Nothing new yet")).toBeNull();
});

const about = (data) => ({
  notification: { request: { content: { data } } },
});
test("a message notification opens its chat, an unknown sender the activity list", async () => {
  jest.spyOn(require("../src/ask"), "ask").mockImplementation(() => {});
  const screen = render(React.createElement(App));
  await screen.findByRole("tab", { name: "Profile" });
  await act(async () => mockTap(about({ kind: "message", peer: "tala" })));
  await screen.findByLabelText("View Tala’s profile");
  await act(async () => mockTap(about({ kind: "message", peer: "gone" })));
  await screen.findByText("Nothing new yet");
  await act(async () => mockTap(about({ kind: "request", peer: "tala" })));
  await screen.findByText("Nothing new yet");
});
test("a message shows at once, survives leaving, and can be sent again", async () => {
  const ask = jest
    .spyOn(require("../src/ask"), "ask")
    .mockImplementation(() => {});
  let settle;
  mockSend.mockImplementation(
    () => new Promise((resolve, reject) => (settle = { resolve, reject })),
  );
  const screen = render(React.createElement(App));
  await screen.findByRole("tab", { name: "Profile" });
  await act(async () => mockTap(about({ kind: "message", peer: "tala" })));
  await screen.findByLabelText("View Tala’s profile");
  fireEvent.changeText(await screen.findByLabelText("Message"), "  Hi there ");
  await act(async () => void fireEvent.press(screen.getByLabelText("Send")));
  screen.getByText("Hi there");
  screen.getByLabelText(/, Sending$/);
  expect(screen.getByLabelText("Message").props.value).toBe("");
  await act(async () => settle.reject(Error("offline")));
  fireEvent.press(screen.getByLabelText("Back"));
  fireEvent.press(await screen.findByLabelText(/Not sent: Hi there/));
  fireEvent.press(await screen.findByText("Not sent. Tap to fix"));
  const again = ask.mock.calls.at(-1)[2].find((x) => x.text === "Try again");
  await act(async () => again.onPress());
  screen.getByLabelText(/, Sending$/);
  await act(async () => settle.resolve(true));
  await screen.findByLabelText(/, Sent$/);
  // Shown by the tick alone, never in words.
  expect(screen.queryByText(/Sent|Sending/)).toBeNull();
  // The same nonce both times, so the gateway keeps only one.
  const [first, second] = mockSend.mock.calls.map((c) => c[0]);
  expect(second).toEqual(first);
  // Text left unsent is still there after looking elsewhere.
  fireEvent.changeText(screen.getByLabelText("Message"), "half a thou");
  fireEvent.press(screen.getByLabelText("Back"));
  fireEvent.press(await screen.findByLabelText(/^Message Tala/));
  expect((await screen.findByLabelText("Message")).props.value).toBe(
    "half a thou",
  );
  // Too big for the gateway in bytes, though not in letters.
  fireEvent.changeText(screen.getByLabelText("Message"), "é".repeat(1001));
  screen.getByText(/too long to send/);
});

test("pulling a page down asks the gateway again", async () => {
  const { RefreshControl } = require("react-native");
  jest.spyOn(require("../src/ask"), "ask").mockImplementation(() => {});
  const screen = render(React.createElement(App));
  await screen.findByRole("tab", { name: "Messages" });
  fireEvent.press(screen.getByRole("tab", { name: "Messages" }));
  await screen.findByLabelText(/^Message Tala/);
  expect(screen.queryByText("Refresh")).toBeNull();
  const control = () => screen.UNSAFE_getByType(RefreshControl).props;
  expect(control().refreshing).toBe(false);
  mockChats.mockClear();
  await act(async () => control().onRefresh());
  expect(mockChats).toHaveBeenCalledTimes(1);
  expect(control().refreshing).toBe(false);
});
