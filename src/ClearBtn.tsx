import React from "react";
import { Pressable } from "react-native";
import { X } from "lucide-react-native";

// How much room to leave for it at the end of a field.
export const clearRoom = 48;
// Empties a search field. It sits over the end of the field, whose parent holds
// nothing else. The keyboard stays up for the next search.
export const ClearBtn = ({ color, on }: { color: string; on: () => void }) => (
  <Pressable
    accessibilityRole="button"
    accessibilityLabel="Clear search"
    onPress={on}
    style={({ pressed }) => ({
      position: "absolute",
      top: 0,
      bottom: 0,
      right: 0,
      width: clearRoom,
      alignItems: "center",
      justifyContent: "center",
      opacity: pressed ? 0.6 : 1,
    })}
  >
    <X size={18} color={color} />
  </Pressable>
);
