const React = require("react");
const { render, fireEvent, cleanup } = require("@testing-library/react-native");
jest.mock("react-native-reanimated", () => require("./motion"));
jest.mock(
  "lucide-react-native",
  () => new Proxy({}, { get: () => () => null }),
);
const { MovieSearch } = require("../src/MovieSearch");

afterEach(cleanup);

test("searches the movie catalog and adds the selected title", async () => {
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => ({
      results: [
        { trackId: 7, trackName: "Arrival", releaseDate: "2016-01-01" },
      ],
    }),
  });
  const onChoose = jest.fn();
  const ui = render(
    React.createElement(MovieSearch, { onChoose, isAdded: () => false }),
  );
  fireEvent.changeText(ui.getByLabelText("Search movies"), "Arrival");
  fireEvent.press(
    await ui.findByLabelText("Add movie Arrival", {}, { timeout: 3000 }),
  );
  expect(onChoose).toHaveBeenCalledWith("Arrival");
  expect(global.fetch.mock.calls[0][0]).toContain("media=movie");
});
