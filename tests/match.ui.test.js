// Two members and an in-memory gateway: from a swipe to the match screen on one
// phone and the notice on the other.
const React = require("react");
const {
  act,
  fireEvent,
  render,
  waitFor,
} = require("@testing-library/react-native");
const {
  QueryClient,
  QueryClientProvider,
  useQuery,
} = require("@tanstack/react-query");
jest.mock("react-native-gesture-handler", () => ({
  GestureDetector: ({ children }) => children,
  usePanGesture: () => ({}),
}));
jest.mock("react-native-reanimated", () => require("./motion"));
jest.mock(
  "lucide-react-native",
  () => new Proxy({}, { get: () => () => null }),
);
const mockBuzz = jest.fn(async () => {});
jest.mock("expo-haptics", () => ({
  selectionAsync: async () => {},
  notificationAsync: (...x) => mockBuzz(...x),
  NotificationFeedbackType: { Success: "success" },
}));
jest.mock("expo-crypto", () => ({
  randomUUID: () => require("node:crypto").randomUUID(),
}));
jest.mock("expo-secure-store", () => ({}));
const mockAsk = jest.fn();
jest.mock("../src/ask", () => ({ ask: (...x) => mockAsk(...x) }));
const { Discover, useDiscover } = require("../src/Discover");
const { RequestProvider } = require("../src/images");
const { askingList, chatList } = require("../src/lists");
const { Match } = require("../src/Match");
const { expected, findMatches, forgetMatches } = require("../src/matches");
const { watcher } = require("../src/liveNotices");

const h = React.createElement;
const ari = { ID: "ari", Name: "Ari", Tags: {} };
const others = (n) => Array.from({ length: n }, (_, i) => "Fan" + i);
let edges, people, limit, used, sent, screen, cache, talk, now;
// What the real gateway answers, as far as swiping goes.
const gateway = (me) => async (path, method, body) => {
  const said = (a, b) => edges.get(a + ">" + b) === "connect";
  const see = (ID) => ({
    ID,
    Name: ID[0].toUpperCase() + ID.slice(1),
    Handle: ID,
    Tags: {},
    Shared: ID === "tala" || me === "tala" ? ["Mitski", "Aurora"] : [],
    Relation: said(me, ID)
      ? said(ID, me)
        ? "friends"
        : "sent"
      : said(ID, me)
        ? "incoming"
        : "new",
  });
  const all = [...people, "ari"].filter((x) => x !== me);
  if (path === "/undos") return { Left: 2 };
  if (path === "/requests")
    return all.map(see).filter((p) => p.Relation === "incoming");
  if (path === "/chats")
    return all
      .map(see)
      .filter((p) => p.Relation === "friends")
      .map((Person) => ({ Person, Unread: 0 }));
  if (path === "/action") {
    if (++used > limit)
      throw Object.assign(Error("Too many requests"), { status: 429 });
    sent.push(body.Kind + " " + body.Peer);
    edges.set(me + ">" + body.Peer, body.Kind);
    return true;
  }
  return {
    People: all.filter((x) => !edges.has(me + ">" + x)).map(see),
    Next: "",
  };
};
function Phone({ request }) {
  const asking = useQuery(askingList(request));
  const deck = useDiscover(request, undefined, asking.data, true);
  const chats = useQuery(chatList(request));
  React.useEffect(
    () => findMatches((chats.data ?? []).map((t) => t.Person)),
    [chats.data],
  );
  return h(
    React.Fragment,
    null,
    h(Discover, { deck, tasted: true, open() {}, addTaste() {} }),
    h(Match, { me: ari, talk }),
  );
}
async function open() {
  const request = gateway("ari");
  screen = render(
    h(
      QueryClientProvider,
      { client: cache },
      h(RequestProvider, { value: request }, h(Phone, { request })),
    ),
  );
  // Requests and chats have loaded.
  await act(async () => {});
}
const front = (name) =>
  waitFor(() =>
    expect(
      screen.getByLabelText(new RegExp("^Open profile for " + name + "(,|$)"), {
        includeHiddenElements: false,
      }),
    ).toBeTruthy(),
  );
