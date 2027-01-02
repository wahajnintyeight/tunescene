import { fixedColors } from "./theme";
import { earth } from "./theme";
import React from "react";
import { Pressable, View } from "react-native";
import {
  Check,
  CheckCheck,
  Clock,
  Copy,
  ExternalLink,
  Flag,
  Reply,
  Trash2,
  X,
  type LucideIcon,
} from "lucide-react-native";
import { Text } from "./text";
import { IconBtn, useColors } from "./ui";

// Yours are filled violet and theirs sit on a card, so the side is not the only
// thing telling them apart.
export function useBubble(mine: boolean) {
  const c = useColors();
  return mine
    ? {
        fill: earth.olive,
        ink: fixedColors.hexFFFFFF,
        quiet: earth.cream,
        title: earth.cream,
        read: fixedColors.hex7FF0DD,
        failed: fixedColors.hexFFC9D1,
      }
    : {
        fill: c.panel,
        ink: c.ink,
        quiet: c.muted,
        title: c.mint,
        read: c.accent,
        failed: c.rose,
      };
}

// The corner nearest the sender is pulled in on the last message of a run.
export const shape = (mine: boolean, last: boolean) =>
  ({
    borderRadius: 20,
    ...(last &&
      (mine ? { borderBottomRightRadius: 6 } : { borderBottomLeftRadius: 6 })),
  }) as const;

export type Tick = "sending" | "sent" | "read";
const said = { sending: ", Sending", sent: ", Sent", read: ", Read" };
// The time under or inside a message. Says who wrote it to screen readers,
// because the side it sits on does not.
export function Meta({
  children,
  label,
  color,
  readColor,
  tick,
  start = false,
}: {
  children: string;
  label: string;
  color: string;
  readColor: string;
  // How far it got: a clock, one tick or two. All are the same size, so the
  // bubble never changes shape. Only screen readers hear the word.
  tick?: Tick;
  // Sits left, under a card on their side.
  start?: boolean;
}) {
  return (
    <View
      accessible
      accessibilityLabel={label + ", " + children + (tick ? said[tick] : "")}
      style={{
        flexDirection: "row",
        alignItems: "center",
        alignSelf: start ? "flex-start" : "flex-end",
        gap: 3,
      }}
    >
      <Text style={{ fontSize: 11, lineHeight: 15, color }}>{children}</Text>
      {tick === "read" ? (
        <CheckCheck size={13} color={readColor} />
      ) : tick === "sent" ? (
        <Check size={13} color={color} />
      ) : tick === "sending" ? (
        <Clock size={13} color={color} />
      ) : null}
    </View>
  );
}

// What a reply answers, set into the top of the bubble.
export function QuoteBlock({ mine, text }: { mine: boolean; text: string }) {
  const look = useBubble(mine);
  return (
    <View
      style={{
        borderLeftWidth: 3,
        borderLeftColor: look.title,
        borderRadius: 8,
        backgroundColor: mine ? fixedColors.hexFFFFFF1F : fixedColors.hex8884,
        paddingHorizontal: 9,
        paddingVertical: 5,
      }}
    >
      <Text
        numberOfLines={2}
        style={{ fontSize: 13, lineHeight: 18, color: look.quiet }}
      >
        {text}
      </Text>
    </View>
  );
}

// Who reacted with what, hanging under the bubble. Tapping one adds or takes
// back your own.
export function Reactions({
  of,
  me,
  mine,
  on,
}: {
  of: Record<string, string>;
  me: string;
  // Which side the bubble is on.
  mine: boolean;
  on: (emoji: string) => void;
}) {
  const c = useColors();
  const all = Object.entries(of);
  return (
    <View
      style={{
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 4,
        alignSelf: mine ? "flex-end" : "flex-start",
        paddingHorizontal: 8,
        marginTop: 3,
      }}
    >
      {[...new Set(Object.values(of))].map((emoji) => {
        const count = all.filter(([, x]) => x === emoji).length;
        const yours = of[me] === emoji;
        return (
          <Pressable
            key={emoji}
            accessibilityRole="button"
            accessibilityLabel={(yours ? "Remove reaction " : "React ") + emoji}
            hitSlop={{ top: 6, bottom: 8, left: 4, right: 4 }}
            onPress={() => on(emoji)}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 4,
              minHeight: 28,
              paddingHorizontal: 9,
              borderRadius: 14,
              borderWidth: 1,
              borderColor: yours ? c.accent : c.line,
              backgroundColor: yours ? c.accent + "26" : c.panel,
            }}
          >
            <Text style={{ fontSize: 14, color: c.ink }}>{emoji}</Text>
            {count > 1 && (
              <Text style={{ fontSize: 12, fontWeight: "700", color: c.ink }}>
                {count}
              </Text>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

const icons: Record<string, LucideIcon> = {
  Reply,
  Copy,
  Open: ExternalLink,
  Delete: Trash2,
  Report: Flag,
};

// Takes over the header while a message is held.
// Covers the header it is drawn in, however tall that is.
export function SelectionBar({
  actions,
  on,
  close,
}: {
  actions: string[];
  on: (action: string) => void;
  close: () => void;
}) {
  const c = useColors();
  return (
    <View
      accessibilityLabel="Message options"
      style={{
        position: "absolute",
        top: 0,
        bottom: 0,
        left: 0,
        right: 0,
        justifyContent: "flex-end",
        backgroundColor: c.panel,
        borderBottomLeftRadius: 24,
        borderBottomRightRadius: 24,
        paddingHorizontal: 10,
        boxShadow: "0 6 18 0 rgba(0, 0, 0, 0.28)",
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", height: 56 }}>
        <IconBtn Icon={X} label="Close message options" on={close} />
        <View style={{ flex: 1 }} />
        {actions.map((action) => {
          const Icon = icons[action];
          const color = action === "Delete" ? c.rose : c.ink;
          return (
            <Pressable
              key={action}
              accessibilityRole="button"
              accessibilityLabel={action}
              onPress={() => on(action)}
              style={{
                width: 52,
                height: 50,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Icon size={22} color={color} />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
