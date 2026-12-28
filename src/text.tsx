import React from "react";
import { StyleSheet, Text as Native, type TextProps } from "react-native";

// The bundled faces. Android picks a custom font by name, not by weight.
export const faces = {
  Figtree: require("@expo-google-fonts/figtree/400Regular/Figtree_400Regular.ttf"),
  "Figtree-SemiBold": require("@expo-google-fonts/figtree/600SemiBold/Figtree_600SemiBold.ttf"),
  "Figtree-Bold": require("@expo-google-fonts/figtree/700Bold/Figtree_700Bold.ttf"),
  Caveat: require("@expo-google-fonts/caveat/600SemiBold/Caveat_600SemiBold.ttf"),
};
// Text in Figtree. Write fontWeight as usual and it becomes the matching face.
export function Text({ style, ...props }: TextProps) {
  const { fontWeight, ...rest } = StyleSheet.flatten(style) ?? {};
  const fontFamily =
    fontWeight === "700" || fontWeight === "bold"
      ? "Figtree-Bold"
      : fontWeight === "600"
        ? "Figtree-SemiBold"
        : "Figtree";
  return <Native {...props} style={{ fontFamily, ...rest }} />;
}
