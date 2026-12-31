import { createContext, useContext } from "react";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";

// How far below the status bar a page starts, when something sits above it.
export const Lift = createContext(0);
// How far down the screen a page starts. Without it, the keyboard is measured
// from the wrong place and covers the page.
export function useLift() {
  const bar = useContext(SafeAreaInsetsContext)?.top ?? 0;
  return bar + useContext(Lift);
}
