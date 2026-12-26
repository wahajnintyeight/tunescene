const React = require("react");
const {
  render,
  fireEvent,
  waitFor,
  cleanup,
} = require("@testing-library/react-native");
const { RequestProvider } = require("../src/images");
const { SpotifySearch, spotifyMarket } = require("../src/SpotifySearch");
const h = React.createElement;

afterEach(cleanup);

function show(request, onChoose = jest.fn()) {
  const view = render(
    h(RequestProvider, { value: request }, h(SpotifySearch, { onChoose })),
  );
  return { ...view, onChoose };
}

test("Spotify market comes from the device locale", () => {
  expect(spotifyMarket("es-ES")).toBe("ES");
  expect(spotifyMarket("en_GB")).toBe("GB");
  expect(spotifyMarket("en")).toBe("US");
});

test("Spotify search adds the chosen catalog item", async () => {
  const item = {
    id: "track-1",
    type: "track",
    name: "My Love Mine All Mine",
    subtitle: "Mitski",
    spotifyUrl: "https://open.spotify.com/track/track-1",
  };
  const request = jest.fn().mockResolvedValue([item]);
  const ui = show(request);
  fireEvent.changeText(
    ui.getByLabelText("Search Spotify"),
    "My Love Mine All Mine",
  );
  await waitFor(() => expect(request).toHaveBeenCalledTimes(1), {
    timeout: 1500,
  });
  expect(request.mock.calls[0][0]).toMatch(
    /^\/catalog\/music\/search\?q=My%20Love%20Mine%20All%20Mine&market=[A-Z]{2}$/,
  );
  fireEvent.press(await ui.findByLabelText("Add track My Love Mine All Mine"));
  expect(ui.onChoose).toHaveBeenCalledWith(item);
  expect(ui.getByText("Open in Spotify")).toBeTruthy();
});

test("Spotify search renders an empty result and handles service errors", async () => {
  const request = jest.fn().mockResolvedValue([]);
  const ui = show(request);
  fireEvent.changeText(ui.getByLabelText("Search Spotify"), "not a match");
  await ui.findByText("No Spotify matches. Try another search.");
  request.mockRejectedValueOnce(new Error("unavailable"));
  fireEvent.changeText(ui.getByLabelText("Search Spotify"), "second query");
  await ui.findByText(
    "Spotify search is unavailable right now. Try again shortly.",
  );
});
