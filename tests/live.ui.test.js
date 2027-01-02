const React = require("react");
const { act, cleanup, render } = require("@testing-library/react-native");
const { AppState, Text } = require("react-native");
const { QueryClient, QueryClientProvider } = require("@tanstack/react-query");
jest.mock("../src/auth", () => ({
  base: "https://social.test",
  expired: Error("expired"),
}));
jest.mock("../src/room", () => ({ refreshChat: jest.fn() }));
const { refreshChat } = require("../src/room");
const { useLive } = require("../src/live");

const h = React.createElement;
let sockets, state, screen, cache, answer, original;
class Socket {
  readyState = 0;
  constructor(url) {
    this.url = url;
    sockets.push(this);
  }
  open() {
    this.readyState = 1;
    this.onopen();
  }
  say(x) {
    this.onmessage({ data: JSON.stringify(x) });
  }
  close() {
    this.closed = true;
    this.readyState = 3;
    this.onclose?.();
  }
}
const session = { get: async () => "token" };
const request = jest.fn(() => answer());
const wait = (ms) => act(async () => jest.advanceTimersByTimeAsync(ms));
const friends = () => screen.getByTestId("f").props.children;
const turn = async (to) => {
  AppState.currentState = to;
  await act(async () => state(to));
};
function Page() {
  const x = useLive(session, request, "me", () => {});
  return h(Text, { testID: "f" }, x === undefined ? "?" : JSON.stringify(x));
}
beforeEach(async () => {
  jest.useFakeTimers();
  sockets = [];
  answer = () => new Promise(() => {});
  request.mockClear();
  refreshChat.mockClear();
  original = global.WebSocket;
  global.WebSocket = Socket;
  AppState.currentState = "active";
  jest.spyOn(AppState, "addEventListener").mockImplementation((_, fn) => {
    state = fn;
    return { remove() {} };
  });
  cache = new QueryClient();
  screen = render(h(QueryClientProvider, { client: cache }, h(Page)));
  await wait(0);
});
afterEach(() => {
  cleanup();
  cache.clear();
  global.WebSocket = original;
  jest.restoreAllMocks();
  jest.useRealTimers();
});

test("statuses change the moment they arrive, without asking the gateway", async () => {
  expect(sockets[0].url).toBe("wss://social.test/live?friends=1");
  expect(friends()).toBe("?");
  act(() => sockets[0].open());
  act(() => sockets[0].say({ Online: { ana: true, ben: false } }));
  expect(friends()).toBe('{"ana":true,"ben":false}');
  act(() => sockets[0].say({ Online: { ben: true } }));
  expect(friends()).toBe('{"ana":true,"ben":true}');
  expect(refreshChat).not.toHaveBeenCalled();
  expect(request).not.toHaveBeenCalled();
  act(() => sockets[0].say("sync"));
  expect(refreshChat).toHaveBeenCalledTimes(1);
});

test("leaving closes the connection, and a glance at a notification does not", async () => {
  act(() => sockets[0].open());
  act(() => sockets[0].say({ Online: { ana: true, ben: true } }));
  await turn("inactive");
  await turn("active");
  expect(sockets).toHaveLength(1);
  expect(sockets[0].closed).toBeUndefined();
  await turn("background");
  expect(sockets[0].closed).toBe(true);
  await wait(60000);
  await turn("active");
  await wait(0);
  expect(sockets).toHaveLength(2);
  act(() => sockets[1].open());
  // A new connection starts over, so nobody from before lingers.
  act(() => sockets[1].say({ Online: { ben: false } }));
  expect(friends()).toBe('{"ben":false}');
});

test("a lost connection stops vouching for anyone after a while", async () => {
  answer = () => Promise.reject(Error("offline"));
  act(() => sockets[0].open());
  act(() => sockets[0].say({ Online: { ana: true } }));
  act(() => sockets[0].close());
  await wait(900);
  expect(friends()).toBe('{"ana":true}');
  await wait(1200);
  act(() => sockets[1].open());
  act(() => sockets[1].say({ Online: { ana: true } }));
  await wait(20000);
  expect(friends()).toBe('{"ana":true}');
  act(() => sockets[1].close());
  await wait(30000);
  expect(friends()).toBe("null");
});

test("phones without a live connection hear it from /changes", async () => {
  const replies = [
    { Mark: "1", Friends: "a", Online: { ana: false } },
    { Mark: "1", Friends: "b", Online: { ana: true } },
  ];
  answer = () =>
    replies.length ? Promise.resolve(replies.shift()) : new Promise(() => {});
  await wait(2000);
  expect(friends()).toBe('{"ana":false}');
  await wait(100);
  expect(friends()).toBe('{"ana":true}');
  await wait(100);
  expect(
    request.mock.calls.map(([path]) => path.replace(/&app=\w+$/, "")),
  ).toEqual([
    "/changes?seen=&friends=",
    "/changes?seen=1&friends=a",
    "/changes?seen=1&friends=b",
  ]);
  expect(refreshChat).not.toHaveBeenCalled();
});

test("without a live connection, leaving and returning are just as quick", async () => {
  // Refused outright, so there is nothing to wait for.
  act(() => sockets[0].close());
  await wait(0);
  const asked = () => request.mock.calls.map(([path]) => path.split("?")[0]);
  expect(asked()).toEqual(["/changes"]);
  await turn("background");
  expect(asked()).toEqual(["/changes", "/away"]);
  expect(request.mock.calls[0][3].aborted).toBe(true);
  const app = (i) => request.mock.calls[i][0].match(/app=(\w+)/)[1];
  expect(app(1)).toBe(app(0));
  await wait(60000);
  expect(asked()).toHaveLength(2);
  await turn("active");
  await wait(0);
  expect(asked()).toEqual(["/changes", "/away", "/changes"]);
  // A connection that does open takes over.
  act(() => sockets.at(-1).open());
  expect(request.mock.calls[2][3].aborted).toBe(true);
  await wait(6000);
  await turn("background");
  expect(asked()).toHaveLength(3);
});
