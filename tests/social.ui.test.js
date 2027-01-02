const React = require("react");
let screen;
const {
  render,
  fireEvent,
  waitFor,
  act,
} = require("@testing-library/react-native");
const { Platform } = require("react-native");
const mockPrimary = Platform.OS === "ios" ? "qa00" : "qa50";
const http = require("node:http");
const url = process.env.SOCIAL_UI_URL;
if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(url))
  throw Error("Run via TestMobileUI against the ephemeral Go gateway");
process.env.EXPO_PUBLIC_GATEWAY = url;
process.env.EXPO_PUBLIC_SPOTIFY = "true";
jest.mock(
  "react-native-safe-area-context",
  () => require("react-native-safe-area-context/jest/mock").default,
);
jest.mock("react-native-gesture-handler", () => ({
  GestureHandlerRootView: require("react-native").View,
  PanGestureHandler: require("react-native").View,
  State: { END: 5, ACTIVE: 4 },
  GestureDetector: ({ children }) => children,
  usePanGesture: () => ({}),
}));
jest.mock("react-native-reanimated", () => require("./motion"));
jest.mock("expo-font", () => ({ useFonts: () => [true, null] }));
jest.mock(
  "lucide-react-native",
  () => new Proxy({}, { get: () => () => null }),
);
jest.mock("expo-notifications", () => ({}));
jest.mock("expo-updates", () => ({
  useUpdates: () => ({ isUpdatePending: false }),
  isEnabled: false,
}));
jest.mock("expo-crypto", () => ({
  randomUUID: () => require("node:crypto").randomUUID(),
}));
jest.mock("expo-haptics", () => ({
  selectionAsync: async () => {},
  notificationAsync: async () => {},
  NotificationFeedbackType: { Success: "success" },
}));
jest.mock("expo-apple-authentication", () => ({}));
jest.mock("@react-native-google-signin/google-signin", () => ({
  GoogleSignin: { configure() {}, async signOut() {} },
}));
// Stands in for the Spotify consent page, which returns to the app's address.
const mockConsent = jest.fn();
jest.mock("expo-web-browser", () => ({
  openAuthSessionAsync: (...args) => mockConsent(...args),
  getCustomTabsSupportingBrowsersAsync: async () => ({
    servicePackages: ["com.android.chrome"],
  }),
}));
jest.mock("expo-secure-store", () => {
  const values = new Map();
  return {
    getItemAsync: async (k) => values.get(k),
    setItemAsync: async (k, v) => values.set(k, v),
    deleteItemAsync: async (k) => values.delete(k),
  };
});
jest.mock("../src/auth", () => {
  const auth = jest.requireActual("../src/auth");
  return {
    ...auth,
    googleAvailable: true,
    base: process.env.SOCIAL_UI_URL,
    configured: true,
    restore: async () => null,
    login: async () =>
      new auth.Session({ localId: mockPrimary, idToken: mockPrimary }),
  };
});
const App = require("../src/App").default;
const { client, Session } = require("../src/auth");
const { WebSocket: Socket } = require("ws");
global.WebSocket = class extends Socket {
  constructor(address, _, options) {
    super(address, options);
  }
};
global.fetch = (address, opt) =>
  new Promise((resolve, reject) => {
    const endpoint = new URL(address);
    if (endpoint.origin !== url) throw Error("Unexpected network destination");
    // The song catalogue is a separate service that does not run here.
    if (endpoint.pathname.startsWith("/music/")) {
      const song = endpoint.searchParams.get("type") === "songs";
      const Items = song
        ? [
            {
              ID: "abcdefghijk",
              Type: "song",
              Title: "My Love Mine All Mine",
              Artists: [{ ID: "UC1", Name: "Mitski" }],
              Artwork: "",
            },
          ]
        : [{ ID: "UC1", Type: "artist", Title: "Mitski", Artwork: "" }];
      const body = endpoint.pathname.startsWith("/music/artists/")
        ? { ID: "UC1", Songs: [], Albums: [], Singles: [], Related: [] }
        : { Items, More: false };
      return resolve({
        ok: true,
        status: 200,
        headers: { get: (k) => (k === "x-social-api" ? "1" : null) },
        json: async () => body,
        text: async () => JSON.stringify(body),
      });
    }
    const req = http.request(
      endpoint,
      { method: opt.method, headers: opt.headers },
      (res) => {
        if (res.statusCode >= 400)
          console.warn(opt.method, endpoint.pathname, res.statusCode);
        let raw = "";
        res.on("data", (d) => (raw += d));
        res.on("end", () =>
          resolve({
            ok: res.statusCode < 300,
            status: res.statusCode,
            headers: { get: (k) => res.headers[k] },
            json: () => JSON.parse(raw),
          }),
        );
      },
    );
    req.on("error", reject);
    req.end(opt.body);
  });
