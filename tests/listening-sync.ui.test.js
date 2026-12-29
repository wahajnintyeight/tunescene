const {
  clockOffset,
  targetPosition,
  drift,
  shouldSeek,
  acceptRoom,
} = require("../src/listening/sync");

test("uses the shortest valid round trip to estimate server offset", () => {
  expect(
    clockOffset([
      { sent: 1000, received: 1400, now: 1700 },
      { sent: 2000, received: 2100, now: 2550 },
      { sent: 10, received: 0, now: 9 },
    ]),
  ).toBe(500);
});
test("late join follows the server clock and clamps to duration", () => {
  const room = { Position: 10, At: 5000, Status: "playing", Version: 1 };
  expect(targetPosition(room, 9000, 1000, 30)).toBe(15);
  expect(targetPosition(room, 90000, 1000, 30)).toBe(30);
  expect(targetPosition({ ...room, Status: "paused" }, 9000, 1000)).toBe(10);
});
test("seeks only for meaningful drift, after cooldown and outside buffering", () => {
  expect(drift(12, 10)).toBe(2);
  expect(shouldSeek(1, 5000, 0, false)).toBe(false);
  expect(shouldSeek(2, 5000, 2500, false)).toBe(false);
  expect(shouldSeek(2, 5000, 0, true)).toBe(false);
  expect(shouldSeek(-2, 5000, 0, false)).toBe(true);
});
test("ignores an older room response", () => {
  const held = { Version: 3 };
  expect(acceptRoom(held, { Version: 2 })).toBe(held);
  expect(acceptRoom(held, { Version: 4 }).Version).toBe(4);
});
