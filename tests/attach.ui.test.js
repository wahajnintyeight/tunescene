const { renderHook, act, waitFor } = require("@testing-library/react-native");
let mockSerial = 0;
jest.mock("expo-crypto", () => ({ randomUUID: () => `uuid-${++mockSerial}` }));
const mockUpload = jest.fn();
jest.mock("expo-file-system/legacy", () => ({
  uploadAsync: (...args) => mockUpload(...args),
  FileSystemUploadType: { BINARY_CONTENT: 0 },
}));
jest.mock("expo-image-manipulator", () => ({}));
const { HTTPError } = require("../src/auth");
const { upload, checkFile } = require("../src/attach");
const { useOutbox } = require("../src/outbox");
const file = {
  uri: "file://a",
  name: "a.pdf",
  type: "application/pdf",
  size: 10,
};
const session = { get: async () => "token", closed: false };
const ok = (id = "id") => ({
  status: 200,
  body: JSON.stringify({ ID: id }),
  headers: {},
});
beforeEach(() => {
  mockSerial = 0;
  mockUpload.mockReset();
  mockUpload.mockResolvedValue(ok());
});
async function failed(hook) {
  await waitFor(() =>
    expect(hook.result.current.items[0].state).toBe("failed"),
  );
}
async function sent(hook, index = 0) {
  await waitFor(() =>
    expect(hook.result.current.items[index].state).toBe("sent"),
  );
}
test("uploads before action, retains reply, and queues following text", async () => {
  let release;
  mockUpload.mockImplementation(
    () =>
      new Promise((resolve) => {
        release = resolve;
      }),
  );
  const request = jest.fn(async () => {});
  const hook = renderHook(() => useOutbox(request, () => {}, session));
  act(() => {
    hook.result.current.add("p", "caption", 7, file);
    hook.result.current.add("p", "next");
  });
  await waitFor(() => expect(mockUpload).toHaveBeenCalledTimes(1));
  expect(request).not.toHaveBeenCalled();
  await act(async () => release(ok()));
  await sent(hook, 1);
  expect(request.mock.calls.map((x) => x[2].Body)).toEqual(["caption", "next"]);
  expect(request.mock.calls[0][2]).toMatchObject({
    Attachment: "id",
    ReplyTo: 7,
    Nonce: "uuid-1",
  });
});
test("upload failure retries the same upload nonce", async () => {
  mockUpload.mockRejectedValueOnce(Error("network"));
  const request = jest.fn(async () => {});
  const hook = renderHook(() => useOutbox(request, () => {}, session));
  act(() => hook.result.current.add("p", "", undefined, file));
  await failed(hook);
  act(() => hook.result.current.retry(hook.result.current.items[0]));
  await sent(hook);
  expect(mockUpload.mock.calls[0][2].headers["X-Upload-Nonce"]).toBe(
    mockUpload.mock.calls[1][2].headers["X-Upload-Nonce"],
  );
});
test("action failure retries without uploading again", async () => {
  const request = jest
    .fn()
    .mockRejectedValueOnce(Error("network"))
    .mockResolvedValue(undefined);
  const hook = renderHook(() => useOutbox(request, () => {}, session));
  act(() => hook.result.current.add("p", "", undefined, file));
  await failed(hook);
  act(() => hook.result.current.retry(hook.result.current.items[0]));
  await sent(hook);
  expect(mockUpload).toHaveBeenCalledTimes(1);
});
test("expired attachment is restaged with a new upload nonce and same message nonce", async () => {
  const request = jest
    .fn()
    .mockRejectedValueOnce(Error("network"))
    .mockRejectedValueOnce(new HTTPError(404, "expired"))
    .mockResolvedValue(undefined);
  const hook = renderHook(() => useOutbox(request, () => {}, session));
  act(() => hook.result.current.add("p", "", undefined, file));
  await failed(hook);
  act(() => hook.result.current.retry(hook.result.current.items[0]));
  await sent(hook);
  expect(mockUpload).toHaveBeenCalledTimes(2);
  expect(mockUpload.mock.calls[0][2].headers["X-Upload-Nonce"]).not.toBe(
    mockUpload.mock.calls[1][2].headers["X-Upload-Nonce"],
  );
  expect(new Set(request.mock.calls.map((x) => x[2].Nonce)).size).toBe(1);
});
test("upload 409 retries with a new nonce", async () => {
  mockUpload.mockResolvedValueOnce({ status: 409 });
  const request = jest.fn(async () => {});
  const hook = renderHook(() => useOutbox(request, () => {}, session));
  act(() => hook.result.current.add("p", "", undefined, file));
  await sent(hook);
  expect(mockUpload.mock.calls[0][2].headers["X-Upload-Nonce"]).not.toBe(
    mockUpload.mock.calls[1][2].headers["X-Upload-Nonce"],
  );
});
test("validates files and cleans and encodes names", async () => {
  expect(checkFile({ ...file, size: 10 * 1024 * 1024 + 1 })).toMatch(/10 MiB/);
  expect(checkFile({ ...file, type: "text/plain" })).toMatch(/JPEG/);
  expect(
    checkFile({ ...file, type: "image/png", width: 6000, height: 5000 }),
  ).toMatch(/24 megapixels/);
  await upload(session, "p", "n", { ...file, name: "a/\\\u0000 b.pdf" });
  expect(mockUpload.mock.calls[0][2].headers["X-File-Name"]).toBe("a%20b.pdf");
});
