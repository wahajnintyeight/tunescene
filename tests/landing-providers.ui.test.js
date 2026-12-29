const mockEnv = { executionEnvironment: "standalone" };
jest.mock("expo-constants", () => ({
  __esModule: true,
  default: mockEnv,
  ExecutionEnvironment: { StoreClient: "storeClient" },
}));
jest.mock("expo-secure-store", () => ({}));
jest.mock("expo-crypto", () => ({}));
jest.mock("expo-apple-authentication", () => ({}));
const { Platform } = require("react-native");
// Which providers each build may offer.
function offered(where, ids) {
  mockEnv.executionEnvironment = where;
  process.env.EXPO_PUBLIC_FIREBASE_KEY = "key";
  process.env.EXPO_PUBLIC_GATEWAY = "https://gateway.test";
  process.env.EXPO_PUBLIC_GOOGLE_WEB_ID = ids.web ?? "";
  process.env.EXPO_PUBLIC_GOOGLE_IOS_ID = ids.ios ?? "";
  let x;
  jest.isolateModules(() => (x = require("../src/auth")));
  return [x.configured, x.googleAvailable, x.appleAvailable];
}
const ios = Platform.OS === "ios";
test("each build offers only what works in it", () => {
  expect(offered("storeClient", { web: "w", ios: "i" })).toEqual([
    true,
    false,
    false,
  ]);
  expect(offered("standalone", { web: "w", ios: "i" })).toEqual([
    true,
    true,
    ios,
  ]);
  expect(offered("standalone", { web: "w" })).toEqual([true, !ios, ios]);
  expect(offered("standalone", {})).toEqual([true, false, ios]);
});