async function press(label) {
  now += 1000;
  await act(async () => fireEvent.press(screen.getByLabelText(label)));
}
beforeEach(() => {
  now = 1e12;
  jest.spyOn(Date, "now").mockImplementation(() => now);
  cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  edges = new Map();
  people = ["tala", "fan"];
  limit = Infinity;
  used = 0;
  sent = [];
  talk = jest.fn();
  mockAsk.mockClear();
  mockBuzz.mockClear();
});
afterEach(() => {
  screen?.unmount();
  screen = undefined;
  act(() => forgetMatches());
  cache.clear();
  Date.now.mockRestore();
  jest.useRealTimers();
});

test("accepting someone shows the match, and Message opens their chat", async () => {
  edges.set("tala>ari", "connect");
  await open();
  await front("Tala");
  await press("Accept");
  await screen.findByText("It’s a match");
  screen.getByText("Tala");
  expect(mockBuzz).toHaveBeenCalledTimes(1);
  now += 1000;
  await act(async () => fireEvent.press(screen.getByLabelText("Message")));
  expect(talk.mock.calls[0][0].ID).toBe("tala");
  expect(screen.queryByText("It’s a match")).toBeNull();
});
test("a like that crossed theirs is a match too, and is told once", async () => {
  await open();
  await front("Tala");
  // Tala says yes while Ari still sees a stranger.
  edges.set("tala>ari", "connect");
  await press("Connect");
  await screen.findByText("It’s a match");
  // So the banner for the same news stays away.
  expect(expected("tala")).toBe(true);
  // A tap meant for the next card does not close it unseen.
  await act(async () => fireEvent.press(screen.getByText("Keep swiping")));
  screen.getByText("It’s a match");
  now += 1000;
  await act(async () => fireEvent.press(screen.getByText("Keep swiping")));
  expect(screen.queryByText("It’s a match")).toBeNull();
  await act(async () => cache.invalidateQueries({ queryKey: ["chats"] }));
  expect(screen.queryByText("It’s a match")).toBeNull();
  await front("Fan");
});
test("a like or a pass on its own is no match", async () => {
  await open();
  await front("Tala");
  await press("Connect");
  await front("Fan");
  await press("Pass");
  expect(sent).toEqual(["connect tala", "pass fan"]);
  expect(screen.queryByText("It’s a match")).toBeNull();
});
test("the one who asked first gets a notice", async () => {
  const shown = [];
  const watch = watcher((about) => shown.push(about));
  const mine = gateway("ari");
  edges.set("ari>tala", "connect");
  watch.asking(await mine("/requests"));
  watch.chats(await mine("/chats"));
  await gateway("tala")("/action", "POST", { Peer: "ari", Kind: "connect" });
  watch.chats(await mine("/chats"));
  expect(shown).toEqual([
    {
      kind: "friends",
      peer: "tala",
      title: "Tala",
      body: "It’s a match! You both like Mitski and Aurora.",
    },
  ]);
  // Ari did not just swipe, so nothing holds the banner back.
  expect(expected("tala")).toBe(false);
});
test("fast swipes past the gateway's limit all arrive, in order", async () => {
  jest.useFakeTimers({ doNotFake: ["Date"] });
  people = others(40);
  limit = 25;
  await open();
  for (const name of people) {
    await front(name);
    await press("Pass");
  }
  expect(sent).toHaveLength(25);
  // The next minute begins.
  used = 0;
  await act(async () => jest.advanceTimersByTimeAsync(6000));
  used = 0;
  await act(async () => jest.advanceTimersByTimeAsync(6000));
  expect(sent).toEqual(people.map((x) => "pass " + x));
  expect(mockAsk).not.toHaveBeenCalled();
});
