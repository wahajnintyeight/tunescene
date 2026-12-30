// Push against a stand-in for the notification module and the gateway.
const React = require("react");
const {
  render,
  fireEvent,
  act,
  cleanup,
} = require("@testing-library/react-native");
const { Text } = require("react-native");
process.env.EXPO_PUBLIC_PUSH = "true";
jest.mock("react-native-reanimated", () => require("./motion"));
jest.mock("expo-constants", () => ({
  expoConfig: { extra: { eas: { projectId: "project" } } },
}));
jest.mock(
  "lucide-react-native",
  () => new Proxy({}, { get: () => () => null }),
);
const mockStore = new Map();
jest.mock("expo-secure-store", () => ({
  getItemAsync: async (k) => mockStore.get(k),
  setItemAsync: async (k, v) => void mockStore.set(k, v),
  deleteItemAsync: async (k) => void mockStore.delete(k),
}));
const mockNotifications = {
  AndroidImportance: { DEFAULT: 3 },
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn(async () => {}),
  requestPermissionsAsync: jest.fn(),
  getPermissionsAsync: jest.fn(),
  getExpoPushTokenAsync: jest.fn(),
  addNotificationResponseReceivedListener: jest.fn(),
  addNotificationReceivedListener: jest.fn(),
  addPushTokenListener: jest.fn(),
  getLastNotificationResponse: jest.fn(),
  clearLastNotificationResponse: jest.fn(),
};
jest.mock("expo-notifications", () => mockNotifications);
const { Push, usePush } = require("../src/Push");

const h = React.createElement;
const token = "ExpoPushToken[first_device]";
let request, asked, tapped, received, onTap, onArrive;
beforeEach(() => {
  mockStore.clear();
  request = jest.fn(async () => true);
  tapped = jest.fn();
  received = jest.fn();
  asked = jest.spyOn(require("../src/ask"), "ask").mockImplementation(() => {});
  const n = mockNotifications;
  n.requestPermissionsAsync.mockResolvedValue({ granted: true });
  n.getPermissionsAsync.mockResolvedValue({ granted: true });
  n.getExpoPushTokenAsync.mockResolvedValue({ data: token });
  n.getLastNotificationResponse.mockReturnValue(null);
  n.addNotificationResponseReceivedListener.mockImplementation((fn) => {
    onTap = fn;
    return { remove() {} };
  });
  n.addNotificationReceivedListener.mockImplementation((fn) => {
    onArrive = fn;
    return { remove() {} };
  });
  n.addPushTokenListener.mockReturnValue({ remove() {} });
});
afterEach(() => {
  cleanup();
  jest.clearAllMocks();
});
function Member({ ready = true }) {
  usePush(request, "uid1", ready, tapped, received);
  return h(Text, null, "home");
}
// Lets the hook's chain of promises finish.
const settle = () => act(() => new Promise((done) => setTimeout(done, 20)));
const start = async (props) => {
  const screen = render(h(Member, props));
  await settle();
  return screen;
};
const calls = () => request.mock.calls.map((c) => [c[1], c[2].Token]);

test("offers alerts once and registers when accepted", async () => {
  const first = await start();
  expect(asked.mock.calls[0][0]).toBe("Turn on notifications?");
  expect(mockNotifications.requestPermissionsAsync).not.toHaveBeenCalled();
  await act(async () => asked.mock.calls[0][2][1].onPress());
  await settle();
  expect(calls()).toEqual([["PUT", token]]);
  act(() => first.unmount());
  asked.mockClear();
  // The next start refreshes the registration without asking again.
  await start();
  expect(asked).not.toHaveBeenCalled();
  expect(calls().at(-1)).toEqual(["PUT", token]);
});
test("declining registers nothing and is not asked again", async () => {
  const first = await start();
  act(() => first.unmount());
  await start();
  expect(asked).toHaveBeenCalledTimes(1);
  expect(request).not.toHaveBeenCalled();
});
test("replaces an old token and drops it when permission is gone", async () => {
  mockStore.set("social.device", "ExpoPushToken[old_device]");
  const first = await start();
  expect(calls()).toEqual([
    ["PUT", token],
    ["DELETE", "ExpoPushToken[old_device]"],
  ]);
  act(() => first.unmount());
  request.mockClear();
  mockNotifications.getPermissionsAsync.mockResolvedValue({ granted: false });
  await start();
  expect(calls()).toEqual([["DELETE", token]]);
  expect(mockStore.has("social.device")).toBe(false);
});
test("reports the tap that started the app and later ones, once each", async () => {
  mockNotifications.getLastNotificationResponse.mockReturnValue({});
  await start();
  expect(tapped).toHaveBeenCalledTimes(1);
  expect(mockNotifications.clearLastNotificationResponse).toHaveBeenCalledTimes(
    1,
  );
  const data = { kind: "message", peer: "p1" };
  act(() => onTap({ notification: { request: { content: { data } } } }));
  expect(tapped).toHaveBeenCalledTimes(2);
  expect(tapped).toHaveBeenLastCalledWith(data);
});
test("reports a notification delivered while the app is open", async () => {
  await start();
  const data = { kind: "message", peer: "p1" };
  act(() =>
    onArrive({
      request: { content: { title: "Maya", body: "Sent a photo.", data } },
    }),
  );
  expect(received).toHaveBeenCalledWith({
    kind: "message",
    peer: "p1",
    title: "Maya",
    body: "Sent a photo.",
  });
});
test("unmounting also drops the delivery listener", async () => {
  const removed = jest.fn();
  mockNotifications.addNotificationReceivedListener.mockReturnValueOnce({
    remove: removed,
  });
  const screen = await start();
  act(() => screen.unmount());
  expect(removed).toHaveBeenCalledTimes(1);
});
test("shows no alerts while the app is open", async () => {
  await start();
  expect(mockNotifications.setNotificationHandler).toHaveBeenLastCalledWith(
    null,
  );
});
test("does nothing before there is a profile", async () => {
  await start({ ready: false });
  expect(asked).not.toHaveBeenCalled();
  expect(mockNotifications.getExpoPushTokenAsync).not.toHaveBeenCalled();
});
test("the settings switch turns alerts on and off", async () => {
  const screen = render(h(Push, { request }));
  await settle();
  const press = async () => {
    fireEvent.press(screen.getByRole("switch"));
    await settle();
  };
  await press();
  expect(screen.getByRole("switch").props.accessibilityState.checked).toBe(
    true,
  );
  await press();
  expect(calls()).toEqual([
    ["PUT", token],
    ["DELETE", token],
  ]);
  mockNotifications.requestPermissionsAsync.mockResolvedValue({
    granted: false,
  });
  await press();
  expect(asked.mock.calls[0][0]).toBe("Notifications are off");
  expect(screen.getByRole("switch").props.accessibilityState.checked).toBe(
    false,
  );
});
