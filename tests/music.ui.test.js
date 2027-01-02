const React = require("react");
const { Keyboard, Text } = require("react-native");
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
const { MusicTaste, grow } = require("../src/MusicTaste");
const { TagSection } = require("../src/People");
const { RequestProvider } = require("../src/images");
const { musicMarket, putProfile, tagName } = require("../src/music");
const { addTags, setPick } = require("../src/model");

const item = (Type, ID, Title, by) => ({
  ID,
  Type,
  Title,
  Artists: by ? [{ ID: "x", Name: by }] : null,
  Album: null,
  Artwork: `https://lh3.googleusercontent.com/${ID}=w600-h600`,
  Playable: true,
});
const star = (ID) => item("artist", ID, "Star " + ID);
const fail = (status) => Object.assign(Error("no"), { status });
const similar = { A: ["S1", "S2", "S3", "S4"], M: ["N1", "N2"] };
let cache, screen, asked, answer, taste;
beforeEach(() => {
  asked = [];
  answer = (path) => {
    if (path.startsWith("/music/charts"))
      return { Items: ["A", "B", "C", "D"].map(star), More: false };
    const id = path.match(/^\/music\/artists\/(.+)/)?.[1];
    if (id)
      return {
        ID: id,
        Name: "Star " + id,
        Songs: [
          item("song", "song" + id, "Hello", "Star " + id),
          item("song", "more" + id, "Only " + id, "Star " + id),
        ],
        Albums: [item("album", "album" + id, "Album " + id, "Star " + id)],
        Singles: [],
        Related: (similar[id] ?? []).map(star),
      };
    throw fail(404);
  };
});
afterEach(() => {
  cleanup();
  cache?.clear();
});
function Form({ start, country = "Pakistan" }) {
  const [v, set] = React.useState(start);
  taste = v;
  return (
    <MusicTaste
      tags={v.tags}
      picks={v.picks}
      country={country}
      set={(kind, name, pick) =>
        set((v) => ({
          tags: {
            ...v.tags,
            [kind]: pick
              ? addTags(v.tags[kind] ?? [], [name])
              : v.tags[kind].filter((x) => x !== name),
          },
          picks: setPick(v.picks, kind, name, pick?.ID ? pick : undefined),
        }))
      }
    >
      <Text>Genre list</Text>
    </MusicTaste>
  );
}
async function open(start = { tags: {}, picks: [] }, props) {
  cache = new QueryClient({ defaultOptions: { queries: { gcTime: 0 } } });
  const request = async (path) => {
    asked.push(path);
    return answer(path);
  };
  screen = render(
    <QueryClientProvider client={cache}>
      <RequestProvider value={request}>
        <Form start={start} {...props} />
      </RequestProvider>
    </QueryClientProvider>,
  );
  await settle();
}
// React Query tells the screen about replies a moment later.
const settle = () => act(() => new Promise((r) => setTimeout(r, 30)));
async function tap(label) {
  fireEvent.press(screen.getByLabelText(label));
  await settle();
}
const type = (text) =>
  fireEvent.changeText(screen.getByLabelText("Search music"), text);
const stars = () =>
  screen.queryAllByLabelText(/^Star /).map((x) => x.props.accessibilityLabel);
const on = (label) =>
  screen.getByLabelText(label).props.accessibilityState.selected;

test("genres have a tab of their own", async () => {
  await open({ tags: { genres: ["Pop"] }, picks: [] });
  expect(screen.queryByText("Genre list")).toBeNull();
  screen.getByText("Genres 1");
  await tap("Genres");
  screen.getByText("Genre list");
  expect(screen.queryByLabelText("Search music")).toBeNull();
  await tap("Artists");
  screen.getByLabelText("Star A");
});

test("market comes from the device locale", () => {
  expect(musicMarket("es-ES")).toBe("ES");
  expect(musicMarket("en_GB")).toBe("GB");
  expect(musicMarket("en")).toBe("US");
});

test("names become a single tag the gateway accepts", () => {
  expect(tagName({ name: "Tyler, The Creator" })).toBe("Tyler The Creator");
  expect(tagName({ name: "é".repeat(80) })).toBe("é".repeat(60));
});

test("similar artists arrive as whole rows under the one picked", () => {
  const list = ["A", "B", "C", "D"].map(star);
  const ids = (picked) =>
    grow(list, picked.map(star), (id) => similar[id]?.map(star))
      .map((m) => m.ID)
      .join(" ");
  expect(ids(["A"])).toBe("A B C S1 S2 S3 D");
  expect(ids(["B"])).toBe("A B C D");
  // One found by searching leads, with its own similar artists beside it.
  expect(ids(["M"])).toBe("M N1 N2 A B C D");
});

test("popular artists in the member's country are picked by cover", async () => {
  await open();
  expect(asked).toEqual(["/music/charts?country=PK"]);
  expect(stars()).toEqual(["Star A", "Star B", "Star C", "Star D"]);
  await tap("Star A");
  expect(taste.tags.artists).toEqual(["Star A"]);
  expect(taste.picks).toEqual([
    {
      Kind: "artists",
      ID: "A",
      Name: "Star A",
      By: "",
      Artwork: star("A").Artwork,
    },
  ]);
  expect(on("Star A")).toBe(true);
  expect(stars().slice(0, 6)).toEqual(
    ["A", "B", "C", "S1", "S2", "S3"].map((x) => "Star " + x),
  );
  // Taking it off leaves the covers where they are.
  await tap("Remove Star A");
  expect(taste).toEqual({ tags: { artists: [] }, picks: [] });
  expect(stars()).toHaveLength(7);
});

