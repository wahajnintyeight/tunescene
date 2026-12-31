const React = require("react");
const {
  render,
  fireEvent,
  waitFor,
  cleanup,
  act,
} = require("@testing-library/react-native");
const { QueryClient, QueryClientProvider } = require("@tanstack/react-query");
jest.mock("react-native-reanimated", () => require("./motion"));
jest.mock("react-native-safe-area-context", () => ({
  ...jest.requireActual("react-native-safe-area-context"),
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock(
  "lucide-react-native",
  () => new Proxy({}, { get: () => () => null }),
);
jest.mock("expo-crypto", () => ({ randomUUID: () => "nonce" }));
jest.mock("expo-haptics", () => ({ selectionAsync: async () => {} }));
const mockCopy = jest.fn(async () => {});
jest.mock("expo-clipboard", () => ({
  setStringAsync: (...args) => mockCopy(...args),
}));
const mockRoom = { visible: false, change: jest.fn(), stop: jest.fn() };
jest.mock("../src/room", () => ({ useRoom: () => mockRoom }));
const { Chat } = require("../src/Chat");
const { useOutbox } = require("../src/outbox");
const { questionFor, join, answer } = require("../src/ask");
const me = { ID: "me", Name: "Me", Handle: "me", Tags: {} };
const peer = { ID: "peer", Name: "Peer", Handle: "peer", Tags: {} };
const event = (Seq, Sender, Body, extra = {}) => ({
  Seq,
  Sender,
  Body,
  Kind: "message",
  Peer: "peer",
  Room: "",
  Created: "2025-01-01T00:00:00Z",
  ...extra,
});
let request, cache, host, leave;
function setup(events, suppliedOutbox) {
  request = jest.fn(async (path) =>
    path.startsWith("/events") ? events : undefined,
  );
  cache = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  host = {};
  leave = join(host);
  function Screen() {
    const normalOutbox = useOutbox(request, () => {});
    const outbox = suppliedOutbox || normalOutbox;
    return (
      <Chat
        peer={peer}
        me={me}
        request={request}
        outbox={outbox}
        send={async () => {}}
        back={() => {}}
        profile={() => {}}
        protect={jest.fn()}
      />
    );
  }
  return render(
    <QueryClientProvider client={cache}>
      <Screen />
    </QueryClientProvider>,
  );
}
afterEach(() => {
  cleanup();
  leave?.();
  cache?.clear();
  mockCopy.mockClear();
});
test("attachment drawer offers three actions and link cards open the message URL", async () => {
  const { Linking } = require("react-native");
  const open = jest.spyOn(Linking, "openURL").mockResolvedValue();
  const screen = setup([event(1, "peer", "Look https://example.com/music")]);
  await screen.findByLabelText("Open link to example.com");
  fireEvent.press(screen.getByLabelText("Open link to example.com"));
  expect(open).toHaveBeenCalledWith("https://example.com/music");
  fireEvent.press(screen.getByLabelText("Attach"));
  expect(screen.getByLabelText("Photo library")).toBeTruthy();
  expect(screen.getByLabelText("Camera")).toBeTruthy();
  expect(screen.getByLabelText("PDF")).toBeTruthy();
  fireEvent.press(screen.getByLabelText("Close attachments"));
  expect(screen.queryByLabelText("Camera")).toBeNull();
  open.mockRestore();
});
test("menus distinguish own, other and deleted messages; copy and delete confirmation", async () => {
  const screen = setup([
    event(3, "me", "Mine"),
    event(2, "peer", "Theirs"),
    event(1, "peer", "Message deleted", { Deleted: true }),
  ]);
  await screen.findByLabelText("Mine");
  fireEvent(screen.getByLabelText("Mine"), "longPress");
  expect(screen.getByLabelText("Delete")).toBeTruthy();
  expect(screen.queryByLabelText("Report")).toBeNull();
  fireEvent.press(screen.getByLabelText("Copy"));
  expect(mockCopy).toHaveBeenCalledWith("Mine");
  fireEvent(screen.getByLabelText("Theirs"), "longPress");
  expect(screen.getByLabelText("Report")).toBeTruthy();
  expect(screen.queryByLabelText("Delete")).toBeNull();
  fireEvent.press(screen.getByLabelText("Report"));
  fireEvent(screen.getByLabelText("Message deleted"), "longPress");
  expect(screen.queryByText("Message options")).toBeNull();
  fireEvent(screen.getByLabelText("Mine"), "longPress");
  fireEvent.press(screen.getByLabelText("Delete"));
  const q = questionFor(host);
  expect(q.message).toContain("deleted for everyone");
  answer(
    q,
    q.choices.find((x) => x.text === "Delete"),
  );
  await waitFor(() =>
    expect(request).toHaveBeenCalledWith(
      "/action",
      "POST",
      expect.objectContaining({ Kind: "message-delete", Target: 3 }),
    ),
  );
});
test("reactions add, replace, remove and roll back on failure", async () => {
  const screen = setup([event(1, "me", "Hello")]);
  await screen.findByLabelText("Hello");
  async function choose(emoji) {
    fireEvent(screen.getByLabelText("Hello"), "longPress");
    fireEvent.press(screen.getByLabelText("React " + emoji));
    await waitFor(() =>
      expect(request).toHaveBeenCalledWith(
        "/action",
        "POST",
        expect.objectContaining({
          Kind: "message-reaction",
          Body: emoji,
          Target: 1,
        }),
      ),
    );
  }
  await choose("👍");
  await screen.findByLabelText("Remove reaction 👍");
  await choose("🔥");
  await screen.findByLabelText("Remove reaction 🔥");
  await act(async () => {});
  fireEvent.press(screen.getByLabelText("Remove reaction 🔥"));
  await waitFor(() =>
    expect(
      cache.getQueryData(["events", "peer"]).pages[0][0].Reactions.me,
    ).toBeUndefined(),
  );
  request.mockImplementationOnce(async () => {
    throw Error("offline");
  });
  await choose("😢");
  await waitFor(() =>
    expect(
      cache.getQueryData(["events", "peer"]).pages[0][0].Reactions.me,
    ).toBeUndefined(),
  );
  const q = questionFor(host);
  if (q) answer(q, q.choices[0]);
});
test("the plus offers more emoji, and one of them can be taken back", async () => {
  const screen = setup([event(1, "peer", "Hello")]);
  await screen.findByLabelText("Hello");
  const mine = () =>
    cache.getQueryData(["events", "peer"]).pages[0][0].Reactions?.me;
  fireEvent(screen.getByLabelText("Hello"), "longPress");
  fireEvent.press(screen.getByLabelText("More reactions"));
  expect(screen.queryByLabelText("Reply")).toBeNull();
  fireEvent.press(screen.getByLabelText("Music and fun"));
  fireEvent.press(screen.getByLabelText("React 🎧"));
  await waitFor(() => expect(mine()).toBe("🎧"));
  expect(request).toHaveBeenCalledWith(
    "/action",
    "POST",
    expect.objectContaining({ Body: "🎧", Target: 1 }),
  );
  expect(screen.queryByLabelText("Music and fun")).toBeNull();
  await act(async () => {});
  fireEvent(screen.getByLabelText("Hello"), "longPress");
  fireEvent.press(screen.getByLabelText("React 🎧"));
  await waitFor(() => expect(mine()).toBeUndefined());
});
test("reactions sit over the bubble, or under it when there is no space", () => {
  const { popTop } = require("../src/ReactionPicker");
  expect(popTop({ y: 400, height: 60, room: 700 })).toBe(342);
  expect(popTop({ y: 80, height: 60, room: 700 })).toBe(146);
  expect(popTop({ y: 20, height: 900, room: 700 })).toBe(62);
});
test("reply survives a failed send and retry", async () => {
  const screen = setup([event(1, "me", "Original")]);
  await screen.findByLabelText("Original");
  fireEvent(screen.getByLabelText("Original"), "longPress");
  fireEvent.press(screen.getByLabelText("Reply"));
  expect(screen.getByLabelText("Cancel reply")).toBeTruthy();
  request.mockImplementationOnce(async () => {
    throw Error("offline");
  });
  fireEvent.changeText(screen.getByLabelText("Message"), "Answer");
  fireEvent.press(screen.getByLabelText("Send"));
  await screen.findByText("Not sent. Tap to fix");
  fireEvent.press(screen.getByText("Not sent. Tap to fix"));
  const q = questionFor(host);
  await act(async () =>
    answer(
      q,
      q.choices.find((x) => x.text === "Try again"),
    ),
  );
  await waitFor(() =>
    expect(
      request.mock.calls.filter((x) => x[2]?.Kind === "message"),
    ).toHaveLength(2),
  );
  expect(
    request.mock.calls
      .filter((x) => x[2]?.Kind === "message")
      .map((x) => x[2].ReplyTo),
  ).toEqual([1, 1]);
});
test("the composer reports typing and shows theirs", async () => {
  mockRoom.visible = true;
  const screen = setup([event(1, "peer", "Hello")]);
  await screen.findByLabelText("Peer is typing");
  mockRoom.visible = false;
  const box = screen.getByLabelText("Message");
  fireEvent.changeText(box, "Hi");
  expect(mockRoom.change).toHaveBeenLastCalledWith("Hi");
  mockRoom.stop.mockClear();
  fireEvent(box, "blur");
  expect(mockRoom.stop).toHaveBeenCalledTimes(1);
  await act(async () => fireEvent.press(screen.getByLabelText("Send")));
  expect(mockRoom.stop).toHaveBeenCalledTimes(2);
});

test("photo loads, retries and opens a full screen viewer", async () => {
  const screen = setup([
    event(4, "peer", "Caption", {
      Attachment: { ID: "a", Name: "a.jpg", Type: "image/jpeg", Size: 100 },
    }),
  ]);
  request.mockImplementation(async (path) =>
    path.startsWith("/events")
      ? [
          event(4, "peer", "Caption", {
            Attachment: {
              ID: "a",
              Name: "a.jpg",
              Type: "image/jpeg",
              Size: 100,
            },
          }),
        ]
      : { URL: "https://example.test/photo" },
  );
  const photo = await screen.findByLabelText("Photo from Peer");
  await waitFor(() => expect(request).toHaveBeenCalledWith("/attachments/4"));
  expect(screen.getByText("Caption")).toBeTruthy();
  const image = await waitFor(() =>
    screen.UNSAFE_getByType(require("react-native").Image),
  );
  expect(image.props.source.uri).toBe("https://example.test/photo");
  fireEvent(image, "error");
  await waitFor(() =>
    expect(
      request.mock.calls.filter((x) => x[0] === "/attachments/4").length,
    ).toBeGreaterThan(1),
  );
  fireEvent(image, "error");
  fireEvent.press(await screen.findByLabelText("Retry photo from Peer"));
  await waitFor(() =>
    expect(
      request.mock.calls.filter((x) => x[0] === "/attachments/4").length,
    ).toBeGreaterThan(2),
  );
  fireEvent.press(screen.getByLabelText("Photo from Peer"));
  expect(screen.getByLabelText("Full photo")).toBeTruthy();
  fireEvent(
    screen.UNSAFE_getByType(require("react-native").Modal),
    "requestClose",
  );
  expect(screen.queryByLabelText("Full photo")).toBeNull();
});

test("PDF opens a fresh link and menu actions respect captions and deletion", async () => {
  const attachment = {
    ID: "p",
    Name: "notes.pdf",
    Type: "application/pdf",
    Size: 1200000,
  };
  const screen = setup([
    event(3, "me", "", { Attachment: attachment }),
    event(2, "peer", "caption", { Attachment: attachment }),
    event(1, "peer", "", { Deleted: true, Attachment: attachment }),
  ]);
  request.mockImplementation(async (path) =>
    path.startsWith("/events")
      ? [
          event(3, "me", "", { Attachment: attachment }),
          event(2, "peer", "caption", { Attachment: attachment }),
          event(1, "peer", "", { Deleted: true, Attachment: attachment }),
        ]
      : { URL: "https://example.test/file" },
  );
  const openURL = jest
    .spyOn(require("react-native").Linking, "openURL")
    .mockResolvedValue();
  const rows = await screen.findAllByLabelText("notes.pdf, 1.2 MB");
  expect(rows).toHaveLength(2);
  fireEvent.press(rows[0]);
  await waitFor(() =>
    expect(openURL).toHaveBeenCalledWith("https://example.test/file"),
  );
  fireEvent(rows[0], "longPress");
  expect(screen.getByLabelText("Open")).toBeTruthy();
  expect(screen.queryByLabelText("Copy")).toBeNull();
  fireEvent.press(screen.getByLabelText("Open"));
  await waitFor(() => expect(openURL).toHaveBeenCalledTimes(2));
  fireEvent(rows[1], "longPress");
  fireEvent.press(screen.getByLabelText("Copy"));
  expect(mockCopy).toHaveBeenCalledWith("caption");
  expect(request).not.toHaveBeenCalledWith("/attachments/1");
  openURL.mockRestore();
});

test("attachments preview, caption, removal, cancellation, validation and reply", async () => {
  const media = require("../src/media"),
    attach = require("../src/attach");
  const file = {
    uri: "file:///photo.jpg",
    name: "photo.jpg",
    type: "image/jpeg",
    size: 500,
  };
  const pdf = {
    uri: "file:///paper.pdf",
    name: "paper.pdf",
    type: "application/pdf",
    size: 1500,
  };
  const browse = jest.spyOn(media, "browse").mockResolvedValue([file.uri]);
  const prepare = jest.spyOn(attach, "prepareImage").mockResolvedValue(file);
  const pick = jest.spyOn(media, "pickPDF").mockResolvedValue(pdf);
  const outbox = {
    items: [],
    drafts: {},
    add: jest.fn(),
    retry: jest.fn(),
    drop: jest.fn(),
  };
  const screen = setup([event(1, "peer", "Hello")], outbox);
  await screen.findByLabelText("Hello");
  const choose = async (label) => {
    fireEvent.press(screen.getByLabelText("Attach"));
    fireEvent.press(screen.getByLabelText(label));
    await act(async () => {});
  };
  await choose("Photo library");
  expect(prepare).toHaveBeenCalled();
  expect(screen.getByLabelText("Selected photo")).toBeTruthy();
  fireEvent.changeText(screen.getByLabelText("Message"), "caption");
  fireEvent.press(screen.getByLabelText("Send"));
  expect(outbox.add).toHaveBeenLastCalledWith(
    "peer",
    "caption",
    undefined,
    file,
  );
  await choose("Photo library");
  fireEvent.press(screen.getByLabelText("Send"));
  expect(outbox.add).toHaveBeenLastCalledWith("peer", "", undefined, file);
  await choose("PDF");
  expect(screen.getByText("paper.pdf")).toBeTruthy();
  fireEvent.press(screen.getByLabelText("Remove attachment"));
  expect(screen.queryByText("paper.pdf")).toBeNull();
  pick.mockResolvedValueOnce(undefined);
  await choose("PDF");
  expect(screen.queryByText("paper.pdf")).toBeNull();
  pick.mockResolvedValueOnce({ ...pdf, size: 11 * 1024 * 1024 });
  await choose("PDF");
  expect(questionFor(host).message).toContain("10 MiB");
  answer(questionFor(host), questionFor(host).choices[0]);
  fireEvent(screen.getByLabelText("Hello"), "longPress");
  fireEvent.press(screen.getByLabelText("Reply"));
  await choose("PDF");
  fireEvent.press(screen.getByLabelText("Send"));
  expect(outbox.add).toHaveBeenLastCalledWith("peer", "", 1, pdf);
  browse.mockRestore();
  prepare.mockRestore();
  pick.mockRestore();
});

test("failed attachment bubble offers retry", async () => {
  const file = {
    uri: "file:///x",
    name: "x.pdf",
    type: "application/pdf",
    size: 100,
  };
  const item = {
    Nonce: "n",
    Peer: "peer",
    Body: "",
    Created: "2025-01-01T00:00:00Z",
    File: file,
    state: "failed",
  };
  const outbox = {
    items: [item],
    drafts: {},
    add: jest.fn(),
    retry: jest.fn(),
    drop: jest.fn(),
  };
  const screen = setup([], outbox);
  await screen.findByText("x.pdf");
  fireEvent.press(screen.getByText("Not sent. Tap to fix"));
  const q = questionFor(host);
  answer(
    q,
    q.choices.find((x) => x.text === "Try again"),
  );
  expect(outbox.retry).toHaveBeenCalledWith(item);
});
test("attach is hidden during a session", async () => {
  const screen = setup([
    event(2, "peer", "", { Kind: "join", Room: "room" }),
    event(1, "peer", "Mixed", { Kind: "invite", Room: "room" }),
  ]);
  fireEvent.press(await screen.findByLabelText("Open session"));
  expect(screen.queryByLabelText("Attach")).toBeNull();
});
