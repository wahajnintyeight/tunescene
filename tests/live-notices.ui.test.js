// Banners from the live lists, without push.
const React = require("react");
const { render, act, cleanup } = require("@testing-library/react-native");
const { AppState, Text } = require("react-native");
const { QueryClient, QueryClientProvider } = require("@tanstack/react-query");
jest.mock("../src/images", () => ({ keepPhotos: () => {} }));
const { watcher, useLiveNotices } = require("../src/liveNotices");

const h = React.createElement;
const person = (ID, more) => ({
  ID,
  Name: ID.toUpperCase(),
  Tags: {},
  ...more,
});
const talk = (id, seq, more, Unread = 1) => ({
  Person: person(id),
  Unread,
  Last: seq
    ? {
        Sender: id,
        Peer: "me",
        Kind: "message",
        Body: "m" + seq,
        Seq: seq,
        ...more,
      }
    : null,
});
let show;
beforeEach(() => (show = jest.fn()));
afterEach(cleanup);
const told = () => show.mock.calls.map(([a]) => [a.kind, a.peer, a.body]);

test("tells of a new message once, and not of old ones", () => {
  const w = watcher(show);
  w.chats([talk("a", 5)]);
  expect(show).not.toHaveBeenCalled();
  w.chats([talk("b", 7), talk("a", 6)]);
  w.chats([talk("b", 7), talk("a", 6)]);
  expect(told()).toEqual([
    ["message", "a", "m6"],
    ["message", "b", "m7"],
  ]);
  expect(show.mock.calls[0][0].title).toBe("A");
});
test("leaves out own, read, deleted and hidden news", () => {
  const w = watcher(show);
  w.chats([talk("a", 1)]);
  w.chats([talk("a", 2, { Sender: "me", Peer: "a" })]);
  w.chats([talk("a", 3, {}, 0)]);
  w.chats([talk("a", 4, { Deleted: true })]);
  w.chats([talk("a", 5, { Kind: "pick" })]);
  // The newest one was taken away, which uncovers one already told.
  w.chats([talk("a", 3)]);
  expect(show).not.toHaveBeenCalled();
});
test("words attachments and invitations", () => {
  const w = watcher(show);
  w.chats([talk("a", 1)]);
  w.chats([talk("a", 2, { Body: "", Attachment: { Type: "image/png" } })]);
  w.chats([talk("a", 3, { Kind: "listen", Body: "Halo" })]);
  expect(told().map((x) => x[2])).toEqual([
    "Sent a photo.",
    "Wants to listen to Halo with you.",
  ]);
});
test("tells of requests, and of acceptance only by the other person", () => {
  const w = watcher(show);
  w.asking([]);
  w.chats([]);
  w.asking([person("a", { Shared: ["Halo", "Dune", "Up"] })]);
  // Accepted here.
  w.asking([]);
  w.chats([talk("a", 0)]);
  w.chats([talk("a", 0), talk("b", 0)]);
  expect(told()).toEqual([
    ["request", "a", "Wants to connect with you. You both like Halo and Dune."],
    ["friends", "b", "Accepted your request. You can chat now."],
  ]);
});
test("an old request moving into a full list is not news", () => {
  const w = watcher(show);
  const many = Array.from({ length: 101 }, (_, i) => person("p" + i));
  w.asking(many.slice(0, 100));
  w.asking(many.slice(1));
  expect(show).not.toHaveBeenCalled();
});
test("works from the refreshed lists, and stays quiet about time away", async () => {
  let change,
    seq = 1;
  jest.spyOn(AppState, "addEventListener").mockImplementation((_, fn) => {
    change = fn;
    return { remove() {} };
  });
  const cache = new QueryClient({ defaultOptions: { queries: { gcTime: 0 } } });
  const request = async (path) => (path === "/chats" ? [talk("a", seq)] : []);
  function Member() {
    useLiveNotices(request, true, show, () => false);
    return h(Text, null, "home");
  }
  const settle = () => act(() => new Promise((done) => setTimeout(done, 20)));
  const arrive = async () => {
    seq++;
    void cache.invalidateQueries();
    await settle();
  };
  const screen = render(h(QueryClientProvider, { client: cache }, h(Member)));
  await settle();
  expect(show).not.toHaveBeenCalled();
  await arrive();
  expect(told()).toEqual([["message", "a", "m2"]]);
  change("background");
  seq++;
  await settle();
  change("active");
  await settle();
  await arrive();
  expect(show).toHaveBeenCalledTimes(1);
  await arrive();
  expect(told()[1]).toEqual(["message", "a", "m5"]);
  // A glance at the control centre is not time away.
  change("inactive");
  change("active");
  await arrive();
  expect(show).toHaveBeenCalledTimes(3);
  screen.unmount();
  await arrive();
  expect(show).toHaveBeenCalledTimes(3);
  cache.clear();
});
