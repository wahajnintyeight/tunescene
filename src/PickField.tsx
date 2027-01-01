import React from "react";
import { Pressable } from "react-native";
import type { LucideIcon } from "lucide-react-native";
import { Labelled, T, useColors } from "./ui";

// Looks like a text field, but opens a picker.
export function PickField({
  Icon,
  label,
  text,
  empty,
  hint,
  error,
  disabled,
  on,
}: {
  Icon: LucideIcon;
  label: string;
  text: string;
  // Shown until something is chosen.
  empty: string;
  hint?: string;
  error?: string;
  disabled?: boolean;
  on: () => void;
}) {
  const c = useColors();
  return (
    <Labelled label={label} hint={hint} error={error}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityValue={{ text: text || "Not chosen" }}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={on}
        style={({ pressed }) => ({
          backgroundColor: c.panel,
          borderRadius: 16,
          padding: 14,
          minHeight: 50,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          borderWidth: 1,
          borderColor: error ? c.rose : c.panel,
          opacity: disabled ? 0.6 : pressed ? 0.8 : 1,
        })}
      >
        <T tone={text ? "ink" : "muted"}>{text || empty}</T>
        <Icon size={18} color={c.muted} />
      </Pressable>
    </Labelled>
  );
}