test("earlier picks lead with similar artists", async () => {
  const pick = { Kind: "artists", ID: "A", Name: "Star A", By: "" };
  await open({ tags: { artists: ["Star A"] }, picks: [pick] });
  expect(stars().slice(0, 4)).toEqual(
    ["S1", "S2", "S3", "S4"].map((x) => "Star " + x),
  );
});

test("songs and albums come from picked artists, and a title is not enough", async () => {
  await open();
  await tap("Songs");
  screen.getByText("Pick an artist to see their songs, or search.");
  await tap("Artists");
  await tap("Star A");
  await tap("Star B");
  await tap("Songs");
  await tap("Hello, Star A");
  expect(on("Hello, Star A")).toBe(true);
  expect(on("Hello, Star B")).toBe(false);
  // Choosing the other one replaces it.
  await tap("Hello, Star B");
  expect(on("Hello, Star A")).toBe(false);
  expect(taste.tags.songs).toEqual(["Hello"]);
  expect(taste.picks.filter((m) => m.Kind === "songs")).toHaveLength(1);
  await tap("Albums");
  await tap("Album A, Star A");
  expect(taste.tags.albums).toEqual(["Album A"]);
});

test("searching uses the shared catalogue for the open tab", async () => {
  const base = answer;
  answer = (path) =>
    path.startsWith("/music/search")
      ? { Items: [star("M")], More: false }
      : base(path);
  await open();
  type("mits");
  type("mitski");
  await screen.findByLabelText("Star M");
  await tap("Star M");
  expect(asked.filter((p) => p.startsWith("/music/search"))).toEqual([
    "/music/search?q=mitski&type=artists&limit=18",
  ]);
  await act(async () => type(""));
  await screen.findByLabelText("Star A");
  expect(stars().slice(0, 3)).toEqual(["Star M", "Star N1", "Star N2"]);
});

test("a search is cleared with one tap", async () => {
  await open();
  expect(screen.queryByLabelText("Clear search")).toBeNull();
  type("mitski");
  await tap("Clear search");
  expect(screen.getByLabelText("Search music").props.value).toBe("");
  expect(screen.queryByLabelText("Clear search")).toBeNull();
  screen.getByLabelText("Star A");
});

test("the keyboard goes with the search field", async () => {
  const shown = jest.spyOn(Keyboard, "isVisible").mockReturnValue(true);
  const gone = jest.spyOn(Keyboard, "dismiss").mockImplementation(() => {});
  await open();
  await tap("Songs");
  expect(gone).not.toHaveBeenCalled();
  await tap("Genres");
  expect(gone).toHaveBeenCalledTimes(1);
  shown.mockRestore();
  gone.mockRestore();
});

test("anything can still be added by hand", async () => {
  const base = answer;
  let status = 0;
  answer = (path) => {
    if (!path.startsWith("/music/search")) return base(path);
    if (status) throw fail(status);
    return { Items: [], More: false };
  };
  await open();
  type("My, Band");
  await screen.findByText("No matches.");
  await tap("Add artist My Band");
  expect(taste).toEqual({ tags: { artists: ["My Band"] }, picks: [] });
  expect(screen.getByLabelText("Search music").props.value).toBe("");
  status = 429;
  type("other");
  await screen.findByText(/Wait a minute/);
  screen.getByLabelText("Add artist other");
});

test("an older gateway without charts still lets people search", async () => {
  answer = () => {
    throw fail(404);
  };
  await open();
  screen.getByText("Search for artists you love.");
});

test("sixty picks is the most", async () => {
  await open({
    tags: { artists: Array.from({ length: 60 }, (_, i) => "Artist " + i) },
    picks: [],
  });
  screen.getByText("60 is the most you can pick.");
  await tap("Star A");
  expect(taste.tags.artists).toHaveLength(60);
});

test("autocorrect on Enter does not change the search", async () => {
  const now = jest.spyOn(Date, "now").mockReturnValue(1000);
  await open();
  const field = () => screen.getByLabelText("Search music");
  type("overagain");
  now.mockReturnValue(5000);
  fireEvent(field(), "submitEditing");
  expect(field().props.value).toBe("overagain");
  type("over again");
  fireEvent(field(), "submitEditing");
  expect(field().props.value).toBe("overagain");
  now.mockRestore();
});

test("a gateway that refuses covers still saves the picks", async () => {
  const p = { Name: "Ari", Tags: {}, Music: [] };
  const request = jest.fn(async (_, __, body) => {
    if (body.Music) throw fail(400);
    return body;
  });
  expect(await putProfile(request, p)).toEqual({ Name: "Ari", Tags: {} });
  expect(request).toHaveBeenCalledTimes(2);
  const busy = jest.fn().mockRejectedValue(fail(409));
  await expect(putProfile(busy, p)).rejects.toMatchObject({ status: 409 });
  expect(busy).toHaveBeenCalledTimes(1);
});

test("profiles show covers, with shared ones first", () => {
  const pick = (Name) => ({
    Kind: "artists",
    ID: "1",
    Name,
    By: "",
    Artwork: star("A").Artwork,
  });
  screen = render(
    <TagSection
      name="artists"
      items={["Mitski", "Typed", "Tamino"]}
      picks={["Mitski", "Tamino"].map(pick)}
      shared={["tamino"]}
    />,
  );
  expect(
    screen
      .getAllByLabelText(/^(Mitski|Tamino)/)
      .map((x) => x.props.accessibilityLabel),
  ).toEqual(["Tamino, you both picked this", "Mitski"]);
  screen.getByText("Typed");
});
