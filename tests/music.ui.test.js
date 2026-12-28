const React = require("react");
const {
  render,
  fireEvent,
  waitFor,
  cleanup,
} = require("@testing-library/react-native");
jest.mock("react-native-reanimated", () => require("./motion"));
jest.mock(
  "lucide-react-native",
  () => new Proxy({}, { get: () => () => null }),
);
const { MusicSearch } = require("../src/MusicSearch");
const {
  musicMarket,
  musicResults,
  searchMusic,
  tagName,
} = require("../src/music");
const h = React.createElement;
const song = (artist, track, album, id = 1) => ({
  artistId: id,
  artistName: artist,
  collectionId: album.length,
  collectionName: album,
  trackId: track.length,
  trackName: track,
  trackViewUrl: "https://music.apple.com/us/album/1",
});
const reply = (results, status = 200) => ({
  ok: status === 200,
  status,
  json: async () => ({ results }),
});
const names = (items, type) =>
  items.filter((i) => i.type === type).map((i) => i.name);
beforeEach(() => (global.fetch = jest.fn()));
afterEach(cleanup);
function show(props = {}) {
  const onChoose = jest.fn();
  return { ...render(h(MusicSearch, { onChoose, ...props })), onChoose };
}
const type = (ui, text) =>
  fireEvent.changeText(ui.getByLabelText("Search music"), text);

test("market comes from the device locale", () => {
  expect(musicMarket("es-ES")).toBe("ES");
  expect(musicMarket("en_GB")).toBe("GB");
  expect(musicMarket("en")).toBe("US");
});

test("names become a single tag the gateway accepts", () => {
  expect(tagName({ name: "Tyler, The Creator" })).toBe("Tyler The Creator");
  expect(tagName({ name: "é".repeat(80) })).toBe("é".repeat(60));
});

test("one song search yields artists, songs and albums", () => {
  const items = musicResults(
    [
      song("Björk & ROSALÍA", "Oral", "Oral - Single"),
      song("Björk", "Army of Me", "Post"),
      song("Björk", "Army of Me", "Greatest Hits"),
      song("Someone Else", "Jóga", "Covers - EP", 2),
    ],
    "bjork",
  );
  expect(items[0]).toMatchObject({ type: "artist", name: "Björk" });
  expect(names(items, "artist")).toEqual(["Björk"]);
  expect(names(items, "track")).toEqual(["Oral", "Army of Me", "Jóga"]);
  expect(names(items, "album")).toEqual(["Post", "Greatest Hits"]);
});

test("guests and partial words do not crowd out the artist", () => {
  const items = musicResults(
    [
      song("Charli xcx & Troye Sivan", "1999", "Charli"),
      song("BTS & Charli xcx", "Dream Glow", "BTS World", 2),
      song("Charli xcx", "Apple", "BRAT"),
      song("Addison Rae", "Von Dutch", "AR", 3),
    ],
    "Charli xcx",
  );
  expect(names(items, "artist")).toEqual(["Charli xcx"]);
  const albums = items.filter((i) => i.type === "album");
  expect(albums.map((i) => i.name)).toEqual(["Charli", "BRAT"]);
  expect(albums[0].subtitle).toBe("Charli xcx");
});

test("an exact album title comes first and brings its artist", () => {
  const items = musicResults(
    [song("Mazzy Star", "Roseblood", "Among My Swan")],
    "among my swan",
  );
  expect(items[0]).toMatchObject({ type: "album", name: "Among My Swan" });
  expect(names(items, "artist")).toEqual(["Mazzy Star"]);
});

test("falls back to the US store and reuses recent results", async () => {
  global.fetch
    .mockResolvedValueOnce(reply([], 400))
    .mockResolvedValue(reply([song("Tamino", "Habibi", "Amir")]));
  expect(names(await searchMusic("Tamino", "KP"), "artist")).toEqual([
    "Tamino",
  ]);
  await searchMusic("tamino", "US");
  expect(global.fetch).toHaveBeenCalledTimes(2);
  expect(global.fetch.mock.calls[1][0]).toContain("country=US");
});

test("search adds the chosen item", async () => {
  global.fetch.mockResolvedValue(reply([song("Robyn", "Talk To Me", "X")]));
  const ui = show();
  type(ui, "Talk To Me");
  fireEvent.press(
    await ui.findByLabelText("Add track Talk To Me", {}, { timeout: 3000 }),
  );
  expect(ui.onChoose.mock.calls[0][0]).toMatchObject({
    type: "track",
    name: "Talk To Me",
    subtitle: "Robyn",
  });
  expect(global.fetch).toHaveBeenCalledTimes(1);
});

test("autocorrect on Enter does not change the search", () => {
  const now = jest.spyOn(Date, "now").mockReturnValue(1000);
  const ui = show();
  const field = () => ui.getByLabelText("Search music");
  type(ui, "overagain");
  now.mockReturnValue(5000);
  fireEvent(field(), "submitEditing");
  expect(field().props.value).toBe("overagain");
  type(ui, "over again");
  fireEvent(field(), "submitEditing");
  expect(field().props.value).toBe("overagain");
  now.mockRestore();
});

test("added items are marked and cannot be added twice", async () => {
  global.fetch.mockResolvedValue(reply([song("Robyn", "Dopamine", "Y")]));
  const ui = show({ isAdded: () => true });
  type(ui, "Dopamine");
  fireEvent.press(
    await ui.findByLabelText("Added track Dopamine", {}, { timeout: 3000 }),
  );
  expect(ui.onChoose).not.toHaveBeenCalled();
});

test("empty, failed and rate-limited searches explain themselves", async () => {
  const ui = show();
  const wait = { timeout: 3000 };
  global.fetch.mockResolvedValueOnce(reply([]));
  type(ui, "not a match");
  await waitFor(() => expect(global.fetch).toHaveBeenCalled(), wait);
  await ui.findByText(/^No matches/, {}, wait);
  global.fetch.mockRejectedValueOnce(new Error("offline"));
  type(ui, "second query");
  await ui.findByText(/unavailable right now/, {}, wait);
  global.fetch.mockResolvedValueOnce(reply([], 403));
  type(ui, "third query");
  await ui.findByText(/Too many searches/, {}, wait);
});
