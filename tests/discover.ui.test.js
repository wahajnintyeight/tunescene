const React = require("react");
const {
  act,
  fireEvent,
  render,
  waitFor,
} = require("@testing-library/react-native");
const { QueryClient, QueryClientProvider } = require("@tanstack/react-query");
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
jest.mock("expo-crypto", () => ({
  randomUUID: () => require("node:crypto").randomUUID(),
}));
jest.mock("expo-secure-store", () => ({}));
const mockAsk = jest.fn();
jest.mock("../src/ask", () => ({ ask: (...x) => mockAsk(...x) }));
const { Discover, useDiscover } = require("../src/Discover");
const { FindByUsername } = require("../src/FindByUsername");
const { RequestProvider } = require("../src/images");

const h = React.createElement;
const person = (Name, extra) => ({
  ID: Name,
  Name,
  Handle: Name.toLowerCase(),
  Relation: "new",
  Tags: {},
  ...extra,
});
let screen, cache, sent, list, held, undos;
// Answers /action only when told to, like a slow network.
const request = jest.fn(async (path, method, body) => {
  if (path === "/undos") return undos;
  if (path !== "/action") return { People: list(path), Next: "" };
  sent.push(body.Kind + " " + body.Peer);
  return new Promise((ok, no) => held.push({ ok, no }));
});
beforeEach(() => {
  cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  sent = [];
  held = [];
  undos = { Left: 2 };
  list = () => ["Ana", "Bo", "Cy"].map((x) => person(x));
  mockAsk.mockClear();
  request.mockClear();
});
afterEach(() => cache.clear());
const show = (child) =>
  (screen = render(
    h(
      QueryClientProvider,
      { client: cache },
      h(RequestProvider, { value: request }, child),
    ),
  ));
function Page() {
  const deck = useDiscover(request, undefined, undefined, true);
  return h(Discover, { deck, tasted: true, open() {}, addTaste() {} });
}
const front = (name) =>
  waitFor(() =>
    expect(
      screen.getByLabelText("Open profile for " + name, {
        includeHiddenElements: false,
      }),
    ).toBeTruthy(),
  );
// Past the pause that guards against a double tap.
let now = 1e12;
beforeEach(() => jest.spyOn(Date, "now").mockImplementation(() => now));
afterEach(() => Date.now.mockRestore());
async function press(text) {
  now += 1000;
  await act(async () => fireEvent.press(screen.getByLabelText(text)));
}

const find = () =>
  act(async () => fireEvent.press(screen.getByLabelText("Find")));

test("swipes do not wait for the network, and are sent in order", async () => {
  show(h(Page));
  await front("Ana");
  // The next card is already drawn.
  screen.getByText("Bo", { includeHiddenElements: true });
  await press("Pass");
  await front("Bo");
  await press("Connect");
  await front("Cy");
  expect(sent).toEqual(["pass Ana"]);
  await act(async () => held[0].ok(true));
  expect(sent).toEqual(["pass Ana", "connect Bo"]);
  // Only the first page was ever asked for.
  expect(
    request.mock.calls.filter(([p]) => p.startsWith("/people?")),
  ).toHaveLength(1);
});
test("a double tap decides about one person", async () => {
  show(h(Page));
  await front("Ana");
  await press("Connect");
  await act(async () => fireEvent.press(screen.getByLabelText("Connect")));
  await front("Bo");
});
test("a swipe that fails brings the card back", async () => {
  show(h(Page));
  await front("Ana");
  await press("Pass");
  await front("Bo");
  await act(async () => held[0].no(Error("Offline")));
  await front("Ana");
  expect(mockAsk).toHaveBeenCalledWith("Something went wrong", "Offline");
  // Nothing was passed, so there is nothing to undo.
  fireEvent.press(screen.getByLabelText("Undo pass"));
  expect(sent).toEqual(["pass Ana"]);
});
test("an undo waits for its pass and returns the card", async () => {
  show(h(Page));
  await front("Ana");
  await press("Pass");
  await front("Bo");
  await act(async () => fireEvent.press(screen.getByLabelText("Undo pass")));
  await front("Ana");
  expect(sent).toEqual(["pass Ana"]);
  await act(async () => held[0].ok(true));
  expect(sent).toEqual(["pass Ana", "undo Ana"]);
});
test("undos run out, and the button says when the next is back", async () => {
  undos = { Left: 1, Next: new Date(now + 9e6).toISOString() };
  show(h(Page));
  await front("Ana");
  await press("Pass");
  await front("Bo");
  await press("Undo pass");
  await front("Ana");
  await act(async () => held[0].ok(true));
  const Next = new Date(now + 5 * 36e5 - 1000).toISOString();
  await act(async () => held[1].ok({ Left: 0, Next }));
  await press("Pass");
  await front("Bo");
  await press("Undo pass");
  await front("Bo");
  expect(sent).toEqual(["pass Ana", "undo Ana", "pass Ana"]);
  expect(mockAsk).toHaveBeenCalledWith(
    "No undos left",
    "You get 2 every 24 hours. The next one is back in about 5 hours.",
  );
  // A day later it works again without a reload.
  now += 5 * 36e5;
  await press("Undo pass");
  await front("Ana");
});
test("an undo the server refuses puts the card away again", async () => {
  show(h(Page));
  await front("Ana");
  await press("Pass");
  await front("Bo");
  await press("Undo pass");
  await front("Ana");
  await act(async () => held[0].ok(true));
  // Both were used on another phone.
  undos = { Left: 0, Next: new Date(now + 6e5).toISOString() };
  await act(async () =>
    held[1].no(Object.assign(Error("Wait"), { status: 429 })),
  );
  await front("Bo");
  await waitFor(() =>
    expect(mockAsk.mock.calls).toEqual([
      ["No undos left", expect.stringContaining("back in 10 minutes")],
    ]),
  );
});
test("a reload keeps the front card and never returns a swiped one", async () => {
  show(h(Page));
  await front("Ana");
  await press("Pass");
  await front("Bo");
  list = () => ["Zed", "Ana", "Cy", "Bo"].map((x) => person(x));
  await act(async () => void (await cache.invalidateQueries()));
  await front("Bo");
  expect(screen.queryByText("Ana", { includeHiddenElements: true })).toBeNull();
});
test("only a whole username finds someone", async () => {
  const connect = jest.fn();
  // Older gateways also match parts of names and tastes.
  list = () => [person("Mia"), person("Miami", { Relation: "friends" })];
  show(
    h(FindByUsername, {
      request,
      me: person("Me", { Handle: "myself" }),
      busy: false,
      open() {},
      connect,
      talk() {},
    }),
  );
  const type = (x) =>
    fireEvent.changeText(screen.getByLabelText("Add by username"), x);
  type("miam");
  // Nothing is looked up while typing.
  expect(request).not.toHaveBeenCalled();
  await find();
  await screen.findByText("No one has the username @miam.");
  type("a b");
  await find();
  screen.getByText("Enter their full username.");
  type("Myself");
  await find();
  screen.getByText("That’s your own username.");
  type("@Mia");
  await find();
  await screen.findByLabelText(/^Mia · @mia/);
  expect(screen.queryByText(/Miami/)).toBeNull();
  await act(async () => fireEvent.press(screen.getByLabelText("Connect Mia")));
  expect(connect.mock.calls[0][0].ID).toBe("Mia");
});
