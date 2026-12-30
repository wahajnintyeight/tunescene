// The email page against a stand-in for the API's own accounts.
process.env.EXPO_PUBLIC_GATEWAY = "https://api.test/v2/api/social";
const React = require("react");
const { render, fireEvent, act } = require("@testing-library/react-native");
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
let EmailScreen, restore;
const secret = " my secret pass ";
let codes, calls;
const paths = () => calls.map((x) => x.path);
beforeEach(() => {
  for (const k of Object.keys(mockStore)) delete mockStore[k];
  calls = [];
  // The session outlives the page, so each test starts the app afresh.
  jest.isolateModules(() => {
    jest.doMock("react", () => React);
    ({ EmailScreen } = require("../src/EmailScreen"));
    ({ restore } = require("../src/auth"));
  });
  codes = { "/createSession": 1007, "/register": 1015, "/login": 1001 };
  global.fetch = jest.fn(async (url, o) => {
    const path = url.replace("https://api.test/v2/api", "");
    calls.push({ path, ...o, body: o.body && JSON.parse(o.body) });
    if (codes[path] === "down") throw TypeError("Network request failed");
    const result =
      path === "/createSession"
        ? "s1"
        : codes[path] === 1001
          ? { token: "t1", id: "abc", user: {} }
          : null;
    return {
      ok: true,
      status: 200,
      json: async () => ({ code: codes[path], message: "", result }),
    };
  });
});
function open() {
  const done = jest.fn();
  return {
    done,
    ...render(React.createElement(EmailScreen, { done, back: () => {} })),
  };
}
const chooseDate = (s, year, month, day) => {
  fireEvent.press(s.getByLabelText("Birth date"));
  fireEvent.press(s.getByLabelText("Choose year"));
  fireEvent.press(s.getByLabelText(year));
  fireEvent.press(s.getByLabelText(month));
  fireEvent.press(s.getByLabelText("Day " + day));
  fireEvent.press(s.getByText(/^Use /));
};
const fill = (s, email = "a@b.com", password = secret) => {
  fireEvent.changeText(s.getByLabelText("Email"), email);
  fireEvent.changeText(s.getByLabelText("Password"), password);
  if (s.queryByLabelText("Confirm password")) {
    fireEvent.changeText(s.getByLabelText("Confirm password"), password);
    fireEvent.changeText(s.getByLabelText("Username"), "musicfan");
    chooseDate(s, "1995", "April", "21");
  }
};
const enter = (s) => {
  const matches = s.getAllByText(
    s.queryByText("Create your account") ? "Create account" : "Sign in",
  );
  fireEvent.press(matches[matches.length - 1]);
};
const send = (s) => act(async () => enter(s));

