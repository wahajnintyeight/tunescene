jest.mock("react-native-reanimated", () => require("./motion"));
const { due } = require("../src/listening/passing");
const { barAt, kickAt, bpm } = require("../src/listening/groove");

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
  const beat = 60 / bpm;
  expect(kickAt(0)).toBe(1);
  expect(kickAt(beat * 0.9)).toBeLessThan(0.05);
  for (let i = 0; i < 40; i++)
    for (let s = 0; s < 20; s += 0.13) {
      expect(barAt(s, i)).toBeGreaterThan(0);
      expect(barAt(s, i)).toBeLessThanOrEqual(1);
    }
});
