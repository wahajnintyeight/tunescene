const React = require("react");
const { render, fireEvent, cleanup } = require("@testing-library/react-native");
jest.mock("react-native-reanimated", () => require("./motion"));
jest.mock("expo-secure-store", () => ({}));
jest.mock("react-native-gesture-handler", () => ({
  GestureDetector: ({ children }) => children,
  usePanGesture: () => ({}),
}));
jest.mock("expo-haptics", () => ({ selectionAsync: async () => {} }));
jest.mock("expo-crypto", () => ({
  randomUUID: () => require("node:crypto").randomUUID(),
}));
jest.mock(
  "lucide-react-native",
  () => new Proxy({}, { get: () => () => null }),
);
jest.mock("../src/FindByUsername", () => ({ FindByUsername: () => null }));
const { QueryClient, QueryClientProvider } = require("@tanstack/react-query");
const {
  AllFriends,
  ChatsHeading,
  FriendRequests,
  FriendStrip,
  byPresence,
} = require("../src/Friends");
const h = React.createElement;
const person = (Name, Relation = "friends") => ({
  ID: Name.toLowerCase(),
  Name,
  Handle: Name.toLowerCase(),
  Relation,
  Tags: {},
});
const friend = (Name, Online) => ({
  Person: person(Name),
  Last: null,
  Unread: 0,
  Online,
});
let cache;
const show = (x) => {
  cache = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(h(QueryClientProvider, { client: cache }, x));
};
afterEach(() => {
  cleanup();
  cache.clear();
});

test("online friends come first, as faces only", () => {
  const talks = [friend("Ana", false), friend("Ben", true), friend("Cy", true)];
  expect(byPresence(talks).map((t) => t.Person.Name)).toEqual([
    "Ben",
    "Cy",
    "Ana",
  ]);
  const talk = jest.fn();
  const screen = show(h(FriendStrip, { talks, talk, warm() {} }));
  expect(screen.queryByText(/Ana|Online|Offline/)).toBeNull();
  screen.getByLabelText("Message Ana, Offline");
  fireEvent.press(screen.getByLabelText("Message Ben, Online"));
  expect(talk).toHaveBeenCalledWith(talks[1].Person);
});

test("an older gateway leaves the status out instead of guessing", () => {
  const talks = [friend("Ana"), friend("Ben")];
  const screen = show(h(FriendStrip, { talks, talk() {}, warm() {} }));
  screen.getByLabelText("Message Ana");
  expect(screen.queryByLabelText(/Offline|Online/)).toBeNull();
});

test("the full list opens profiles and starts chats", () => {
  const open = jest.fn(),
    talk = jest.fn();
  const talks = [friend("Ana", false), friend("Ben", true)];
  talks[0].Person.Shared = ["Mitski"];
  const screen = show(
    h(AllFriends, { talks, open, talk, refresh() {}, back() {} }),
  );
  fireEvent.press(screen.getByLabelText("Ben · @ben · Online"));
  expect(open).toHaveBeenCalledWith(talks[1].Person);
  fireEvent.press(screen.getByLabelText("Message Ana"));
  expect(talk).toHaveBeenCalledWith(talks[0].Person);
  screen.getByText("You both like Mitski");
});

test("requests are mentioned only when there are some", () => {
  const open = jest.fn();
  const screen = show(h(ChatsHeading, { requests: 2, open }));
  fireEvent.press(screen.getByLabelText("Friend requests, 2 new"));
  expect(open).toHaveBeenCalledTimes(1);
  screen.unmount();
  const quiet = show(h(ChatsHeading, { requests: 0, open }));
  expect(quiet.queryByText("Requests")).toBeNull();
});

const requests = (request, more = {}) =>
  h(FriendRequests, {
    request,
    me: person("Me"),
    busy: false,
    answer() {},
    open() {},
    talk() {},
    back() {},
    ...more,
  });
test("sent requests are found past pages of friends", async () => {
  const answer = jest.fn();
  const request = jest.fn(async (path) =>
    path === "/requests"
      ? [person("Ana", "incoming")]
      : path.endsWith("after=")
        ? { People: [person("Ben")], Next: "ben" }
        : { People: [person("Cy", "sent")], Next: "" },
  );
  const screen = show(requests(request, { answer }));
  await screen.findByLabelText("Cy · Request sent");
  expect(screen.queryByText("Ben")).toBeNull();
  fireEvent.press(screen.getByLabelText("Accept Ana"));
  fireEvent.press(screen.getByLabelText("Decline Ana"));
  expect(answer.mock.calls.map(([p, kind]) => [p.ID, kind])).toEqual([
    ["ana", "connect"],
    ["ana", "pass"],
  ]);
});
test("a failed page offers a retry and does not ask again by itself", async () => {
  const request = jest.fn(async (path) => {
    if (path === "/requests") return [];
    if (path.endsWith("after=")) return { People: [], Next: "x" };
    throw Error("offline");
  });
  const screen = show(requests(request));
  await screen.findByText("Retry loading");
  await new Promise((done) => setTimeout(done, 100));
  expect(request).toHaveBeenCalledTimes(3);
});
