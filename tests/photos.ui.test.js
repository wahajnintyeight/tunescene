// Runs without a gateway: requests go to an in-memory stand-in.
const React = require("react");
const {
  render,
  fireEvent,
  waitFor,
  act,
  cleanup,
} = require("@testing-library/react-native");
const { Image, Modal } = require("react-native");
const {
  QueryClient,
  QueryClientProvider,
  useQuery,
} = require("@tanstack/react-query");
jest.mock(
  "react-native-safe-area-context",
  () => require("react-native-safe-area-context/jest/mock").default,
);
// Gesture callbacks are kept so tests can play a drag or pinch.
const mockGestures = {};
jest.mock("react-native-gesture-handler", () => ({
  GestureHandlerRootView: require("react-native").View,
  GestureDetector: ({ children }) => children,
  usePanGesture: (g) => (mockGestures.pan = g),
  usePinchGesture: (g) => (mockGestures.pinch = g),
  useTapGesture: (g) => (mockGestures.tap = g),
  useSimultaneousGestures: () => ({}),
}));
jest.mock("react-native-reanimated", () => ({
  ...require("./motion"),
  useReducedMotion: () => false,
}));
const mockMissing = new Set();
jest.mock(
  "expo",
  () =>
    new Proxy(jest.requireActual("expo"), {
      get: (expo, key) =>
        key === "requireOptionalNativeModule"
          ? (name) => (mockMissing.has(name) ? null : {})
          : expo[key],
    }),
);
const mockAccess = {
  now: { granted: true, canAskAgain: true },
  ask: jest.fn(async () => {}),
  check: jest.fn(async () => {}),
};
const mockShoot = jest.fn();
let mockCameraProps;
jest.mock("expo-camera", () => {
  const React = require("react");
  return {
    useCameraPermissions: () => [
      mockAccess.now,
      mockAccess.ask,
      mockAccess.check,
    ],
    CameraView: (props) => {
      mockCameraProps = props;
      React.useImperativeHandle(props.ref, () => ({
        takePictureAsync: mockShoot,
      }));
      React.useEffect(() => props.onCameraReady(), []);
      return null;
    },
  };
});
jest.mock(
  "lucide-react-native",
  () => new Proxy({}, { get: () => () => null }),
);
jest.mock("expo-secure-store", () => {
  const values = new Map();
  return {
    getItemAsync: async (k) => values.get(k),
    setItemAsync: async (k, v) => void values.set(k, v),
    deleteItemAsync: async (k) => void values.delete(k),
  };
});
const mockPicker = {
  requestCameraPermissionsAsync: jest.fn(),
  launchCameraAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
  getPendingResultAsync: jest.fn(),
};
jest.mock("expo-image-picker", () => mockPicker);
const mockImage = { width: 1440, height: 1080, saveAsync: jest.fn() };
const mockManipulate = jest.fn();
jest.mock("expo-image-manipulator", () => ({
  SaveFormat: { JPEG: "jpeg" },
  ImageManipulator: { manipulate: mockManipulate },
}));
const { PhotoManager } = require("../src/PhotoEditor");
const { WidgetScreen, Widgets } = require("../src/Widgets");
const { Editor } = require("../src/Profile");
const { Card, Cover, Avatar } = require("../src/People");
const { RequestProvider, keepPhotos, trimPhotos } = require("../src/images");
const { encode } = require("../src/media");

