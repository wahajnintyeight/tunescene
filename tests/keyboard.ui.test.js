const React = require("react");
const { DeviceEventEmitter, Platform, StyleSheet } = require("react-native");
const { render, act, waitFor } = require("@testing-library/react-native");
const {
  SafeAreaInsetsContext,
} = require("react-native-safe-area-context/lib/commonjs");
jest.mock("react-native-reanimated", () => require("./motion"));
jest.mock(
  "lucide-react-native",
  () => new Proxy({}, { get: () => () => null }),
);
const { Lift } = require("../src/lift");
const { PageView, T } = require("../src/ui");

// A 600 tall page under a 30 tall status bar, with a player above it or not.
test.each([
  [0, 30 + 600 - 400],
  [80, 30 + 80 + 600 - 400],
])(
  "a page %i below the status bar ends at the keyboard",
  async (above, gap) => {
    const screen = render(
      <SafeAreaInsetsContext.Provider
        value={{ top: 30, bottom: 0, left: 0, right: 0 }}
      >
        <Lift.Provider value={above}>
          <PageView>
            <T>Page</T>
          </PageView>
        </Lift.Provider>
      </SafeAreaInsetsContext.Provider>,
    );
    const page = () => screen.toJSON();
    await act(async () => {
      page().props.onLayout({
        persist() {},
        nativeEvent: { layout: { x: 0, y: 0, width: 360, height: 600 } },
      });
    });
    await act(async () => {
      DeviceEventEmitter.emit(
        Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow",
        {
          endCoordinates: { screenX: 0, screenY: 400, width: 360, height: 270 },
        },
      );
    });
    await waitFor(() =>
      expect(StyleSheet.flatten(page().props.style).paddingBottom).toBe(gap),
    );
  },
);
