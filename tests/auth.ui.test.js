// Runs without a network: Google and Firebase are stand-ins.
process.env.EXPO_PUBLIC_FIREBASE_KEY = "key";
process.env.EXPO_PUBLIC_GOOGLE_WEB_ID = "web";
process.env.EXPO_PUBLIC_GOOGLE_IOS_ID = "ios";
process.env.EXPO_PUBLIC_GATEWAY = "https://gateway.test";
jest.mock("expo", () => ({ isRunningInExpoGo: () => false }));
const mockSignIn = jest.fn();
jest.mock("@react-native-google-signin/google-signin", () => ({
  GoogleSignin: {
    configure() {},
    hasPlayServices: async () => true,
    signIn: mockSignIn,
  },
}));
jest.mock("expo-secure-store", () => ({}));
jest.mock("expo-crypto", () => ({}));
jest.mock("expo-apple-authentication", () => ({}));
const { identity, login, Session } = require("../src/auth");
const session = new Session({ localId: "u1", idToken: "t1" });
const answer = (body, ok = true) =>
  (global.fetch = jest.fn(async () => ({ ok, json: async () => body })));

test("sign-in problems are explained in plain words", async () => {
  for (const [code, message, shown] of [
    ["8", "INTERNAL_ERROR", /interrupted/],
    ["7", "NETWORK_ERROR", /connection/],
    ["10", "DEVELOPER_ERROR", /isn’t set up correctly/],
  ]) {
    mockSignIn.mockRejectedValueOnce(Object.assign(Error(message), { code }));
    await expect(login(false)).rejects.toThrow(shown);
  }
  mockSignIn.mockResolvedValueOnce({ type: "cancelled", data: null });
  await expect(login(false)).resolves.toBeNull();
});
test("reads the name and a larger Google photo for the signed-in account", async () => {
  answer({
    users: [
      {
        displayName: "Ana López",
        providerUserInfo: [
          {
            providerId: "google.com",
            photoUrl: "https://lh3.test/a/me=s96-c",
          },
        ],
      },
    ],
  });
  expect(await identity(session)).toEqual({
    name: "Ana López",
    photo: "https://lh3.test/a/me=s1024-c",
  });
  const [url, options] = fetch.mock.calls[0];
  expect(url).toMatch(/accounts:lookup\?key=key$/);
  expect(JSON.parse(options.body)).toEqual({ idToken: "t1" });
});
test("accounts without a Google profile give no suggestions", async () => {
  answer({ users: [{ providerUserInfo: [{ providerId: "apple.com" }] }] });
  expect(await identity(session)).toEqual({});
  answer({}, false);
  await expect(identity(session)).rejects.toThrow();
});