const h = React.createElement;
const base = {
  ID: "me",
  Name: "Ari",
  Handle: "ari",
  DOB: "1997-03-04",
  Bio: "",
  City: "",
  Country: "",
  Prompt: "",
  Tags: {},
  Visible: true,
};
let server, request, cache, asked, screen, saves, edits;
beforeEach(() => {
  saves = 0;
  server = { ...base, Photos: ["a", "b", "c"] };
  request = jest.fn(async (path, method = "GET", body) => {
    if (path === "/me") return { ...server };
    if (path.startsWith("/photos/"))
      return { JPEG: "img-" + path.slice(8, path.indexOf("?")) };
    if (method === "POST")
      server = { ...server, Photos: [...server.Photos, "new" + body.JPEG] };
    else {
      server = { ...server, Photos: body.Photos };
      // The gateway replaces stories when sent, drops blanks and removed photos.
      const stories = body.Captions ?? server.Captions ?? {};
      server.Captions = Object.fromEntries(
        Object.entries(stories).filter(
          ([id, text]) => text && body.Photos.includes(id),
        ),
      );
    }
    return { ...server };
  });
  cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  asked = jest.spyOn(require("../src/ask"), "ask").mockImplementation(() => {});
  mockPicker.getPendingResultAsync.mockResolvedValue(null);
  mockPicker.requestCameraPermissionsAsync.mockResolvedValue({ granted: true });
  // Only final encodes ask for base64; the upright working copy does not.
  mockImage.saveAsync.mockImplementation(async ({ base64 }) => {
    if (!base64)
      return { uri: "file:///upright.jpg", width: 1440, height: 1080 };
    saves++;
    return { uri: "file:///" + saves + ".jpg", base64: "J" + saves };
  });
  edits = {
    resize: jest.fn(() => edits),
    rotate: jest.fn(() => edits),
    flip: jest.fn(() => edits),
    crop: jest.fn(() => edits),
    renderAsync: async () => mockImage,
  };
  mockManipulate.mockReturnValue(edits);
  mockMissing.clear();
  mockAccess.now = { granted: true, canAskAgain: true };
  mockShoot.mockResolvedValue({ uri: "file:///shot.jpg" });
});
afterEach(() => {
  cleanup();
  cache.clear();
  jest.clearAllMocks();
});
const show = (node) =>
  (screen = render(
    h(
      QueryClientProvider,
      { client: cache },
      h(RequestProvider, { value: request }, node),
    ),
  ));
function Manager(props) {
  const { data } = useQuery({
    queryKey: ["me"],
    queryFn: () => request("/me"),
    initialData: server,
    staleTime: Infinity,
  });
  return h(PhotoManager, { me: data, back: () => {}, ...props });
}
const press = async (label) => {
  const el = await screen.findByText(label);
  await act(async () => void fireEvent.press(el));
};
const tile = async (label) => {
  const el = await screen.findByLabelText(label);
  await act(async () => void fireEvent.press(el));
};
// Picks in an open date picker, then confirms.
const dated = async (year, month, day) => {
  await tile("Choose year");
  await tile(String(year));
  await tile(month);
  await tile("Day " + day);
  await press(`Use ${day} ${month} ${year}`);
};
const born = async (...date) => {
  await tile("Private birth date");
  await dated(...date);
};
const chosen = (...uris) => ({
  canceled: false,
  assets: uris.map((uri) => ({ uri })),
});
// The studio waits for its modal to appear before opening system screens.
const choose = async () => {
  await tile("Choose photos");
  await act(async () => void fireEvent(screen.UNSAFE_getByType(Modal), "show"));
};
const posts = () =>
  request.mock.calls.filter((c) => c[0] === "/photos" && c[1] === "POST");

