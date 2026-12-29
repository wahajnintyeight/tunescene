process.env.EXPO_PUBLIC_FIREBASE_KEY = "key";
process.env.EXPO_PUBLIC_GATEWAY = "https://gateway.test";
const mockStore = {};
jest.mock("expo-secure-store", () => ({
  setItemAsync: jest.fn(async (k, v) => {
    mockStore[k] = v;
  }),
  getItemAsync: jest.fn(async (k) => mockStore[k]),
  deleteItemAsync: jest.fn(async (k) => {
    delete mockStore[k];
  }),
}));
jest.mock("expo-crypto", () => ({}));
jest.mock("expo-apple-authentication", () => ({}));
const {
  emailLogin,
  emailError,
  resetPassword,
  refreshConfirmed,
} = require("../src/email");
const { Session } = require("../src/auth");
const response = (body, ok = true) => ({ ok, json: async () => body });
beforeEach(() => {
  for (const k of Object.keys(mockStore)) delete mockStore[k];
});
test("signup stores only the refresh token and requests verification", async () => {
  global.fetch = jest
    .fn()
    .mockResolvedValueOnce(
      response({ localId: "u", idToken: "id", refreshToken: "refresh" }),
    )
    .mockResolvedValueOnce(response({}));
  const result = await emailLogin(" a@b.com ", " password ", true);
  expect(result.verified).toBe(false);
  expect(mockStore).toEqual({ "social.refresh": "refresh" });
  expect(JSON.parse(fetch.mock.calls[0][1].body)).toMatchObject({
    email: "a@b.com",
    password: " password ",
  });
  expect(
    fetch.mock.calls.every(([url]) => !url.startsWith("https://gateway.test")),
  ).toBe(true);
});
test("sign in checks verification and confirmation refreshes the token", async () => {
  global.fetch = jest
    .fn()
    .mockResolvedValueOnce(
      response({ localId: "u", idToken: "old", refreshToken: "refresh" }),
    )
    .mockResolvedValueOnce(
      response({ users: [{ email: "a@b.com", emailVerified: false }] }),
    )
    .mockResolvedValueOnce(
      response({ user_id: "u", id_token: "new", refresh_token: "refresh2" }),
    );
  const result = await emailLogin("a@b.com", "password", false);
  expect(result.verified).toBe(false);
  await refreshConfirmed(result.session);
  expect(result.session.token).toBe("new");
  expect(fetch.mock.calls[2][0]).toContain("securetoken.googleapis.com");
});
test("failed verification email leaves account usable for resend", async () => {
  global.fetch = jest
    .fn()
    .mockResolvedValueOnce(
      response({ localId: "u", idToken: "id", refreshToken: "refresh" }),
    )
    .mockResolvedValueOnce(response({}, false));
  expect((await emailLogin("a@b.com", "password", true)).sent).toBe(false);
});
test("reset does not reveal missing accounts", async () => {
  global.fetch = jest
    .fn()
    .mockResolvedValue(
      response({ error: { message: "EMAIL_NOT_FOUND" } }, false),
    );
  await expect(resetPassword("a@b.com")).resolves.toBeUndefined();
});
test.each([
  ["EMAIL_EXISTS", /Google/],
  ["INVALID_LOGIN_CREDENTIALS", /incorrect/],
  ["EMAIL_NOT_FOUND", /incorrect/],
  ["INVALID_PASSWORD", /incorrect/],
  ["INVALID_EMAIL", /valid email/],
  ["WEAK_PASSWORD : details", /8 characters/],
  ["TOO_MANY_ATTEMPTS_TRY_LATER", /later/],
  ["USER_DISABLED", /disabled/],
  ["OPERATION_NOT_ALLOWED", /isn’t available/],
  ["PASSWORD_LOGIN_DISABLED", /isn’t available/],
  ["NETWORK", /connection/],
  ["unknown", /wrong/],
])("maps %s safely", (code, message) => {
  expect(emailError(code)).toMatch(message);
});
test("logout works without Google", async () => {
  await expect(
    new Session({ localId: "u", idToken: "id" }).logout(),
  ).resolves.toBeUndefined();
});
