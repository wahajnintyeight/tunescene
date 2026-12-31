const React = require("react");
const { AppState, Linking } = require("react-native");
const { render, act, cleanup } = require("@testing-library/react-native");
const mockInject = jest.fn();
let mockProps;
jest.mock("react-native-webview", () => {
  const React = require("react");
  return {
    WebView: React.forwardRef((props, ref) => {
      mockProps = props;
      React.useImperativeHandle(ref, () => ({ injectJavaScript: mockInject }));
      return null;
    }),
  };
});
const { Player } = require("../src/listening/Player");
const { hear, html, inside, page } = require("../src/listening/page");

let change, at, screen, seen, props;
const video = "abcdefghijk";
const base = () => ({
  video,
  entry: "one",
  playing: true,
  position: "0:0",
  target: () => at,
  onEnded: (e) => seen.push("ended " + e),
  onTrouble: (t) => t && seen.push("trouble " + t.code),
  onHeld: (h) => seen.push("held " + h),
});
const say = (message, url = page) =>
  act(async () =>
    mockProps.onMessage({
      nativeEvent: { url, data: JSON.stringify(message) },
    }),
  );
// What the page was told since the last look, such as "seek 42".
function told() {
  const list = mockInject.mock.calls.map(([s]) => {
    const [name, id, at] = JSON.parse(
      "[" + s.match(/^window\.room\((.*)\);true;$/)[1] + "]",
    );
    return [name, id, at || ""].filter(Boolean).join(" ");
  });
  mockInject.mockClear();
  return list;
}
const set = (next) =>
  act(async () => {
    props = { ...props, ...next };
    screen.rerender(<Player {...props} />);
  });
const wait = (ms) => act(async () => jest.advanceTimersByTime(ms));
beforeEach(async () => {
  jest.useFakeTimers();
  jest.spyOn(AppState, "addEventListener").mockImplementation((_, f) => {
    change = f;
    return { remove() {} };
  });
  seen = [];
  at = 42;
  props = base();
  screen = render(<Player {...props} />);
  await act(async () => {});
  mockInject.mockClear();
});
afterEach(() => {
  cleanup();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

test("starts where the room is once ready, and never before", async () => {
  await set({ position: "1:0" });
  expect(told()).toEqual([]);
  await say({ type: "ready" });
  expect(told()).toEqual(["seek 42", "play"]);
  expect(mockProps.source.html).toContain("start: 42");
});
test("a room paused while the page loaded does not start", async () => {
  await set({ playing: false, position: "2:42" });
  await say({ type: "ready" });
  expect(told()).toEqual(["cue abcdefghijk 42"]);
});
test("corrects drift over a second, with a rest between, never while buffering", async () => {
  await say({ type: "ready" });
  told();
  const time = (t, state = 1) => say({ type: "time", at: t, state });
  await time(30);
  expect(told()).toEqual([]);
  await wait(3500);
  await time(41.5);
  expect(told()).toEqual([]);
  await time(30, 3);
  expect(told()).toEqual([]);
  await time(30);
  expect(told()).toEqual(["seek 42"]);
  await time(30);
  expect(told()).toEqual([]);
});
test("the host pausing, moving and changing song all reach the player", async () => {
  await say({ type: "ready" });
  told();
  at = 50;
  await set({ playing: false, position: "2:50" });
  expect(told()).toEqual(["pause", "seek 50"]);
  at = 10;
  await set({ position: "3:10" });
  expect(told()).toEqual(["pause", "seek 10"]);
  at = 3;
  const page = mockProps.source;
  await set({
    entry: "two",
    video: "zzzzzzzzzzz",
    playing: true,
    position: "4:0",
  });
  expect(told()).toEqual(["load zzzzzzzzzzz 3"]);
  // The same song queued twice in a row still starts again.
  await set({ entry: "three", position: "5:0" });
  expect(told()).toEqual(["load zzzzzzzzzzz 3"]);
  expect(mockProps.source).toBe(page);
});
test("a pause in the player stays on this phone, and play catches up", async () => {
  await say({ type: "ready" });
  await say({ type: "state", state: 1, at: 42 });
  told();
  await say({ type: "state", state: 2, at: 43 });
  expect(seen).toEqual(["held paused"]);
  await wait(9000);
  await say({ type: "time", state: 2, at: 43 });
  expect(told()).toEqual([]);
  at = 60;
  await say({ type: "state", state: 1, at: 43 });
  expect(told()).toEqual(["seek 60"]);
  expect(seen).toEqual(["held paused", "held "]);
});
test("asks for a tap when the phone will not start by itself", async () => {
  await say({ type: "ready" });
  await say({ type: "time", state: 5, at: 0 });
  expect(seen).toEqual([]);
  await wait(4500);
  await say({ type: "time", state: 5, at: 0 });
  expect(seen).toEqual(["held tap"]);
});
test("touches never reach the player, except to start a blocked phone", async () => {
  const touch = () => screen.getByTestId("player-frame").props.pointerEvents;
  await say({ type: "ready" });
  expect(touch()).toBe("none");
  await say({ type: "blocked" });
  expect(seen).toEqual(["held tap"]);
  expect(touch()).toBe("auto");
  // Once it plays, the player is out of reach again.
  await say({ type: "state", state: 1, at: 42 });
  expect(touch()).toBe("none");
});
test("stops out of sight and returns to where the room is", async () => {
  await say({ type: "ready" });
  told();
  await act(async () => change("background"));
  expect(told()).toEqual(["pause"]);
  await say({ type: "state", state: 2, at: 42 });
  expect(seen).toEqual([]);
  at = 90;
  await act(async () => change("active"));
  expect(told()).toEqual(["seek 90", "play"]);
  // The room moved to another song meanwhile.
  await act(async () => change("background"));
  await set({ entry: "two", position: "9:0" });
  told();
  await act(async () => change("active"));
  expect(told()).toEqual(["load abcdefghijk 90"]);
});
test("says which song ended and what went wrong", async () => {
  await say({ type: "ready" });
  await say({ type: "state", state: 0, at: 100 });
  await say({ type: "error", code: 150 });
  expect(seen).toEqual(["ended one", "trouble 150"]);
});
test("listens only to its own page and to messages it knows", async () => {
  await say({ type: "error", code: 5 }, "https://com.tunescene.evil.example/");
  await say({ type: "error", code: 5 }, "https://com.tunescene.evil.example");
  expect(seen).toEqual([]);
  // The two forms phones use for it.
  await say({ type: "error", code: 5 }, "https://com.tunescene");
  await say({ type: "error", code: 5 }, "https://com.tunescene/");
  expect(seen).toEqual(["trouble 5", "trouble 5"]);
  for (const s of [
    "",
    "null",
    "[]",
    '{"type":"error","code":"5"}',
    '{"type":"state"}',
    '{"type":"other"}',
  ])
    expect(hear(s)).toBeUndefined();
  expect(() => html('";alert(1)//', 0, true)).toThrow();
});
test("links leave for the browser instead of replacing the player", () => {
  const open = jest.spyOn(Linking, "openURL").mockResolvedValue(true);
  const ask = (url, isTopFrame = true) =>
    mockProps.onShouldStartLoadWithRequest({ url, isTopFrame });
  expect(ask("https://www.youtube.com/watch?v=" + video)).toBe(false);
  expect(open).toHaveBeenCalledTimes(1);
  expect(ask("intent://something")).toBe(false);
  expect(open).toHaveBeenCalledTimes(1);
  expect(ask("https://www.youtube.com/embed/" + video, false)).toBe(true);
  expect(inside(page)).toBe(true);
});
