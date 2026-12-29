const React = require("react");
const { render, act, cleanup } = require("@testing-library/react-native");
const { QueryClient, QueryClientProvider } = require("@tanstack/react-query");
const { AppState } = require("react-native");
const { useRoom } = require("../src/room");
let sockets, room, cache, original, listener;
class Socket {
  constructor(url) {
    this.url = url;
    this.readyState = 0;
    this.sent = [];
    sockets.push(this);
  }
  open() {
    this.readyState = 1;
    this.onopen?.();
  }
  send(data) {
    this.sent.push(JSON.parse(data));
  }
  close() {
    this.readyState = 3;
    this.onclose?.();
  }
  frame(action, data) {
    this.onmessage?.({ data: JSON.stringify({ action, data }) });
  }
}
function setup(session, events = []) {
  cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  function Screen() {
    room = useRoom(session, "peer", events);
    return null;
  }
  return render(
    <QueryClientProvider client={cache}>
      <Screen />
    </QueryClientProvider>,
  );
}
beforeEach(() => {
  jest.useFakeTimers();
  AppState.currentState = "active";
  sockets = [];
  original = global.WebSocket;
  global.WebSocket = Socket;
  process.env.EXPO_PUBLIC_SOCKET = "wss://socket.example";
  jest.spyOn(AppState, "addEventListener").mockImplementation((_name, fn) => {
    listener = fn;
    return { remove() {} };
  });
});
afterEach(() => {
  cleanup();
  cache?.clear();
  global.WebSocket = original;
  delete process.env.EXPO_PUBLIC_SOCKET;
  jest.restoreAllMocks();
  jest.useRealTimers();
});
test("joins with a fresh token, backs off on refusal and closes on background", async () => {
  const get = jest.fn().mockResolvedValueOnce("one").mockResolvedValue("two");
  const screen = setup({ get });
  await act(async () => {});
  act(() => sockets[0].open());
  expect(sockets[0].sent[0]).toEqual({
    action: "joinChatRoom",
    data: { token: "one", peer: "peer" },
  });
  act(() => sockets[0].frame("chatJoinResult", { ok: false }));
  expect(sockets).toHaveLength(1);
  await act(async () => {
    jest.advanceTimersByTime(1000);
  });
  act(() => sockets[1].open());
  expect(sockets[1].sent[0].data.token).toBe("two");
  act(() => listener("background"));
  expect(sockets[1].readyState).toBe(3);
  screen.unmount();
});
test("typing is throttled, stopped and expires; changes coalesce", async () => {
  setup({ get: async () => "token" });
  await act(async () => {});
  const ws = sockets[0];
  act(() => {
    ws.open();
    ws.frame("chatJoinResult", { ok: true });
  });
  act(() => {
    room.change("a");
    room.change("ab");
  });
  expect(ws.sent.filter((x) => x.action === "chatTyping")).toHaveLength(1);
  act(() => {
    jest.advanceTimersByTime(2500);
    room.change("abc");
  });
  expect(ws.sent.filter((x) => x.action === "chatTyping")).toHaveLength(2);
  act(() => {
    jest.advanceTimersByTime(4000);
  });
  expect(ws.sent.at(-1).data.typing).toBe(false);
  act(() => ws.frame("chatTyping", { sender: "peer", typing: true }));
  expect(room.visible).toBe(true);
  act(() => jest.advanceTimersByTime(5000));
  expect(room.visible).toBe(false);
  const spy = jest.spyOn(cache, "invalidateQueries");
  act(() => {
    ws.frame("chatChanged");
    ws.frame("chatChanged");
    jest.advanceTimersByTime(250);
  });
  // One round, however many changes: messages, chats and listening rooms.
  expect(spy.mock.calls.map(([q]) => q.queryKey[0])).toEqual([
    "events",
    "chats",
    "rooms",
  ]);
});
test("typing stops when the text is emptied and before the chat closes", async () => {
  const screen = setup({ get: async () => "token" });
  await act(async () => {});
  const ws = sockets[0];
  act(() => {
    ws.open();
    ws.frame("chatJoinResult", { ok: true });
    room.change("a");
    room.change(" ");
  });
  const typed = () =>
    ws.sent.filter((x) => x.action === "chatTyping").map((x) => x.data.typing);
  expect(typed()).toEqual([true, false]);
  act(() => room.change("b"));
  screen.unmount();
  expect(typed()).toEqual([true, false, true, false]);
  expect(ws.readyState).toBe(3);
  await act(async () => jest.advanceTimersByTime(60000));
  expect(sockets).toHaveLength(1);
});
test("a message from them clears typing, and a dropped connection returns", async () => {
  const get = jest.fn(async () => "token");
  let events = [];
  cache = new QueryClient();
  function Screen() {
    room = useRoom(session, "peer", events);
    return null;
  }
  const session = { get };
  const tree = () => (
    <QueryClientProvider client={cache}>
      <Screen />
    </QueryClientProvider>
  );
  const screen = render(tree());
  await act(async () => {});
  act(() => {
    sockets[0].open();
    sockets[0].frame("chatJoinResult", { ok: true });
    sockets[0].frame("chatTyping", { sender: "someone", typing: true });
  });
  expect(room.visible).toBe(false);
  act(() => sockets[0].frame("chatTyping", { sender: "peer", typing: true }));
  expect(room.visible).toBe(true);
  events = [{ Seq: 5, Sender: "peer", Kind: "message" }];
  screen.rerender(tree());
  expect(room.visible).toBe(false);
  act(() => sockets[0].frame("chatTyping", { sender: "peer", typing: true }));
  act(() => sockets[0].close());
  expect(room.visible).toBe(false);
  await act(async () => jest.advanceTimersByTime(1000));
  expect(sockets).toHaveLength(2);
  expect(get).toHaveBeenCalledTimes(2);
});
test("empty socket URL does not connect", async () => {
  process.env.EXPO_PUBLIC_SOCKET = "";
  setup({ get: async () => "token" });
  await act(async () => {});
  expect(sockets).toHaveLength(0);
});