test("reorders, sets the main photo and removes against the latest order", async () => {
  show(h(Manager));
  await tile("Photo 3");
  // Another device added a photo since this screen opened.
  server = { ...server, Photos: ["a", "b", "c", "d"] };
  await tile("Make main");
  await waitFor(() => expect(server.Photos).toEqual(["c", "a", "b", "d"]));
  await tile("Photo 2");
  await tile("Move later");
  await waitFor(() => expect(server.Photos).toEqual(["c", "b", "a", "d"]));
  await tile("Remove photo");
  expect(server.Photos).toHaveLength(4);
  await act(async () => asked.mock.calls.at(-1)[2][1].onPress());
  await waitFor(() => expect(server.Photos).toEqual(["c", "b", "d"]));
});
test("saves a photo story on top of the latest stories and clears it", async () => {
  server = { ...server, Captions: { a: "Old story" } };
  show(h(Manager));
  await tile("Photo 2");
  // Another device wrote a story since this screen opened.
  server = { ...server, Captions: { a: "Old story", c: "From my phone" } };
  fireEvent.changeText(
    screen.getByLabelText("Photo story"),
    "  Met on the pier  ",
  );
  await tile("Save story");
  await waitFor(() =>
    expect(server.Captions).toEqual({
      a: "Old story",
      b: "Met on the pier",
      c: "From my phone",
    }),
  );
  expect(
    request.mock.calls
      .filter((c) => c[0] === "/photos" && c[1] === "PUT")
      .at(-1)[2],
  ).toEqual({ Photos: ["a", "b", "c"], Captions: server.Captions });
  await waitFor(() =>
    expect(screen.getByLabelText("Photo story").props.value).toBe(
      "Met on the pier",
    ),
  );
  fireEvent.changeText(screen.getByLabelText("Photo story"), "   ");
  await tile("Save story");
  await waitFor(() => expect(server.Captions.b).toBeUndefined());
  expect(server.Captions.a).toBe("Old story");
  // Reordering leaves stories alone and moving a photo away does not lose them.
  await tile("Make main");
  await waitFor(() => expect(server.Photos).toEqual(["b", "a", "c"]));
  expect(server.Captions).toEqual({ a: "Old story", c: "From my phone" });
});
test("a friend sees the story beside the photo", async () => {
  const { Gallery } = require("../src/images");
  show(
    h(Gallery, {
      name: "Ari",
      items: [{ id: "a", caption: "Taken the morning I moved" }, { id: "b" }],
    }),
  );
  await screen.findByText("Taken the morning I moved");
  expect(
    screen.getByLabelText("Photo story: Taken the morning I moved"),
  ).toBeTruthy();
});
test("tapping a photo opens the whole of it, with its story", async () => {
  const { Gallery } = require("../src/images");
  show(
    h(Gallery, {
      name: "Ari",
      items: [{ id: "a" }, { id: "b", caption: "By the sea" }],
    }),
  );
  await tile("Photo 2 of 2, Ari");
  const photo = await screen.findByLabelText("Full photo 2 of 2, Ari");
  expect(photo.props.resizeMode).toBe("contain");
  screen.getByText("2 of 2");
  screen.getByText("By the sea");
  await tile("Close photo");
  expect(screen.queryByLabelText("Full photo 2 of 2, Ari")).toBeNull();
});
test("library picks respect remaining space, are cropped, and upload in order", async () => {
  mockPicker.launchImageLibraryAsync.mockResolvedValue(
    chosen("1", "2", "3", "4"),
  );
  show(h(Manager));
  await choose();
  expect(
    mockPicker.launchImageLibraryAsync.mock.calls[0][0].selectionLimit,
  ).toBe(3);
  await screen.findByText("Crop photo 1 of 3");
  await press("Next photo");
  await screen.findByText("Crop photo 2 of 3");
  await press("Skip this photo");
  await screen.findByText("Crop photo 3 of 3");
  expect(posts()).toHaveLength(0);
  await press("Use photo");
  await waitFor(() =>
    expect(server.Photos).toEqual(["a", "b", "c", "newJ1", "newJ2"]),
  );
  expect(screen.queryByText(/Crop photo/)).toBeNull();
});
test("cancelling the library closes the studio without changes", async () => {
  mockPicker.launchImageLibraryAsync.mockResolvedValue({ canceled: true });
  show(h(Manager));
  await choose();
  expect(screen.UNSAFE_queryByType(Modal)).toBeNull();
  expect(posts()).toHaveLength(0);
});
test("camera captures, retakes, then uploads the crop", async () => {
  show(h(Manager));
  await tile("Take photo");
  expect(mockCameraProps).toMatchObject({ facing: "front", mirror: true });
  await tile("Use back camera");
  await tile("Flash off");
  expect(mockCameraProps).toMatchObject({
    facing: "back",
    mirror: false,
    flash: "auto",
  });
  await tile("Shutter");
  await screen.findByText("Crop photo");
  await tile("Back to camera");
  await tile("Shutter");
  await press("Use photo");
  await waitFor(() => expect(server.Photos).toEqual(["a", "b", "c", "newJ1"]));
  expect(mockShoot).toHaveBeenCalledTimes(2);
});
test("a blocked camera offers settings and the library", async () => {
  mockAccess.now = { granted: false, canAskAgain: false };
  mockPicker.launchImageLibraryAsync.mockResolvedValue(chosen("1"));
  show(h(Manager));
  await tile("Take photo");
  await screen.findByText("Open settings");
  expect(mockAccess.ask).not.toHaveBeenCalled();
  await press("Choose from library");
  await screen.findByText("Crop photo");
});
test("clients without the camera module use the system camera", async () => {
  mockMissing.add("ExpoCamera");
  mockPicker.launchCameraAsync.mockResolvedValue(chosen("1"));
  show(h(Manager));
  await tile("Take photo");
  await act(async () => void fireEvent(screen.UNSAFE_getByType(Modal), "show"));
  await press("Use photo");
  await waitFor(() => expect(server.Photos).toHaveLength(4));
});
test("drag, pinch, rotate and flip decide the saved crop", async () => {
  mockPicker.launchImageLibraryAsync.mockResolvedValue(chosen("1"));
  show(h(Manager));
  await choose();
  await screen.findByText("Use photo");
  await tile("Rotate photo");
  await tile("Flip photo");
  expect(edits.rotate).toHaveBeenLastCalledWith(90);
  expect(edits.flip).toHaveBeenLastCalledWith("horizontal");
  await screen.findByText("Use photo");
  // Pull far right: the left edge of the image must stop at the frame.
  mockGestures.pan.onUpdate({ changeX: 9000, changeY: 0 });
  await press("Use photo");
  expect(edits.crop.mock.calls[0][0]).toEqual({
    originX: 0,
    originY: 0,
    width: 864,
    height: 1080,
  });
  await waitFor(() => expect(server.Photos).toHaveLength(4));
  await choose();
  await screen.findByText("Use photo");
  const box = screen.getByLabelText("Photo crop area").props.style;
  mockGestures.pinch.onUpdate({
    scaleChange: 2,
    focalX: box.width / 2,
    focalY: box.height / 2,
  });
  await press("Use photo");
  expect(edits.crop.mock.calls[1][0]).toEqual({
    originX: 504,
    originY: 270,
    width: 432,
    height: 540,
  });
});
test("onboarding uploads keep failures for retry, then continue", async () => {
  server.Photos = [];
  const normal = request.getMockImplementation();
  let failures = 1;
  request.mockImplementation(async (path, method, body) => {
    if (method === "POST" && body.JPEG === "B" && failures--)
      throw Error("Offline");
    return normal(path, method, body);
  });
  const back = jest.fn();
  show(
    h(Manager, {
      back,
      initial: [
        { uri: "file:///x", JPEG: "A" },
        { uri: "file:///y", JPEG: "B" },
      ],
    }),
  );
  await screen.findByText("Offline");
  expect(server.Photos).toEqual(["newA"]);
  expect(back).not.toHaveBeenCalled();
  await press("Retry upload");
  await waitFor(() => expect(back).toHaveBeenCalledTimes(1));
  expect(server.Photos).toEqual(["newA", "newB"]);
});
test("a lost upload response does not create a duplicate", async () => {
  server.Photos = [];
  const normal = request.getMockImplementation();
  let lost = false;
  request.mockImplementation(async (path, method, body) => {
    const result = await normal(path, method, body);
    if (method === "POST" && !lost) {
      lost = true;
      throw Error("Timed out");
    }
    return result;
  });
  const back = jest.fn();
  show(h(Manager, { back, initial: [{ uri: "file:///x", JPEG: "A" }] }));
  await screen.findByText("Timed out");
  await press("Retry upload");
  await waitFor(() => expect(back).toHaveBeenCalled());
  expect(posts()).toHaveLength(1);
  expect(server.Photos).toEqual(["newA"]);
});
test("new members can pick photos and widgets before the profile is saved", async () => {
  mockPicker.launchImageLibraryAsync.mockResolvedValue(chosen("1", "2"));
  const save = jest.fn(async () => {});
  show(h(Editor, { current: null, draftKey: "draft", save, exit() {} }));
  await screen.findByText("The basics");
  await choose();
  await press("Next photo");
  await press("Use photo");
  // Crop the first one again before saving.
  await tile("Photo 1, main photo");
  await tile("Crop");
  await press("Use photo");
  await tile("Photo 2");
  await tile("Make main");
  expect(request).not.toHaveBeenCalled();
  const fill = (label, value) =>
    fireEvent.changeText(screen.getByLabelText(label), value);
  fill("Display name", "Ari");
  fill("Username", "ari");
  await born(1997, "March", 4);
  for (const step of ["On repeat", "On screen", "Here for"]) {
    await press("Continue");
    await screen.findByText(step);
  }
  await tile("Add quote widget");
  fill("The quote · widget 1", "  Stay curious ");
  await press("Continue");
  await screen.findByText("“Stay curious”");
  await tile("Save profile");
  // Nothing is saved until the birth date is confirmed.
  expect(save).not.toHaveBeenCalled();
  expect(asked.mock.calls.at(-1)[1]).toMatch(
    /^4 March 1997\. You can’t change/,
  );
  await act(async () => asked.mock.calls.at(-1)[2][1].onPress());
  const [profile, photos] = save.mock.calls[0];
  expect(photos.map((p) => p.JPEG)).toEqual(["J2", "J3"]);
  expect(profile.Widgets).toEqual([
    { Kind: "quote", Title: "", Body: "Stay curious" },
  ]);
});
test("setup marks each wrong field and lets the birth date be changed", async () => {
  const save = jest.fn(async () => {});
  show(h(Editor, { current: null, draftKey: "rules", save, exit() {} }));
  await screen.findByText("The basics");
  screen.getByText(/can’t be changed after you save/);
  await press("Continue");
  screen.getByText("Enter a display name.");
  screen.getByText("Use 3–24 letters, numbers or underscores.");
  screen.getByText("Choose your birth date.");
  const fill = (label, value) =>
    fireEvent.changeText(screen.getByLabelText(label), value);
  fill("Display name", "Ari");
  expect(screen.queryByText("Enter a display name.")).toBeNull();
  fill("Username", "ari");
  await born(1997, "March", 4);
  for (const step of ["On repeat", "On screen", "Here for", "Your preview"]) {
    await press("Continue");
    await screen.findByText(step);
  }
  await tile("Save profile");
  await act(async () => asked.mock.calls.at(-1)[2][0].onPress());
  // The picker opens over the preview, so nothing needs retracing.
  await screen.findByText("Your birth date");
  screen.getByText("Your preview");
  await dated(1996, "May", 9);
  await tile("Save profile");
  expect(asked.mock.calls.at(-1)[1]).toMatch(/^9 May 1996\./);
  expect(save).not.toHaveBeenCalled();
  await act(async () => asked.mock.calls.at(-1)[2][1].onPress());
  expect(save.mock.calls[0][0].DOB).toBe("1996-05-09");
});
test("the date picker clears a day the new month lacks", async () => {
  const { DatePicker } = require("../src/DatePicker");
  const pick = jest.fn();
  const props = { title: "Born", value: "2000-02-29", pick, close() {} };
  show(h(DatePicker, props));
  await tile("Choose year");
  await tile("1999");
  await press("Choose a full date");
  expect(pick).not.toHaveBeenCalled();
  await tile("February");
  expect(screen.queryByLabelText("Day 29")).toBeNull();
  await tile("Day 28");
  await press("Use 28 February 1999");
  expect(pick).toHaveBeenCalledWith("1999-02-28");
});
test("the app's prompt acts once, queues and cancels on back", async () => {
  asked.mockRestore();
  const { ask } = require("../src/ask");
  const { Prompts } = require("../src/Prompt");
  const keep = jest.fn(),
    remove = jest.fn();
  const choices = [
    { text: "Keep", style: "cancel", onPress: keep },
    { text: "Remove", style: "destructive", onPress: remove },
  ];
  // A second host, as in a full screen modal, takes over from the first.
  show(h(React.Fragment, null, h(Prompts), h(Prompts)));
  await act(async () => ask("Remove it?", "For good.", choices));
  screen.getByText("For good.");
  await act(
    async () => void fireEvent(screen.UNSAFE_getByType(Modal), "requestClose"),
  );
  expect(keep).toHaveBeenCalledTimes(1);
  expect(remove).not.toHaveBeenCalled();
  expect(screen.queryByText("Remove it?")).toBeNull();
  await act(async () => {
    ask("First", undefined, choices);
    ask("Second");
  });
  expect(screen.queryByText("Second")).toBeNull();
  await press("Remove");
  expect(remove).toHaveBeenCalledTimes(1);
  await press("OK");
  expect(screen.queryByText("Second")).toBeNull();
});
test("an empty chat shows its prompt the right way up", async () => {
  const { Chat } = require("../src/Chat");
  const { FlatList } = require("react-native");
  let events = [];
  const ask = async () => events;
  const outbox = { items: [], drafts: {}, add() {}, retry() {}, drop() {} };
  const props = { peer: { ID: "p", Name: "Zoya" }, me: { ID: "m" }, outbox };
  const chat = () =>
    h(Chat, { ...props, request: ask, send: async () => {}, back() {} });
  show(chat());
  await screen.findByText(/Need a first line/);
  // A first line lands in the message box to edit, and is not sent.
  const line = "What have you had on repeat lately?";
  fireEvent.press(screen.getByText(line));
  screen.getByDisplayValue(line);
  expect(screen.UNSAFE_getByType(FlatList).props.inverted).toBe(false);
  events = [{ Seq: 1, Kind: "message", Body: "Hi", Sender: "m", Peer: "p" }];
  await act(async () => void (await cache.invalidateQueries()));
  await screen.findByText("Hi");
  expect(screen.UNSAFE_getByType(FlatList).props.inverted).toBe(true);
});
test("a request says what is shared and can be declined", () => {
  const { PersonRow } = require("../src/People");
  const accept = jest.fn(),
    decline = jest.fn();
  const p = {
    ID: "p",
    Name: "Zoya",
    Handle: "zoya",
    Relation: "incoming",
    Shared: ["Mitski", "Arrival", "IU"],
    Tags: {},
  };
  const quick = { text: "Accept", Icon: () => null, on: accept };
  show(h(PersonRow, { p, at: "connections", quick, decline, on() {} }));
  screen.getByText("You both like Mitski and Arrival");
  fireEvent.press(screen.getByLabelText("Decline Zoya"));
  expect(decline).toHaveBeenCalledTimes(1);
  expect(accept).not.toHaveBeenCalled();
});
test("a new profile starts from the Google name and offers the photo", async () => {
  const identify = jest.fn(async () => ({
    name: "Ana López",
    photo: "https://example.test/me=s1024-c",
  }));
  const props = { current: null, identify, save: jest.fn(), exit() {} };
  show(h(Editor, { ...props, draftKey: "google" }));
  await screen.findByDisplayValue("Ana López");
  screen.getByDisplayValue(/^analopez\d{3}$/);
  // The photo is only added when asked for.
  expect(mockManipulate).not.toHaveBeenCalled();
  expect(screen.queryByLabelText("Photo 1, main photo")).toBeNull();
  await press("Use my Google photo");
  await screen.findByLabelText("Photo 1, main photo");
  expect(mockManipulate.mock.calls[0][0]).toBe(
    "https://example.test/me=s1024-c",
  );
  expect(screen.queryByText("Use my Google photo")).toBeNull();
});
test("Google details never replace a saved draft", async () => {
  const Secure = require("expo-secure-store");
  await Secure.setItemAsync(
    "kept",
    JSON.stringify({
      p: { ...base, ID: "", Name: "Mine", Handle: "my_own" },
      values: {},
      step: 0,
    }),
  );
  const props = { current: null, save: jest.fn(), exit() {} };
  const identify = async () => ({ name: "Ana López" });
  show(h(Editor, { ...props, identify, draftKey: "kept" }));
  await screen.findByDisplayValue("Mine");
  await act(async () => {});
  screen.getByDisplayValue("my_own");
});
test("setup still opens when Google details are unavailable", async () => {
  const props = { current: null, save: jest.fn(), exit() {} };
  const offline = async () => Promise.reject(Error("offline"));
  show(h(Editor, { ...props, identify: offline, draftKey: "none" }));
  await screen.findByText("The basics");
  await act(async () => {});
  expect(screen.getByLabelText("Display name").props.value).toBe("");
  expect(asked).not.toHaveBeenCalled();
});
test("shows a signed photo link and renews it before it expires", async () => {
  let n = 0;
  request.mockImplementation(async () => ({
    URL: "https://signed.test/" + ++n,
  }));
  const source = () =>
    screen.UNSAFE_getAllByType(Image).map((i) => i.props.source.uri);
  const { Photo } = require("../src/images");
  const view = () => h(Photo, { id: "a", label: "Photo" });
  show(view());
  await screen.findByLabelText("Photo");
  // Live updates refresh everything else, but not a link that still works.
  await act(async () => void (await cache.invalidateQueries()));
  expect(source()).toEqual(["https://signed.test/1"]);
  const now = Date.now();
  const clock = jest.spyOn(Date, "now").mockReturnValue(now + 11 * 60_000);
  screen.unmount();
  show(view());
  await waitFor(() => expect(source()).toEqual(["https://signed.test/2"]));
  clock.mockRestore();
});
test("widget screen edits, reorders and saves the whole profile", async () => {
  const save = jest.fn(async () => {});
  const Widgets = [
    { Kind: "song", Title: "One", Body: "" },
    { Kind: "playlist", Title: "Two", Body: "A\nB" },
  ];
  show(h(WidgetScreen, { me: { ...server, Widgets }, save, back() {} }));
  await tile("Move down");
  await tile("Add film widget");
  await tile("Add question widget");
  await screen.findByText(/That’s all/);
  await tile("Save widgets");
  // Blank widgets are not sent, because the gateway rejects them.
  expect(save.mock.calls[0][0]).toMatchObject({
    Name: "Ari",
    Widgets: [Widgets[1], Widgets[0]],
  });
});
test("unknown widget kinds from a newer server are ignored", () => {
  show(h(Widgets, { list: [{ Kind: "game", Title: "Later", Body: "" }] }));
  expect(screen.queryByText("Later")).toBeNull();
});
test("match avatars and cards share one download of the main photo", async () => {
  show(
    h(React.Fragment, null, h(Avatar, { p: server }), h(Cover, { p: server })),
  );
  await waitFor(() =>
    expect(screen.UNSAFE_getAllByType(Image)).toHaveLength(2),
  );
  // Two views of one photo share a download.
  expect(request.mock.calls).toEqual([["/photos/a?link=1"]]);
});
test("the first look shows the photo, place and shared taste but no story", async () => {
  const p = {
    ...server,
    Country: "Spain",
    Bio: "A long story",
    Score: 40,
    Shared: ["Björk"],
    Tags: { artists: ["Björk"] },
  };
  show(h(Cover, { p }));
  await waitFor(() =>
    expect(screen.UNSAFE_getAllByType(Image)).toHaveLength(1),
  );
  expect(screen.getByText("Ari")).toBeTruthy();
  expect(screen.getByText("Spain")).toBeTruthy();
  expect(screen.getByText(/40% taste overlap/)).toBeTruthy();
  expect(screen.getByText("Björk")).toBeTruthy();
  expect(screen.queryByText(/A long story|@/)).toBeNull();
});
test("answers the app no longer asks for stay off profiles", () => {
  const p = {
    ...server,
    Country: "Spain",
    City: "Bilbao",
    Prompt: "A film for rain",
    Tags: { artists: ["Björk"], languages: ["Basque"] },
  };
  show(h(React.Fragment, null, h(Card, { p }), h(Cover, { p })));
  expect(screen.getAllByText(/Spain/)).toHaveLength(2);
  expect(screen.getAllByText("Björk").length).toBeGreaterThan(0);
  expect(screen.queryByText(/Bilbao|film for rain|anguages|Basque/)).toBeNull();
});
test("full profiles page through photos without refetching them", async () => {
  show(h(Card, { p: server }));
  await screen.findByLabelText("Photo 1 of 3, Ari");
  expect(screen.getByText("1 / 3")).toBeTruthy();
  await screen.findByText("1 / 3");
  await act(async () => cache.invalidateQueries());
  expect(
    request.mock.calls.filter((c) => c[0] === "/photos/a?link=1"),
  ).toHaveLength(1);
});
test("a link that came with a list shows the photo without asking for it", async () => {
  const p = { ...server, Photo: "https://signed.test/a?1" };
  keepPhotos(cache, [p]);
  // A new link must not look like a change to the person.
  expect(p).toEqual(server);
  show(h(Avatar, { p }));
  expect(screen.UNSAFE_getByType(Image).props.source.uri).toBe(
    "https://signed.test/a?1",
  );
  // The next list must not make it download again.
  act(() =>
    keepPhotos(cache, [{ ...server, Photo: "https://signed.test/a?2" }]),
  );
  expect(screen.UNSAFE_getByType(Image).props.source.uri).toBe(
    "https://signed.test/a?1",
  );
  expect(request).not.toHaveBeenCalled();
});
test("a newer link replaces one that is about to expire", () => {
  cache.setQueryData(["photo", "a"], "https://signed.test/a?1", {
    updatedAt: Date.now() - 601_000,
  });
  keepPhotos(cache, [{ ...server, Photo: "https://signed.test/a?2" }]);
  expect(cache.getQueryData(["photo", "a"])).toBe("https://signed.test/a?2");
  // Inline photos never expire.
  cache.setQueryData(["photo", "b"], "data:image/jpeg;base64,x", {
    updatedAt: 1,
  });
  keepPhotos(cache, [{ ...server, Photos: ["b"], Photo: "https://x.test" }]);
  expect(cache.getQueryData(["photo", "b"])).toBe("data:image/jpeg;base64,x");
});
test("idle photos are evicted oldest first", () => {
  ["old", "mid", "new"].forEach((id, i) =>
    cache.setQueryData(["photo", id], "x".repeat(10), { updatedAt: i + 1 }),
  );
  cache.setQueryData(["me"], server);
  trimPhotos(cache, 20);
  expect(cache.getQueryData(["photo", "old"])).toBeUndefined();
  expect(cache.getQueryData(["photo", "new"])).toBeDefined();
  expect(cache.getQueryData(["me"])).toBeDefined();
});
test("encoding bounds dimensions and lowers quality until it fits", async () => {
  mockImage.saveAsync
    .mockResolvedValueOnce({ uri: "big", base64: "x".repeat(1_500_000) })
    .mockResolvedValueOnce({ uri: "ok", base64: "x".repeat(800_000) });
  expect((await encode("source")).uri).toBe("ok");
  expect(mockManipulate.mock.calls[0][1]).toEqual({
    maxWidth: 1440,
    maxHeight: 1440,
  });
  mockImage.saveAsync.mockResolvedValue({
    uri: "big",
    base64: "x".repeat(1_500_000),
  });
  await expect(encode("source")).rejects.toThrow("too detailed");
});
