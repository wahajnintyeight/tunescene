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

test("email is available when Google is not configured", () => {
  const enter = jest.fn();
  const screen = show({ enter });
  expect(screen.queryByLabelText("Continue with Google")).toBeNull();
  fireEvent.press(screen.getByText("Continue with email"));
  expect(enter).toHaveBeenCalledWith("email");
});

test("a pending sign-in blocks email", () => {
  const enter = jest.fn();
  const screen = show({ enter, pending: "google" });
  fireEvent.press(screen.getByText("Continue with email"));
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
