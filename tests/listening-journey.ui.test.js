// Drives the real screens against the real Go gateway. Only YouTube, the music
// catalogue and the phone's own modules are stand-ins.
const React = require("react");
const http = require("node:http");
const { View, Platform } = require("react-native");
const {
  render,
  fireEvent,
  waitFor,
  act,
  cleanup,
} = require("@testing-library/react-native");
const { QueryClient, QueryClientProvider } = require("@tanstack/react-query");
const url = process.env.SOCIAL_UI_URL;
if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(url))
  throw Error("Run via TestMobileUI against the ephemeral Go gateway");
process.env.EXPO_PUBLIC_GATEWAY = url;
jest.mock("react-native-reanimated", () => require("./motion"));
jest.mock(
  "lucide-react-native",
  () => new Proxy({}, { get: () => () => null }),
);
jest.mock("expo-crypto", () => ({
  randomUUID: () => require("node:crypto").randomUUID(),
}));
jest.mock("expo-haptics", () => ({ selectionAsync: async () => {} }));
jest.mock("expo-clipboard", () => ({}));
jest.mock("expo-keep-awake", () => ({ useKeepAwake() {} }));
jest.mock("../src/room", () => ({
  useRoom: () => ({ visible: false, change() {}, stop() {} }),
}));
let mockPlayer;
jest.mock("react-native-webview", () => ({
  WebView: (props) => {
    mockPlayer = props;
    return null;
  },
}));
const { client, Session } = require("../src/auth");
const { ListeningProvider } = require("../src/listening/Listening");
const { Chat } = require("../src/Chat");
global.fetch = (address, opt) =>
  new Promise((resolve, reject) => {
    const req = http.request(
      new URL(address),
      { method: opt.method, headers: opt.headers },
      (res) => {
        let raw = "";
        res.on("data", (d) => (raw += d));
        res.on("end", () =>
          resolve({
            ok: res.statusCode < 300,
            status: res.statusCode,
            // The test server mounts the routes directly.
            headers: { get: (k) => (k === "x-social-api" ? "1" : "") },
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
const nonce = () => require("node:crypto").randomUUID();
const pair = Platform.OS === "ios" ? ["qa80", "qa81"] : ["qa90", "qa91"];
const ada = account(pair[0]),
  ben = account(pair[1]);
let me, friend, screen, cache;
const profile = (request, Name, Handle) =>
  request("/me", "PUT", {
    Name,
    Handle,
    DOB: "1990-01-01",
    Bio: "",
    Country: "",
    City: "",
    Prompt: "",
    Tags: {},
    Visible: true,
  });
async function phone(request) {
  cache = new QueryClient({ defaultOptions: { queries: { gcTime: 0 } } });
  const outbox = { drafts: {}, items: [], drop() {}, add() {}, retry() {} };
  screen = render(
    <QueryClientProvider client={cache}>
      <ListeningProvider request={request} me={me.ID}>
        <View style={{ flex: 1 }}>
          <Chat
            peer={friend}
            me={me}
            request={request}
            outbox={outbox}
            send={async () => {}}
            back={() => {}}
            profile={() => {}}
            protect={() => {}}
          />
        </View>
      </ListeningProvider>
    </QueryClientProvider>,
  );
}
const slow = { timeout: 9000 };
const tap = async (label) => {
  const el = await screen.findByLabelText(label, {}, slow);
  await act(async () => void fireEvent.press(el));
};
const press = async (text) => {
  const el = await screen.findByText(text, {}, slow);
  await act(async () => void fireEvent.press(el));
};
const see = (text) => screen.findByText(text, {}, slow);
const active = async (request) => (await request("/rooms"))[0];
const eventually = (check) => waitFor(check, { timeout: 9000, interval: 250 });
beforeAll(async () => {
  me = await profile(ada, "Ada", pair[0]);
  friend = await profile(ben, "Ben", pair[1]);
  for (const [who, Peer] of [
    [ada, friend.ID],
    [ben, me.ID],
  ])
    await who("/action", "POST", { Peer, Kind: "connect" });
});
afterEach(() => {
  cleanup();
  cache?.clear();
});

test("host a room from a chat, steer it, then leave", async () => {
  await phone(ada);
  await tap("Start a session");
  await press("Choose a song");
  await act(async () =>
    fireEvent.changeText(
      await screen.findByLabelText("Search music"),
      "anything",
    ),
  );
  await tap(/^Add, Song 1/);
  await see("You’re the host");
  await see("Waiting for Ben");
  const source = mockPlayer.source;
  expect(source.html).toContain('videoId: "video000001"');
  // The friend is told in the chat and joins.
  const room = await active(ben);
  const [told] = await ben("/events?peer=" + me.ID + "&before=");
  expect(told).toMatchObject({ Kind: "listen", Room: room.ID, Body: "Song 1" });
  await ben("/rooms/" + room.ID + "/join", "POST");
  await see("Ben is here");
  // Friends keep their place on the page once invited.
  await tap("Invite");
  await see("In the room");
  await tap("Back");
  await tap("Pause for everyone");
  await eventually(async () => {
    expect((await ben("/rooms/" + room.ID)).Status).toBe("paused");
  });
  // A remark is pinned to the song for both.
  await tap("React 🔥 to this part");
  await tap(/^Play from .*Ada: 🔥/);
  expect((await ben("/rooms/" + room.ID)).Moments).toMatchObject([
    { Body: "🔥", By: me.ID },
  ]);
  await act(async () =>
    fireEvent.changeText(
      await screen.findByLabelText("Say something about this part"),
      "ooh the bass",
    ),
  );
  await tap(/^Pin this at/);
  await see("ooh the bass");
  // Add a song without leaving the room. The player stays.
  await tap("Add music");
  await act(async () =>
    fireEvent.changeText(await screen.findByLabelText("Search music"), "more"),
  );
  await tap(/^Add, Song 1/);
  await screen.findByLabelText(/^Added, Song 1/, {}, slow);
  await tap("Back");
  await see("Queue · 2");
  await tap("Next song");
  await eventually(async () => {
    const r = await ben("/rooms/" + room.ID);
    expect(r.Current).toBe(r.Queue[1].ID);
    expect(r.Status).toBe("playing");
  });
  // Going back to the chat keeps the room.
  await tap("Back");
  // The same player is still there, small but in sight.
  expect(mockPlayer.source).toBe(source);
  await tap("Return to the listening room");
  await see("You’re the host");
  await tap("Leave the room");
  await eventually(async () => {
    expect((await ben("/rooms/" + room.ID)).Host).toBe(friend.ID);
  });
  expect(screen.queryByText("Listening together")).toBeNull();
  await ben("/rooms/" + room.ID + "/leave", "POST");
}, 60000);

test("join a friend’s room late, follow along, then take over", async () => {
  const made = await ben("/rooms", "POST", {
    Peer: me.ID,
    Track: "video000002",
    Nonce: nonce(),
  });
  await phone(ada);
  await see("Song 2");
  // The newest invitation comes first; the ended room offers no button.
  const buttons = await screen.findAllByLabelText("Listen along", {}, slow);
  await act(async () => void fireEvent.press(buttons[0]));
  await see("Ben is the host");
  expect(screen.queryByLabelText("Next song")).toBeNull();
  expect(screen.queryByLabelText("Add music")).toBeNull();
  let r = await ben("/rooms/" + made.ID);
  await ben("/rooms/" + made.ID + "/commands", "POST", {
    Command: "pause",
    Version: r.Version,
    Nonce: nonce(),
  });
  await see("Ben paused the music.");
  await ben("/rooms/" + made.ID + "/leave", "POST");
  await see("You’re the host");
  await tap("Play for everyone");
  await screen.findByLabelText("Pause for everyone", {}, slow);
  // Blocking the friend is felt at once.
  await ada("/action", "POST", { Peer: friend.ID, Kind: "block" });
  await expect(ben("/rooms/" + made.ID)).rejects.toMatchObject({ status: 404 });
}, 60000);
