const React = require("react");
const {
  render,
  act,
  fireEvent,
  cleanup,
} = require("@testing-library/react-native");
const { QueryClient, QueryClientProvider } = require("@tanstack/react-query");
jest.mock("react-native-reanimated", () => require("./motion"));
jest.mock(
  "lucide-react-native",
  () => new Proxy({}, { get: () => () => null }),
);
const { Browse } = require("../src/listening/Browse");

const song = (n) => ({
  ID: "video00000" + n,
  Type: "song",
  Title: "Song " + n,
  Artists: [{ ID: "a", Name: "Band" }],
  Album: null,
  Artwork: "",
  Duration: 100,
  Playable: true,
  Version: "",
});
let cache, screen;
afterEach(() => {
  cleanup();
  cache.clear();
});
async function open(previewAdd, choose) {
  cache = new QueryClient({ defaultOptions: { queries: { gcTime: 0 } } });
  screen = await render(
    <QueryClientProvider client={cache}>
      <Browse
        request={async () => ({ Items: [1, 2, 3].map(song), More: false })}
        title="Add music"
        previewAdd={previewAdd}
        choose={choose}
        back={() => {}}
      />
    </QueryClientProvider>,
  );
  await act(async () =>
    fireEvent.changeText(screen.getByLabelText("Search music"), "song"),
  );
  await screen.findByLabelText(/^Add, Song 3/);
}
const tap = (n) =>
  act(
    async () =>
      void fireEvent.press(screen.getByLabelText(RegExp("Song " + n))),
  );

test("songs tapped one after another are all added", async () => {
  const asked = [];
  await open(true, (what) => {
    asked.push(what.Track);
    return new Promise(() => {});
  });
  for (const n of [1, 2, 2, 3]) await tap(n);
  expect(asked).toEqual([1, 2, 3].map((n) => song(n).ID));
  expect(screen.getAllByLabelText(/^Added, /)).toHaveLength(3);
});
test("only one song opens a room", async () => {
  const asked = [];
  await open(false, (what) => {
    asked.push(what.Track);
    return new Promise(() => {});
  });
  await tap(1);
  await tap(2);
  expect(asked).toEqual([song(1).ID]);
});

test("queue edits show before the server answers", () => {
  const { previewRoom } = require("../src/listening/preview");
  const room = {
    Host: "me",
    Current: "a",
    Status: "playing",
    Position: 0,
    At: 0,
    Queue: ["a", "b", "c"].map((ID) => ({ ID, Track: song(1) })),
  };
  const after = (order) =>
    previewRoom(room, order, 0, "n", [])
      .Queue.map((e) => e.ID)
      .join("");
  expect(after({ Command: "move", Entry: "c", To: 1 })).toBe("acb");
  expect(after({ Command: "move", Entry: "a", To: 2 })).toBe("bca");
  expect(after({ Command: "move", Entry: "c", To: 3 })).toBe("abc");
  expect(after({ Command: "remove", Entry: "b" })).toBe("ac");
  expect(after({ Command: "remove", Entry: "a" })).toBe("abc");
});
