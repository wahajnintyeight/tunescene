const React = require("react");
const { render, fireEvent } = require("@testing-library/react-native");
const { Platform } = require("react-native");
const mockMotion = { reduce: false, repeat: jest.fn((x) => x) };
jest.mock("react-native-reanimated", () => ({
  ...require("./motion"),
  useReducedMotion: () => mockMotion.reduce,
  withRepeat: (x) => mockMotion.repeat(x),
}));
jest.mock(
  "lucide-react-native",
  () => new Proxy({}, { get: () => () => null }),
);
jest.mock("../src/Settings", () => ({ legal: [] }));
const { Landing } = require("../src/Landing");
const { login } = require("../src/auth");
const show = (props) =>
  render(
    React.createElement(Landing, {
      name: "Social",
      pending: "",
      retry: false,
      enter: () => {},
      ...props,
    }),
  );
beforeEach(() => {
  mockMotion.reduce = false;
  mockMotion.repeat.mockClear();
});

test("sign-in buttons show without credentials and explain the missing setup", async () => {
  const enter = jest.fn();
  const screen = show({ enter });
  fireEvent.press(screen.getByLabelText("Continue with Google"));
  expect(enter).toHaveBeenLastCalledWith("google");
  if (Platform.OS === "ios") {
    fireEvent.press(screen.getByLabelText("Continue with Apple"));
    expect(enter).toHaveBeenLastCalledWith("apple");
  } else expect(screen.queryByLabelText("Continue with Apple")).toBeNull();
  await expect(login(false)).rejects.toThrow(/isn’t set up/);
});

test("a pending sign-in blocks a second press", () => {
  const enter = jest.fn();
  const screen = show({ enter, pending: "google" });
  fireEvent.press(screen.getByLabelText("Continue with Google"));
  expect(enter).not.toHaveBeenCalled();
});

test("reduced motion keeps the artwork still", () => {
  show();
  expect(mockMotion.repeat).toHaveBeenCalled();
  mockMotion.repeat.mockClear();
  mockMotion.reduce = true;
  show();
  expect(mockMotion.repeat).not.toHaveBeenCalled();
});
