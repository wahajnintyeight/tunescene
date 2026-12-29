// The email pages against a stand-in Firebase that behaves like the real one.
process.env.EXPO_PUBLIC_FIREBASE_KEY = "key";
process.env.EXPO_PUBLIC_GATEWAY = "https://gateway.test";
const React = require("react");
const {
  render,
  fireEvent,
  act,
  waitFor,
} = require("@testing-library/react-native");
const { AppState, BackHandler } = require("react-native");
const mockStore = {};
jest.mock("react-native-reanimated", () => require("./motion"));
jest.mock(
  "lucide-react-native",
  () => new Proxy({}, { get: () => () => null }),
);
jest.mock("expo-secure-store", () => ({
  setItemAsync: async (k, v) => void (mockStore[k] = v),
  getItemAsync: async (k) => mockStore[k] ?? null,
  deleteItemAsync: async (k) => void delete mockStore[k],
}));
jest.mock("expo-crypto", () => ({}));
jest.mock("expo-apple-authentication", () => ({}));
const { EmailScreen } = require("../src/EmailScreen");
const { Session } = require("../src/auth");
const secret = " my secret pass ";
let server, calls, listeners, backs;
const count = (what) => calls.filter((x) => x.url.includes(what)).length;
beforeEach(() => {
  for (const k of Object.keys(mockStore)) delete mockStore[k];
  calls = [];
  listeners = [];
  backs = [];
  server = { verified: false, fail: {} };
  jest.spyOn(AppState, "addEventListener").mockImplementation((_, fn) => {
    listeners.push(fn);
    return { remove: () => listeners.splice(listeners.indexOf(fn), 1) };
  });
  jest.spyOn(BackHandler, "addEventListener").mockImplementation((_, fn) => {
    backs.unshift(fn);
    return { remove: () => backs.splice(backs.indexOf(fn), 1) };
  });
  global.fetch = jest.fn(async (url, options) => {
    calls.push({ url, body: options.body });
    const hit = Object.keys(server.fail).find((k) => url.includes(k));
    if (hit)
      return {
        ok: false,
        status: 400,
        json: async () => ({ error: { message: server.fail[hit] } }),
      };
    const body = url.includes("lookup")
      ? { users: [{ email: "a@b.com", emailVerified: server.verified }] }
      : url.includes("securetoken")
        ? { user_id: "u", id_token: "fresh", refresh_token: "r2" }
        : { localId: "u", idToken: "old", refreshToken: "r1" };
    return { ok: true, status: 200, json: async () => body };
  });
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});
function open(props) {
  const done = jest.fn(),
    back = jest.fn();
  return {
    done,
    back,
    ...render(React.createElement(EmailScreen, { done, back, ...props })),
  };
}
const fill = (s, email = "a@b.com", password = secret) => {
  fireEvent.changeText(s.getByLabelText("Email"), email);
  fireEvent.changeText(s.getByLabelText("Password"), password);
};
const enter = (s) => fireEvent(s.getByLabelText("Password"), "submitEditing");
function waiting(sent = false) {
  mockStore["social.refresh"] = "r1";
  return {
    initial: {
      session: new Session({ localId: "u", idToken: "old" }),
      email: "a@b.com",
      sent,
    },
  };
}
const pass = (ms) => act(async () => jest.advanceTimersByTimeAsync(ms));

