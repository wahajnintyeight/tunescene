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
}));
jest.mock("react-native-reanimated", () => ({
  __esModule: true,
  default: { View: require("react-native").View },
  useSharedValue: (value) => ({ value }),
  useAnimatedStyle: (fn) => fn(),
  useReducedMotion: () => true,
}));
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
  setNotificationChannelAsync: async () => {},
  addNotificationResponseReceivedListener: (fn) => {
    mockTap = fn;
    return { remove() {} };
  },
  addPushTokenListener: () => ({ remove() {} }),
  getLastNotificationResponse: () => null,
  clearLastNotificationResponse: () => {},
}));
jest.mock("../src/auth", () => {
  const auth = jest.requireActual("../src/auth");
  const me = { ID: "me", Name: "Ari", Handle: "ari", Tags: {}, Visible: true };
  return {
    ...auth,
    configured: true,
    restore: async () =>
      new auth.Session({ localId: "uid1", idToken: "token" }),
    client: () => async (path) =>
      path === "/me"
        ? me
        : path.startsWith("/events")
          ? []
          : { People: [], Next: "" },
  };
});
global.WebSocket = class {
  close() {}
};
const App = require("../src/App").default;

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
  await screen.findByText("No recent messages.");
  expect(screen.queryByText("Delete social account")).toBeNull();
  // Closing it leaves it closed.
  fireEvent.press(screen.getByLabelText("Back"));
  expect(screen.queryByText("No recent messages.")).toBeNull();
});