test("joining opens a session, registers, then signs in", async () => {
  const s = open();
  fill(s, " A@b.com ");
  await send(s);
  expect(paths()).toEqual(["/createSession", "/register", "/login"]);
  expect(calls[0].method).toBe("PUT");
  expect(calls[1].headers).toMatchObject({
    sessionId: "s1",
    "project-type": "tunescene",
  });
  expect(calls[1].body).toMatchObject({
    email: "a@b.com",
    password: secret,
    confirmPassword: secret,
  });
  const session = s.done.mock.calls[0][0];
  expect(JSON.parse(mockStore["onboarding.phoenix-abc"]).p).toMatchObject({
    Handle: "musicfan",
    DOB: "1995-04-21",
  });
  expect(await session.get()).toBe("t1");
  expect(JSON.stringify(mockStore)).not.toContain("secret");
});
test("a member stays signed in after a restart, until they sign out", async () => {
  const s = open();
  fill(s);
  await send(s);
  calls = [];
  const again = await restore();
  expect(await again.get()).toBe("t1");
  expect(again.uid).toBe(s.done.mock.calls[0][0].uid);
  // A phone with no connection still opens signed in.
  expect(calls).toEqual([]);
  await again.logout();
  expect(paths()).toEqual(["/social/logout"]);
  expect(calls[0].headers.Authorization).toBe("Bearer t1");
  expect(mockStore["social.refresh"]).toBeUndefined();
  expect(await restore()).toBeNull();
});
test("signing in skips registering and keeps the typed email", async () => {
  const s = open();
  fill(s);
  fireEvent.press(s.getByLabelText("Sign in"));
  expect(s.getByLabelText("Email").props.value).toBe("a@b.com");
  await send(s);
  expect(paths()).toEqual(["/createSession", "/login"]);
  expect(s.done).toHaveBeenCalled();
});
test("the session opens while the member types, once", async () => {
  const s = open();
  await act(async () => {});
  expect(paths()).toEqual(["/createSession"]);
  fill(s);
  await send(s);
  expect(paths()).toEqual(["/createSession", "/register", "/login"]);
});
test("a session that failed to open is tried again", async () => {
  codes["/createSession"] = "down";
  const s = open();
  await act(async () => {});
  codes["/createSession"] = 1007;
  fill(s);
  await send(s);
  expect(s.done).toHaveBeenCalled();
});
test("pressing twice sends once", async () => {
  const s = open();
  fill(s);
  await act(async () => {
    enter(s);
    enter(s);
  });
  expect(paths().filter((x) => x === "/register")).toHaveLength(1);
});
test("problems wait for the press, then show and clear", () => {
  const s = open();
  fill(s, "nope", "short");
  expect(s.queryByText("Enter a valid email address.")).toBeNull();
  enter(s);
  expect(s.getByText("Enter a valid email address.")).toBeTruthy();
  fill(s, "a@b.com", "short");
  expect(s.queryByText("Enter a valid email address.")).toBeNull();
  enter(s);
  expect(s.getByText("Use at least 8 characters.")).toBeTruthy();
  expect(paths()).toEqual(["/createSession"]);
});
test("trying again after a lost reply signs in", async () => {
  codes["/login"] = "down";
  const s = open();
  fill(s);
  await send(s);
  expect(s.getByText(/Check your connection/)).toBeTruthy();
  codes = { ...codes, "/register": 1016, "/login": 1001 };
  await send(s);
  expect(s.done).toHaveBeenCalledTimes(1);
});
test.each([
  [
    "/register",
    { "/register": 1016, "/login": 1013 },
    /already has an account/,
  ],
  ["/register", { "/register": 1014 }, /8 to 72/],
  ["/register", { "/register": 1097 }, /valid email/],
  ["/register", { "/register": 1096 }, /Too many attempts/],
  ["/register", { "/register": 1002 }, /Something went wrong/],
  ["/login", { "/login": 1002 }, /Something went wrong/],
  ["session", { "/createSession": 1008 }, /Something went wrong/],
])("explains a refusal from %s (%j)", async (_, change, words) => {
  codes = { ...codes, ...change };
  const s = open();
  fill(s);
  await send(s);
  expect(s.getByText(words)).toBeTruthy();
  expect(s.done).not.toHaveBeenCalled();
  expect(mockStore).toEqual({});
});
test("a wrong password never says whether the account exists", async () => {
  for (const code of [1013, 1019]) {
    codes["/login"] = code;
    const s = open();
    fireEvent.press(s.getByLabelText("Sign in"));
    fill(s);
    await send(s);
    expect(s.getByText("Email or password is incorrect.")).toBeTruthy();
    s.unmount();
  }
});

test("signup checks confirmation, username and age before registering", async () => {
  const s = open();
  fill(s);
  fireEvent.changeText(s.getByLabelText("Confirm password"), "different");
  await send(s);
  expect(s.getByText("Passwords do not match.")).toBeTruthy();
  fireEvent.changeText(s.getByLabelText("Confirm password"), secret);
  fireEvent.changeText(s.getByLabelText("Username"), "x");
  await send(s);
  expect(s.getByText(/letters, numbers or underscores/)).toBeTruthy();
  fireEvent.changeText(s.getByLabelText("Username"), "musicfan");
  chooseDate(s, "2020", "January", "1");
  await send(s);
  expect(s.getByText(/Enter a valid birth date/)).toBeTruthy();
  expect(paths()).toEqual(["/createSession"]);
});