test("a new member confirms their email before anything reaches the gateway", async () => {
  jest.useFakeTimers();
  const s = open();
  fill(s, " a@b.com ");
  await act(async () => enter(s));
  expect(s.getByText("Confirm your email")).toBeTruthy();
  expect(s.getByText("Resend in 60s")).toBeTruthy();
  expect(JSON.parse(calls[0].body)).toMatchObject({
    email: "a@b.com",
    password: secret,
  });
  await pass(9000);
  expect(s.done).not.toHaveBeenCalled();
  server.verified = true;
  await pass(4000);
  expect(s.done).toHaveBeenCalledTimes(1);
  expect(s.done.mock.calls[0][0].token).toBe("fresh");
  expect(count("gateway.test")).toBe(0);
  expect(JSON.stringify(mockStore)).not.toContain("secret");
});
test("pressing twice sends once", async () => {
  const s = open();
  fill(s);
  await act(async () => {
    enter(s);
    enter(s);
  });
  expect(count(":signUp")).toBe(1);
});
test("problems wait for the press, then show and clear", async () => {
  const s = open();
  fill(s, "nope", "short");
  expect(s.queryByText("Enter a valid email address.")).toBeNull();
  enter(s);
  expect(s.getByText("Enter a valid email address.")).toBeTruthy();
  fill(s, "a@b.com", "short");
  expect(s.queryByText("Enter a valid email address.")).toBeNull();
  enter(s);
  expect(s.getByText("Use at least 8 characters.")).toBeTruthy();
  expect(calls).toHaveLength(0);
});
test("signing in keeps the typed email and enters a confirmed account", async () => {
  server.verified = true;
  const s = open();
  fill(s);
  fireEvent.press(s.getByLabelText("Sign in"));
  expect(s.getByLabelText("Email").props.value).toBe("a@b.com");
  await act(async () => enter(s));
  await waitFor(() => expect(s.done).toHaveBeenCalled());
  expect(count(":signUp")).toBe(0);
});
test("a wrong password never says whether the account exists", async () => {
  const shown = [];
  for (const code of ["INVALID_PASSWORD", "EMAIL_NOT_FOUND"]) {
    server.fail = { signInWithPassword: code };
    const s = open();
    fireEvent.press(s.getByLabelText("Sign in"));
    fill(s);
    await act(async () => enter(s));
    shown.push(!!s.getByText("Email or password is incorrect."));
    expect(s.queryByText(/my secret/)).toBeNull();
    s.unmount();
  }
  expect(shown).toEqual([true, true]);
});
test("resetting a password answers the same for every address", async () => {
  for (const fail of [{}, { sendOobCode: "EMAIL_NOT_FOUND" }]) {
    server.fail = fail;
    const s = open();
    fireEvent.press(s.getByLabelText("Sign in"));
    fill(s);
    fireEvent.press(s.getByText("Forgot password?"));
    expect(s.getByLabelText("Email").props.value).toBe("a@b.com");
    await act(async () => fireEvent.press(s.getByText("Send link")));
    expect(s.getByText(/If that address has an account/)).toBeTruthy();
    act(() => void backs[0]());
    expect(s.getByText("Welcome back")).toBeTruthy();
    expect(s.back).not.toHaveBeenCalled();
    s.unmount();
  }
});
test("checks stop out of sight and resume on return", async () => {
  jest.useFakeTimers();
  const s = open(waiting());
  await pass(4000);
  expect(count("lookup")).toBe(1);
  act(() => listeners.forEach((f) => f("background")));
  await pass(60000);
  expect(count("lookup")).toBe(1);
  server.verified = true;
  await act(async () => listeners.forEach((f) => f("active")));
  await pass(500);
  expect(s.done).toHaveBeenCalledTimes(1);
});
test("a slow check is never doubled", async () => {
  jest.useFakeTimers();
  open(waiting());
  let answer;
  fetch.mockImplementation((url) => {
    calls.push({ url });
    return new Promise((r) => (answer = r));
  });
  await pass(16000);
  expect(count("lookup")).toBe(1);
  await act(async () =>
    answer({ ok: true, json: async () => ({ users: [{}] }) }),
  );
  await pass(4000);
  expect(count("lookup")).toBe(2);
});
test("says so when it is not confirmed yet, and stays quiet about failed checks", async () => {
  jest.useFakeTimers();
  const s = open(waiting());
  server.fail = { lookup: "SOMETHING" };
  await pass(4000);
  expect(s.queryByText(/went wrong/)).toBeNull();
  server.fail = {};
  await act(async () => fireEvent.press(s.getByText("I’ve confirmed")));
  expect(s.getByText(/Not confirmed yet/)).toBeTruthy();
});
test("resending waits a minute", async () => {
  jest.useFakeTimers();
  const s = open(waiting());
  await act(async () => fireEvent.press(s.getByText("Resend")));
  expect(count("sendOobCode")).toBe(1);
  fireEvent.press(s.getByText("Resend in 60s"));
  expect(count("sendOobCode")).toBe(1);
  await pass(1000);
  expect(s.getByText("Resend in 59s")).toBeTruthy();
  for (let i = 0; i < 60; i++) await pass(1000);
  expect(s.getByText("Resend")).toBeTruthy();
});
test("a different email signs out and stops asking", async () => {
  jest.useFakeTimers();
  const s = open(waiting());
  await act(async () => fireEvent.press(s.getByText("Use a different email")));
  expect(s.getByText("Create your account")).toBeTruthy();
  expect(mockStore["social.refresh"]).toBeUndefined();
  await pass(20000);
  expect(count("lookup")).toBe(0);
  expect(s.done).not.toHaveBeenCalled();
});
test("an account that has gone returns to the form", async () => {
  jest.useFakeTimers();
  const s = open(waiting());
  server.fail = { lookup: "USER_NOT_FOUND" };
  await pass(4000);
  expect(s.getByText("Create your account")).toBeTruthy();
});
