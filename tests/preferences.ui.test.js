const React = require("react");
const { act, fireEvent, render } = require("@testing-library/react-native");
const { QueryClient, QueryClientProvider } = require("@tanstack/react-query");
jest.mock(
  "react-native-safe-area-context",
  () => require("react-native-safe-area-context/jest/mock").default,
);
jest.mock("react-native-gesture-handler", () => ({
  GestureDetector: ({ children }) => children,
  usePanGesture: () => ({}),
}));
jest.mock("react-native-reanimated", () => require("./motion"));
jest.mock(
  "lucide-react-native",
  () => new Proxy({}, { get: () => () => null }),
);
jest.mock("expo-haptics", () => ({ selectionAsync: async () => {} }));
jest.mock("expo-crypto", () => ({ randomUUID: () => "1" }));
jest.mock("expo-secure-store", () => ({
  getItemAsync: async () => null,
  setItemAsync: async () => {},
  deleteItemAsync: async () => {},
}));
const mockPhone = { granted: true, code: "PK", built: true };
const mockAsked = jest.fn();
jest.mock(
  "expo",
  () =>
    new Proxy(jest.requireActual("expo"), {
      get: (expo, key) =>
        key === "requireOptionalNativeModule"
          ? () => (mockPhone.built ? {} : null)
          : expo[key],
    }),
);
jest.mock("expo-location", () => ({
  Accuracy: { Lowest: 1 },
  requestForegroundPermissionsAsync: async () => {
    mockAsked();
    return { granted: mockPhone.granted };
  },
  getLastKnownPositionAsync: async () => null,
  getCurrentPositionAsync: async () => {
    if (!mockPhone.code) throw Error("Location is off");
    return { coords: { latitude: 1, longitude: 2 } };
  },
  reverseGeocodeAsync: async () => [{ isoCountryCode: mockPhone.code }],
}));
const mockTold = jest.fn();
jest.mock("../src/ask", () => ({ ask: (...x) => mockTold(...x) }));
beforeEach(() => {
  Object.assign(mockPhone, { granted: true, code: "PK", built: true });
  mockAsked.mockClear();
  mockTold.mockClear();
});
const { useHomeCountry } = require("../src/location");
const { PreferencesScreen } = require("../src/Preferences");
const { Editor } = require("../src/Profile");
const { Discover, ScopeBtn, useDiscover } = require("../src/Discover");
const { RequestProvider } = require("../src/images");
const { blank } = require("../src/model");

const h = React.createElement;
const me = {
  ...blank,
  ID: "me",
  Name: "Ari",
  Handle: "ari",
  DOB: "1997-03-04",
  Country: "Spain",
};
let screen;
const press = (label) =>
  act(async () => void fireEvent.press(screen.getByLabelText(label)));
const search = (text) =>
  fireEvent.changeText(screen.getByLabelText("Search countries"), text);

test("one country is searched, chosen and saved", async () => {
  const save = jest.fn(async () => {});
  screen = render(h(PreferencesScreen, { me, save, back() {} }));
  await press("Anywhere");
  search("zzz");
  screen.getByText("No country matches “zzz”.");
  search("jap");
  expect(screen.queryByLabelText("Spain")).toBeNull();
  await press("Japan");
  // A second choice replaces the first.
  await press("🇯🇵 Japan");
  search("uk");
  await press("United Kingdom");
  await press("Save preferences");
  expect(save).toHaveBeenCalledWith({
    ...me,
    Preferences: { Country: "United Kingdom" },
  });
});
test("the list can use the phone's location or be cleared", async () => {
  const mine = { ...me, Preferences: { Country: "Japan" } };
  screen = render(h(PreferencesScreen, { me: mine, save() {}, back() {} }));
  const tap = (text) =>
    act(async () => void fireEvent.press(screen.getByText(text)));
  await press("🇯🇵 Japan");
  mockPhone.granted = false;
  await tap("Use my location");
  expect(mockTold.mock.calls[0][1]).toMatch(/settings/);
  mockPhone.granted = true;
  await tap("Use my location");
  await press("🇵🇰 Pakistan");
  await tap("Clear");
  screen.getByLabelText("Anywhere");
});
describe("the preferred country picks itself once", () => {
  let cache, put;
  const start = async (who) => {
    cache = new QueryClient();
    cache.setQueryData(["me"], who);
    put = jest.fn(async (_path, _method, body) => body);
    const Page = () => (useHomeCountry(put, who), null);
    render(h(QueryClientProvider, { client: cache }, h(Page)));
    await act(async () => new Promise((done) => setTimeout(done, 50)));
  };
  afterEach(() => cache.clear());
  const saved = () => cache.getQueryData(["me"]).Preferences;
  test("from where the phone is", async () => {
    await start({ ...me, ID: "a" });
    expect(saved()).toEqual({ Country: "Pakistan" });
    // The public country stays as it was.
    expect(put.mock.calls[0][2].Country).toBe("Spain");
  });
  test("from the profile when location is refused", async () => {
    mockPhone.granted = false;
    await start({ ...me, ID: "b", Country: "usa" });
    expect(saved()).toEqual({ Country: "United States" });
  });
  test("later when the phone cannot tell", async () => {
    mockPhone.code = "";
    await start({ ...me, ID: "c" });
    expect(put).not.toHaveBeenCalled();
    mockPhone.built = false;
    await start({ ...me, ID: "d" });
    expect(put).not.toHaveBeenCalled();
  });
  test("never over a choice already made", async () => {
    await start({ ...me, ID: "e", Preferences: { Country: "" } });
    expect(mockAsked).not.toHaveBeenCalled();
    expect(put).not.toHaveBeenCalled();
  });
});
test("the profile's own country comes from the same list", async () => {
  const save = jest.fn(async () => {});
  // Typed before there was a list.
  const current = { ...me, Country: "usa" };
  screen = render(h(Editor, { current, draftKey: "d", save, exit() {} }));
  await press("Country");
  search("united st");
  expect(
    screen.getByLabelText("United States").props.accessibilityState.checked,
  ).toBe(true);
  search("viet nam");
  await press("Vietnam");
  await press("Save profile");
  expect(save.mock.calls[0][0].Country).toBe("Vietnam");
});
test("Discover starts with the preferred country and can look worldwide", async () => {
  const cache = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  const asked = [];
  const request = async (path) => {
    if (path === "/undos") return { Left: 2 };
    asked.push(path);
    return { People: [], Next: "" };
  };
  function Page({ who }) {
    const deck = useDiscover(request, who, undefined, true);
    return h(
      React.Fragment,
      null,
      h(ScopeBtn, { deck }),
      h(Discover, { deck, tasted: true, open() {}, addTaste() {} }),
    );
  }
  const show = (who) =>
    (screen = render(
      h(
        QueryClientProvider,
        { client: cache },
        h(RequestProvider, { value: request }, h(Page, { who })),
      ),
    ));
  show({ ...me, Preferences: { Country: "Japan" } });
  await screen.findByText("You’re caught up in Japan");
  expect(asked).toEqual(["/people?country=Japan&after="]);
  await press("Look worldwide");
  await screen.findByText("You’re caught up");
  expect(asked[1]).toBe("/people?country=&after=");
  screen.unmount();
  // Without preferences it starts worldwide, with the own country on offer.
  asked.length = 0;
  show(me);
  await screen.findByText("You’re caught up");
  await press("Look in Spain");
  await screen.findByText("You’re caught up in Spain");
  expect(asked.at(-1)).toContain("country=Spain");
  screen.unmount();
  cache.clear();
});