const account = (id) =>
  client(new Session({ localId: id, idToken: id }), () => {});
const tap = async (name) => {
  const el = await screen.findByText(name, {}, { timeout: 5000 });
  await act(async () => {
    fireEvent.press(el);
  });
};
const icon = async (label) => {
  const el = await screen.findByLabelText(label);
  await act(async () => void fireEvent.press(el));
};
const fill = (name, value) =>
  fireEvent.changeText(screen.getByLabelText(name), value);
// Picks in an open date picker, then confirms.
const dated = async (year, month, day) => {
  await icon("Choose year");
  await icon(String(year));
  await icon(month);
  await icon("Day " + day);
  await tap(`Use ${day} ${month} ${year}`);
};
const shown = async (name) => screen.findByText(name, {}, { timeout: 5000 });
const tab = async (name) =>
  fireEvent.press(await screen.findByRole("tab", { name }));
test("adult onboarding, pass, undo, incoming request, live session, report, block, sign out", async () => {
  const asked = jest
    .spyOn(require("../src/ask"), "ask")
    .mockImplementation(() => {});
  const peer = account("qa01");
  const profiles = await Promise.all(
    Array.from({ length: 36 }, (_, i) => {
      const uid = "qa" + String(i + 1).padStart(2, "0");
      return account(uid)("/me", "PUT", {
        Name: i ? "Member " + uid : "Tala",
        Handle: uid,
        DOB: "1995-05-01",
        Visible: true,
        Country: i ? "Japan" : "Spain",
        Tags: { artists: ["West"], movies: ["Arrival"] },
      });
    }),
  );
  screen = render(<App />);
  await tap("Continue with Google");
  await shown("The basics");
  fill("Display name", "Ari");
  fill("Username", "ari");
  await icon("Private birth date");
  await dated(2020, "January", 1);
  await tap("Continue");
  screen.getByText("You must be 18 or older.");
  expect(asked).not.toHaveBeenCalled();
  // The picker comes back with the problem.
  await shown("Your birth date");
  await dated(1997, "March", 4);
  await icon("Country");
  fill("Search countries", "spa");
  await icon("Spain");
  await tap("Continue");
  await shown("On repeat");
  await icon("Mitski");
  screen.getByLabelText("Remove Mitski");
  await icon("Songs");
  fill("Search music", "My Love");
  await icon("My Love Mine All Mine, Mitski");
  screen.getByLabelText("Remove My Love Mine All Mine");
  await tap("Continue");
  await shown("On screen");
  fill("Movies", "Arrival");
  await tap("Continue");
  await shown("Here for");
  await tap("Music buddies");
  await tap("Continue");
  await shown("Your preview");
  await icon("Save profile");
  expect(asked.mock.calls.at(-1)[1]).toMatch(/^4 March 1997\./);
  await act(async () => asked.mock.calls.at(-1)[2][1].onPress());
  await screen.findByLabelText("Look in Spain");
  await icon("Look in Spain");
  await shown("Tala");
  // People are only found by their whole username, never by taste or part of it.
  await tab("Messages");
  await icon("Add friends");
  for (const part of ["west", "qa0"]) {
    fill("Add by username", part);
    await icon("Find");
    await shown(`No one has the username @${part}.`);
  }
  fill("Add by username", "@qa01");
  await icon("Find");
  await screen.findByLabelText(/Tala · @qa01/);
  await icon("Back");
  await tab("Discover");
  await shown("Tala");
  await icon("Pass");
  await shown(/caught up/);
  await icon("Undo pass");
  await shown("Tala");
  const me = await account(mockPrimary)("/me");
  const send = (Kind, Body = "", Room = "") =>
    peer("/action", "POST", {
      Kind,
      Body,
      Room,
      Peer: me.ID,
      Nonce: require("node:crypto").randomUUID(),
    });
  await act(async () => {
    await send("connect");
  });
  // The request is marked on the tab before it is opened.
  await tab("Messages, 1 new");
  await icon("Friend requests, 1 new");
  fireEvent.press(await screen.findByLabelText(/Tala · Wants to connect/));
  await icon("Accept");
  await shown("It’s a match");
  // It ignores taps at first.
  await act(() => new Promise((done) => setTimeout(done, 600)));
  await tap("Keep swiping");
  expect(screen.queryByText("It’s a match")).toBeNull();
  await shown("No open requests");
  // A username finds friends too.
  fill("Add by username", "qa01");
  await icon("Find");
  await screen.findByLabelText(/Tala · @qa01/);
  await shown(/^Friends · Spain/);
  await icon("Back");
  // Nothing said yet, so Tala is only among the friends at the top.
  await shown("No chats yet");
  await icon("Message Tala, Offline");
  await screen.findByLabelText("Send");
  fill("Message", "Hello Tala");
  await icon("Send");
  await shown("Hello Tala");
  await screen.findByLabelText(/, Sent$/);
  expect(screen.queryByText("Yesterday")).toBeNull();
  await shown("Today");
  await act(async () => {
    await send("message", "Welcome Ari");
  });
  await shown("Welcome Ari");
  // The person's name leads to their profile, and back to the chat.
  await icon("View Tala’s profile");
  await shown("You both like");
  await icon("Back");
  await shown("Welcome Ari");
  // A message that arrives elsewhere in the app is marked until it is opened.
  await icon("Back");
  await act(async () => {
    await send("message", "Still there?");
  });
  fireEvent.press(
    await screen.findByLabelText(/Tala · Still there\? · 1 unread/),
  );
  await shown("Still there?");
  await icon("Back");
  await waitFor(() => expect(screen.queryByLabelText(/1 unread/)).toBeNull());
  fireEvent.press(await screen.findByLabelText(/Tala · Still there/));
  await icon("Start a session");
  expect(
    (await peer("/events")).filter((e) => e.Kind === "invite"),
  ).toHaveLength(0);
  await shown(/Choose a song to start/);
  expect(screen.queryByLabelText("Movies")).toBeNull();
  await tap("Cancel");
  await icon("Back");
  // Having the app open shows on both the friend and the chat, by itself.
  const phone = () =>
    new Socket(url.replace(/^http/, "ws") + "/live", {
      headers: { Authorization: "Bearer qa01" },
    });
  const seen = { timeout: 1000, interval: 20 };
  let theirs = phone();
  await screen.findByLabelText("Message Tala, Online", {}, seen);
  theirs.close();
  await screen.findByLabelText("Message Tala, Offline", {}, seen);
  theirs = phone();
  await screen.findByLabelText("Message Tala, Online", {}, seen);
  fireEvent.press(await screen.findByLabelText(/^Tala · .* · Online$/));
  await icon("View Tala’s profile");
  await icon("Report or block");
  await icon("Report");
  await tap("Something else");
  fill("Details (optional)", "Test only");
  await tap("Submit report");
  await waitFor(() =>
    expect(asked.mock.calls.at(-1)[0]).toBe("Report submitted"),
  );
  await icon("Report or block");
  await icon("Block");
  await shown(/your chat\s+disappears for both/);
  await icon("Confirm block");
  await shown("No friends yet");
  theirs.close();
  expect((await peer("/connections")).People).toHaveLength(0);
  expect(profiles.length).toBe(36);
  await tab("Profile");
  await icon("Settings");
  await icon("Blocked people");
  await icon("Unblock Tala");
  await act(async () => asked.mock.calls.at(-1)[2][1].onPress());
  await shown("No one is blocked");
  expect(await account(mockPrimary)("/blocked")).toHaveLength(0);
  await icon("Back");
  await icon("Show in discovery");
  await waitFor(
    async () => expect((await account(mockPrimary)("/me")).Visible).toBe(false),
    { interval: 400 },
  );
  await waitFor(() =>
    expect(
      screen.getByLabelText("Show in discovery").props.accessibilityState
        .disabled,
    ).toBe(false),
  );
  await icon("Show in discovery");
  await waitFor(
    async () => expect((await account(mockPrimary)("/me")).Visible).toBe(true),
    { interval: 400 },
  );
  const consent = (reply) =>
    mockConsent.mockImplementationOnce(async (page, back) => {
      const state = new URL(page).searchParams.get("state");
      return { type: "success", url: back + "?" + reply(state) };
    });
  mockConsent.mockImplementationOnce(async () => ({ type: "cancel" }));
  await tap("Connect Spotify");
  consent((state) => "error=access_denied&state=" + state);
  await tap("Connect Spotify");
  await shown("Connect Spotify");
  consent(() => "code=good&state=someone-elses-attempt");
  await tap("Connect Spotify");
  await waitFor(() =>
    expect(asked.mock.calls.at(-1)[1]).toMatch(/didn’t finish/),
  );
  consent((state) => "code=refused&state=" + state);
  await tap("Connect Spotify");
  await waitFor(() =>
    expect(asked.mock.calls.at(-1)[1]).toMatch(/doesn’t allow this account/),
  );
  expect((await account(mockPrimary)("/me")).Spotify).toBeNull();
  consent((state) => "code=good&state=" + state);
  await tap("Connect Spotify");
  await shown("Update from Spotify");
  expect(mockConsent.mock.calls.at(-1)[2]).toEqual(
    Platform.OS === "android" ? { browserPackage: "com.android.chrome" } : {},
  );
  await icon("Back");
  await shown("Top artists on Spotify");
  screen.getByLabelText("Open Heartbreak Anniversary by GIVĒON in Spotify");
  await icon("Preview");
  await shown(/what people see/);
  await icon("Back");
  await icon("Edit profile");
  await shown("Basics");
  expect(screen.getByLabelText("About you").props.multiline).toBe(true);
  for (const gone of ["City", "Languages", /recommendation/])
    expect(screen.queryByLabelText(gone)).toBeNull();
  fill("About you", "Updated bio");
  await tap("Sharing");
  await icon("Share artists");
  await icon("Save profile");
  await screen.findByLabelText("Edit profile");
  await shown("Updated bio");
  await shown("Artists · Only you");
  const edited = await account(mockPrimary)("/me");
  expect(edited.Hidden).toEqual(["artists"]);
  expect(edited.Bio).toBe("Updated bio");
  const shared = (await account("qa02")("/people?country=Spain")).People.find(
    (p) => p.ID === edited.ID,
  );
  expect(shared.Tags.artists).toBeUndefined();
  expect(shared.DOB).toBe("");
  expect(shared.Spotify.Artists[0].Name).toBe("GIVĒON");
  await icon("Settings");
  await tap("Disconnect Spotify");
  await act(async () => asked.mock.calls.at(-1)[2][1].onPress());
  await shown("Connect Spotify");
  expect((await account(mockPrimary)("/me")).Spotify).toBeNull();
  await tap("Sign out");
  await shown("Continue with Google");
  await tap("Continue with Google");
  await screen.findByLabelText("Look in Spain");
  await tab("Profile");
  await shown("Updated bio");
  expect(screen.queryByText("Top artists on Spotify")).toBeNull();
  await icon("Settings");
  await tap("Delete social account");
  await act(async () => asked.mock.calls.at(-1)[2][1].onPress());
  await shown("Continue with Google");
  expect(await account(mockPrimary)("/me")).toBeNull();
});
