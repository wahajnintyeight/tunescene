import React from "react";
import { AppState, Keyboard, Platform, TextInput } from "react-native";

// Android can hand the back gesture to the keyboard, which passes it on to the
// text field it last served. Once that field is gone the gesture is lost, and
// back stays dead until the app is reopened. So a hidden field that never goes
// away takes over whenever typing ends.
let anchor: React.ComponentRef<typeof TextInput> | null = null;
export function rest() {
  // The field being typed in may be about to go, and a request to close the
  // keyboard would go with it. The hidden one makes that request instead, then
  // takes over again once the keyboard has closed.
  anchor?.focus();
  if (Keyboard.isVisible()) Keyboard.dismiss();
}
export function Rest() {
  React.useEffect(() => {
    if (Platform.OS !== "android") return;
    const hidden = Keyboard.addListener("keyboardDidHide", () =>
      anchor?.focus(),
    );
    // Android opens the keyboard for whatever field has focus when the app comes
    // back, this one included, so it lets go meanwhile.
    let timer: ReturnType<typeof setTimeout> | undefined,
      parked = false;
    const away = AppState.addEventListener("change", (state) => {
      clearTimeout(timer);
      if (state !== "active") {
        if (anchor?.isFocused()) {
          parked = true;
          anchor.blur();
        }
      } else if (parked)
        timer = setTimeout(() => {
          parked = false;
          if (!TextInput.State.currentlyFocusedInput()) anchor?.focus();
        }, 500);
    });
    return () => {
      clearTimeout(timer);
      hidden.remove();
      away.remove();
    };
  }, []);
  if (Platform.OS !== "android") return null;
  return (
    <TextInput
      ref={(field) => {
        anchor = field;
      }}
      value=""
      showSoftInputOnFocus={false}
      caretHidden
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      importantForAutofill="no"
      pointerEvents="none"
      style={{ position: "absolute", width: 1, height: 1, opacity: 0 }}
    />
  );
}
