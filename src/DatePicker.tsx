import React, { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Calendar } from "lucide-react-native";
import { months, spelledDate } from "./model";
import { Btn, Dialog, Labelled, T, useColors } from "./ui";

const oldest = 1900;
const row = 48;
type Part = "day" | "month" | "year";

// "1997-03-04" as [1997, 3, 4]. Anything else starts the picker empty.
function read(value: string) {
  const d = new Date(value + "T00:00:00Z");
  return /^\d{4}-\d\d-\d\d$/.test(value) &&
    !isNaN(+d) &&
    d.toISOString().startsWith(value)
    ? value.split("-").map(Number)
    : [0, 0, 0];
}
// Until a year is chosen, February keeps its leap day.
const daysIn = (year: number, month: number) =>
  month ? new Date(Date.UTC(year || 2000, month, 0)).getUTCDate() : 31;

// Looks like a text field, but opens the picker.
export function DateField({
  label,
  value,
  hint,
  error,
  disabled,
  on,
}: {
  label: string;
  value: string;
  hint?: string;
  error?: string;
  disabled?: boolean;
  on: () => void;
}) {
  const c = useColors();
  const text = read(value)[0] ? spelledDate(value) : "";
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
          borderRadius: 12,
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
        <T tone={text ? "ink" : "muted"}>{text || "Choose a date"}</T>
        <Calendar size={18} color={c.muted} />
      </Pressable>
    </Labelled>
  );
}

function Cell({
  children,
  label,
  width,
  selected,
  on,
}: {
  children: React.ReactNode;
  label: string;
  width: `${number}%`;
  selected: boolean;
  on: () => void;
}) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={on}
      style={({ pressed }) => ({
        width,
        height: row,
        justifyContent: "center",
        alignItems: "center",
        borderRadius: 12,
        backgroundColor: selected ? c.accent : "transparent",
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <T bold={selected} tone={selected ? "on" : "ink"}>
        {children}
      </T>
    </Pressable>
  );
}

// Year, then month, then day, all by tapping. Nothing is typed.
export function DatePicker({
  title,
  value,
  error,
  pick,
  close,
}: {
  title: string;
  value: string;
  error?: string;
  pick: (value: string) => void;
  close: () => void;
}) {
  const c = useColors();
  const [[year, month, day], set] = useState(() => read(value));
  const [view, show] = useState<Part>(day ? "day" : "year");
  const thisYear = new Date().getFullYear();
  const years = Array.from(
    { length: thisYear - oldest + 1 },
    (_, i) => thisYear - i,
  );
  // A day the new month lacks is cleared, never silently moved.
  function choose(y: number, m: number, d: number, then: Part) {
    set([y, m, d > daysIn(y, m) ? 0 : d]);
    show(then);
  }
  const done = year && month && day;
  const result = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const tabs = [
    ["day", day ? String(day) : "Day"],
    ["month", month ? months[month - 1] : "Month"],
    ["year", year ? String(year) : "Year"],
  ] as const;
  return (
    <Dialog onClose={close}>
      <T size={20}>{title}</T>
      {!!error && (!done || result === value) && (
        <T size={14} tone="rose">
          {error}
        </T>
      )}
      <View
        style={{
          flexDirection: "row",
          backgroundColor: c.panel,
          borderRadius: 14,
          padding: 4,
        }}
      >
        {tabs.map(([name, text]) => (
          <Cell
            key={name}
            label={"Choose " + name}
            width="33.33%"
            selected={view === name}
            on={() => show(name)}
          >
            {text}
          </Cell>
        ))}
      </View>
      <ScrollView
        key={view}
        style={{ height: row * 5 }}
        // Opens the years near the chosen one, or near a typical member's.
        contentOffset={{
          x: 0,
          y:
            view === "year"
              ? Math.max(
                  0,
                  Math.floor((thisYear - (year || thisYear - 25)) / 4) - 2,
                ) * row
              : 0,
        }}
        contentContainerStyle={{ flexDirection: "row", flexWrap: "wrap" }}
      >
        {view === "year" &&
          years.map((y) => (
            <Cell
              key={y}
              label={String(y)}
              width="25%"
              selected={y === year}
              on={() => choose(y, month, day, "month")}
            >
              {y}
            </Cell>
          ))}
        {view === "month" &&
          months.map((name, i) => (
            <Cell
              key={name}
              label={name}
              width="33.33%"
              selected={i + 1 === month}
              on={() => choose(year, i + 1, day, "day")}
            >
              {name}
            </Cell>
          ))}
        {view === "day" &&
          Array.from({ length: daysIn(year, month) }, (_, i) => i + 1).map(
            (d) => (
              <Cell
                key={d}
                label={"Day " + d}
                width="14.28%"
                selected={d === day}
                on={() => set([year, month, d])}
              >
                {d}
              </Cell>
            ),
          )}
      </ScrollView>
      <Btn primary disabled={!done} on={() => pick(result)}>
        {done ? "Use " + spelledDate(result) : "Choose a day, month and year"}
      </Btn>
      <Btn on={close}>Cancel</Btn>
    </Dialog>
  );
}
