const React = require("react");
const { AppState } = require("react-native");
const {
  renderHook,
  act,
  waitFor,
  cleanup,
} = require("@testing-library/react-native");
const { QueryClient, QueryClientProvider } = require("@tanstack/react-query");
let mockID = 0;
jest.mock("expo-crypto", () => ({ randomUUID: () => "nonce" + ++mockID }));
const { useListening } = require("../src/listening/state");

const failed = (status) => Object.assign(Error("no"), { status });
const track = { ID: "abcdefghijk", Title: "Song", Duration: 100 };
let room, sent, script, cache, change;
// The server's clock is 5 s ahead of this phone.
const server = () => Date.now() + 5000;
async function request(path, method = "GET", body) {
  sent.push({ path, method, body });
  const step = method === "GET" ? undefined : script.shift();
  if (step) {
    const out = step(body);
    if (out instanceof Error) throw out;
  }
  if (room instanceof Error) throw room;
  return { ...room, Now: server() };
}
function start(shown = true) {
  cache = new QueryClient({ defaultOptions: { queries: { gcTime: 0 } } });
  return renderHook(({ shown }) => useListening(request, "me", "room", shown), {
    initialProps: { shown },
    wrapper: ({ children }) =>
      React.createElement(QueryClientProvider, { client: cache }, children),
  });
}
beforeEach(() => {
  sent = [];
  script = [];
  jest.spyOn(AppState, "addEventListener").mockImplementation((_, f) => {
    change = f;
    return { remove() {} };
  });
  room = {
    ID: "room",
    Host: "me",
    Members: [
      { Person: { ID: "me" }, State: "here" },
      { Person: { ID: "you" }, State: "invited" },
    ],
    Queue: [{ ID: "one", By: "me", Track: track }],
    Current: "one",
    Status: "playing",
    Position: 10,
    At: server() - 20000,
    Version: 4,
  };
});
afterEach(() => {
  cleanup();
  cache.clear();
  jest.restoreAllMocks();
});
const posts = () => sent.filter((s) => s.path.endsWith("/commands"));
async function ready(shown) {
  const { result, rerender } = await start(shown);
  await waitFor(() => expect(result.current.room).toBeTruthy());
  return { result, rerender };
}

test("lands where the music is, on the server's clock", async () => {
  const { result } = await ready();
  expect(Math.abs(result.current.target() - 30)).toBeLessThan(0.5);
  expect(result.current.hosting && result.current.joined).toBe(true);
});
test("a lost reply is asked for again with the same nonce", async () => {
  const { result } = await ready();
  script = [() => Error("network")];
  await act(() => result.current.command({ Command: "pause" }));
  expect(posts()).toHaveLength(2);
  expect(posts()[1].body.Nonce).toBe(posts()[0].body.Nonce);
});
test("a room that moved on is read again before pausing, but never skipped twice", async () => {
  const { result } = await ready();
  const moved = () => {
    room = { ...room, Version: 7 };
    return failed(409);
  };
  script = [moved];
  await act(() => result.current.command({ Command: "pause" }));
  expect(posts().map((p) => p.body.Version)).toEqual([4, 7]);
  sent = [];
  script = [moved];
  let error;
  await act(() =>
    result.current.command({ Command: "next" }).catch((e) => (error = e)),
  );
  expect(error.status).toBe(409);
  expect(posts()).toHaveLength(1);
});
test("someone who stopped being host does not insist", async () => {
  const { result } = await ready();
  script = [
    () => {
      room = { ...room, Host: "you", Version: 5 };
      return failed(409);
    },
  ];
  await act(() => result.current.command({ Command: "pause" }).catch(() => {}));
  expect(posts()).toHaveLength(1);
  await waitFor(() => expect(result.current.hosting).toBe(false));
});
test("commands wait for each other and use the version before them", async () => {
  const { result } = await ready();
  const step = () => {
    room = { ...room, Version: room.Version + 1 };
  };
  script = [step, step];
  await act(() =>
    Promise.all([
      result.current.command({ Command: "pause" }),
      result.current.command({ Command: "play" }),
    ]),
  );
  expect(posts().map((p) => p.body.Version)).toEqual([4, 5]);
  await waitFor(() => expect(result.current.busy).toBe(false));
});
test("an older reply does not undo a newer one", async () => {
  const { result } = await ready();
  room = { ...room, Version: 2, Status: "paused" };
  await act(() => result.current.refetch());
  expect(result.current.room.Version).toBe(4);
});
test("a closed room stops asking; a lost connection keeps the music going", async () => {
  const { result } = await ready();
  const open = room;
  room = Error("network");
  await act(() => result.current.refetch());
  await waitFor(() => expect(result.current.offline).toBe(true));
  expect(result.current.target()).toBeGreaterThan(29);
  room = open;
  await act(() => result.current.refetch());
  await waitFor(() => expect(result.current.offline).toBe(false));
  room = failed(404);
  await act(() => result.current.refetch());
  await waitFor(() => expect(result.current.closed).toBe(true));
});
test("stops asking in the background and asks at once on return", async () => {
  const { result } = await ready();
  await act(async () => change("background"));
  const before = sent.length;
  await act(() => new Promise((r) => setTimeout(r, 2500)));
  expect(sent.length).toBe(before);
  await act(async () => change("active"));
  await waitFor(() => expect(sent.length).toBeGreaterThan(before));
  expect(result.current.room).toBeTruthy();
});
