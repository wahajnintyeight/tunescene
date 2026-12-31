// The report and block sheet on its own: one step at a time, nothing sent early.
const React = require("react");
const { render, fireEvent, cleanup } = require("@testing-library/react-native");
jest.mock(
  "react-native-safe-area-context",
  () => require("react-native-safe-area-context/jest/mock").default,
);
jest.mock("react-native-reanimated", () => require("./motion"));
jest.mock(
  "lucide-react-native",
  () => new Proxy({}, { get: () => () => null }),
);
jest.mock("../src/People", () => ({ Avatar: () => null }));
const { Safety } = require("../src/Safety");

const p = { ID: "p1", Name: "Tala", Handle: "tala" };
let close, report, block, screen;
function open(busy = false) {
  close = jest.fn();
  report = jest.fn();
  block = jest.fn();
  screen = render(
    <Safety p={p} busy={busy} close={close} report={report} block={block} />,
  );
}
const press = (label) => fireEvent.press(screen.getByLabelText(label));
afterEach(cleanup);

test("opens on the two choices, with nothing to confirm yet", () => {
  open();
  expect(screen.getByText("Tala")).toBeTruthy();
  expect(screen.getByLabelText("Report")).toBeTruthy();
  expect(screen.getByLabelText("Block")).toBeTruthy();
  expect(screen.queryByText("Submit report")).toBeNull();
  expect(screen.queryByLabelText("Confirm block")).toBeNull();
});
test("a report waits for a reason, then sends it with the details", () => {
  open();
  press("Report");
  fireEvent.press(screen.getByText("Submit report"));
  expect(report).not.toHaveBeenCalled();
  press("Something else");
  expect(
    screen.getByLabelText("Something else").props.accessibilityState.selected,
  ).toBe(true);
  // Choosing again moves the choice rather than adding to it.
  press("Fake profile");
  expect(
    screen.getByLabelText("Something else").props.accessibilityState.selected,
  ).toBe(false);
  fireEvent.press(screen.getByText("Submit report"));
  expect(report).toHaveBeenLastCalledWith("Fake profile");
  fireEvent.changeText(screen.getByLabelText("Details (optional)"), "  Test  ");
  fireEvent.press(screen.getByText("Submit report"));
  expect(report).toHaveBeenLastCalledWith("Fake profile: Test");
  expect(close).not.toHaveBeenCalled();
});
test("going back keeps the choice made and sends nothing", () => {
  open();
  press("Report");
  press("Under 18");
  press("Back to options");
  expect(screen.getByLabelText("Block")).toBeTruthy();
  expect(screen.queryByText("Submit report")).toBeNull();
  press("Report");
  expect(
    screen.getByLabelText("Under 18").props.accessibilityState.selected,
  ).toBe(true);
  expect(report).not.toHaveBeenCalled();
});
test("blocking says what happens and only then blocks", () => {
  open();
  press("Block");
  expect(screen.getByText("Block Tala?")).toBeTruthy();
  expect(screen.getByText(/your chat\s+disappears for both/)).toBeTruthy();
  expect(block).not.toHaveBeenCalled();
  press("Confirm block");
  expect(block).toHaveBeenCalledTimes(1);
});
test("cancel and a tap outside both leave without doing anything", () => {
  open();
  fireEvent.press(screen.getByText("Cancel"));
  // Screen readers skip it, since the sheet itself is the modal.
  fireEvent.press(screen.getByLabelText("Dismiss", { hidden: true }));
  expect(close).toHaveBeenCalledTimes(2);
  expect(report).not.toHaveBeenCalled();
  expect(block).not.toHaveBeenCalled();
});
test("while one is being sent, neither can be sent again", () => {
  open(true);
  press("Report");
  press("Spam or scam");
  fireEvent.press(screen.getByText("Submit report"));
  press("Back to options");
  press("Block");
  press("Confirm block");
  expect(report).not.toHaveBeenCalled();
  expect(block).not.toHaveBeenCalled();
});
