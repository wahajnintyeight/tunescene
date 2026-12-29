const React = require("react");
const { render, act, cleanup } = require("@testing-library/react-native");
jest.mock("react-native-reanimated", () => require("./motion"));
let mockHear, mockDid;
jest.mock("expo-audio", () => ({
  setAudioModeAsync: async (m) => void mockDid.push(["mode", m]),
  createAudioPlayer: () => ({
    addListener: (_, f) => {
      mockHear = f;
      return { remove() {} };
    },
    replace: (s) => mockDid.push(["load", s.uri]),
    play: () => mockDid.push(["play"]),
    pause: () => mockDid.push(["pause"]),
    seekTo: async (n) => void mockDid.push(["seek", n]),
    setActiveForLockScreen: (on, m) => mockDid.push(["lock", m.title]),
    clearLockScreenControls: () => mockDid.push(["unlock"]),
    remove: () => mockDid.push(["remove"]),
  }),
}));
const { Sound } = require("../src/listening/Sound");
const { stream, soundOnly } = require("../src/listening/api");
const { due } = require("../src/listening/passing");
const { barAt, kickAt } = require("../src/listening/groove");
const track = {
  ID: "audius:NkQx",
  Title: "Glow",
  Artists: [{ ID: "u", Name: "ellerie" }],
  Artwork: "",
};
let props, screen, seen, at;
const did = () => {
  const list = mockDid.filter((x) => x[0] !== "mode").map((x) => x.join(" "));
  mockDid.length = 0;
  return list;
};
const status = (s) =>
  act(async () =>
    mockHear({
      isLoaded: true,
      isBuffering: false,
      playing: true,
      currentTime: at,
      didJustFinish: false,
      error: null,
      ...s,
    }),
  );
const set = (next) =>
  act(async () => {
    props = { ...props, ...next };
    screen.rerender(<Sound {...props} />);
  });
const wait = (ms) => act(async () => jest.advanceTimersByTime(ms));
beforeEach(async () => {
  jest.useFakeTimers();
  mockDid = [];
  seen = [];
  at = 42;
  props = {
    track,
    entry: "one",
    playing: true,
    position: "1:0",
    target: () => at,
    nudge: 0,
    onEnded: (e) => seen.push("ended " + e),
    onTrouble: (t) => t && seen.push("trouble"),
    onHeld: (h) => seen.push("held " + h),
    onBeat: () => {},
  };
  screen = render(<Sound {...props} />);
  await act(async () => {});
});
afterEach(() => {
  cleanup();
  jest.useRealTimers();
});

test("loads from Audius, joins where the room is, and may play when hidden", async () => {
  expect(mockDid.find((x) => x[0] === "mode")[1]).toMatchObject({
    shouldPlayInBackground: true,
  });
  expect(did()).toEqual([
    "load https://api.audius.co/v1/tracks/NkQx/stream?app_name=Tunescene",
    "lock Glow",
    "play",
  ]);
  await status({ isBuffering: true, currentTime: 0 });
  expect(did()).toEqual([]);
  await status({ currentTime: 0 });
  expect(did()).toEqual(["seek 42"]);
});
test("keeps to the room’s clock without fussing", async () => {
  await status({});
  did();
  await status({ currentTime: 30 });
  expect(did()).toEqual([]);
  await wait(3500);
  await status({ currentTime: 41.4 });
  expect(did()).toEqual([]);
  await status({ currentTime: 30 });
  expect(did()).toEqual(["seek 42"]);
});
test("the host pausing, moving and skipping are followed", async () => {
  await status({});
  did();
  await set({ playing: false, position: "2:42" });
  expect(did()).toEqual(["pause", "seek 42"]);
  // Being paused with the room is not being paused alone.
  await status({ playing: false });
  expect(seen).toEqual([]);
  at = 10;
  await set({ playing: true, position: "3:10" });
  expect(did()).toEqual(["seek 10", "play"]);
  at = 0;
  await set({ entry: "two", track: { ...track, ID: "audius:Next" } });
  expect(did()[0]).toContain("/Next/stream");
  await status({ didJustFinish: true, playing: false });
  expect(seen).toEqual(["ended two"]);
  // Waiting for the room to move on is not a pause either.
  await wait(9000);
  await status({ playing: false });
  expect(seen).toEqual(["ended two"]);
});
test("a pause from the lock screen stays on this phone until it rejoins", async () => {
  await status({});
  await status({});
  did();
  await status({ playing: false });
  expect(seen).toEqual(["held paused"]);
  at = 60;
  await status({ currentTime: 43 });
  expect(seen).toEqual(["held paused", "held "]);
  expect(did()).toEqual(["seek 60"]);
  await status({ playing: false });
  did();
  await set({ nudge: 1 });
  expect(did()).toEqual(["seek 60", "play"]);
});
test("leaving stops the sound and clears the lock screen", () => {
  did();
  screen.unmount();
  expect(did()).toEqual(["unlock", "remove"]);
});
test("only Audius IDs become addresses", () => {
  expect(soundOnly({ ID: "video000001" })).toBe(false);
  for (const id of ["video000001", "audius:../x", "audius:a?b", "audius:"])
    expect(() => stream(id)).toThrow();
});
test("remarks show as the song passes them, not all at once", () => {
  const m = (ID, At, Entry = "one") => ({ ID, At, Entry, Body: ID, By: "" });
  const shown = new Set();
  const list = [
    m("early", 5),
    m("near", 40),
    m("later", 50),
    m("other", 40, "two"),
  ];
  const ids = (now, l = list) => due(l, "one", now, shown).map((x) => x.ID);
  expect(ids(42)).toEqual(["near"]);
  expect(ids(43)).toEqual([]);
  expect(ids(50)).toEqual(["later"]);
  // A friend slightly ahead of this phone is not made to wait.
  expect(ids(51, [...list, m("fresh", 51.6)])).toEqual(["fresh"]);
  // Going back brings them round again.
  expect(ids(2)).toEqual([]);
  expect(ids(5)).toEqual(["early"]);
});
test("the beat is the same on every phone at the same second", () => {
  expect(kickAt(0, 120)).toBe(1);
  expect(kickAt(0.5, 120)).toBe(1);
  expect(kickAt(0.45, 120)).toBeLessThan(0.05);
  for (let i = 0; i < 40; i++)
    for (let s = 0; s < 20; s += 0.13) {
      const h = barAt(s, 92, i);
      expect(h).toBeGreaterThan(0);
      expect(h).toBeLessThanOrEqual(1);
    }
});
