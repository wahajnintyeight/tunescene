import React, { useEffect, useRef, useState } from "react";
import { Pressable, View, type AccessibilityActionEvent } from "react-native";
import {
  MoreHorizontal,
  type LucideIcon,
  ArrowDown,
  ArrowUp,
  ListStart,
  Trash2,
} from "lucide-react-native";
import { Press } from "../motion";
import { Text } from "../text";
import { Btn, Row, T, useColors } from "../ui";
import { credits, length, type Entry, type Order } from "./api";
import { Art } from "./Browse";
import { warm } from "./Vibe";

export function Round({
  Icon,
  label,
  big,
  disabled,
  on,
}: {
  Icon: LucideIcon;
  label: string;
  big?: boolean;
  disabled?: boolean;
  on: () => void;
}) {
  const c = useColors();
  const size = big ? 60 : 48;
  return (
    <Press
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      dim={disabled ? 0.45 : 1}
      onPress={on}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: big ? c.accent : c.panel,
      }}
    >
      <Icon size={big ? 26 : 20} color={big ? c.on : c.ink} />
    </Press>
  );
}

// Where the room is. The host can touch it to move everyone.
export function Progress({
  target,
  total,
  marks = [],
  seek,
}: {
  target: () => number;
  total: number;
  // Where somebody said something.
  marks?: number[];
  seek?: (to: number) => void;
}) {
  const c = useColors();
  const [, tick] = useState(0);
  const width = useRef(0);
  useEffect(() => {
    const timer = setInterval(() => tick((n) => n + 1), 500);
    return () => clearInterval(timer);
  }, []);
  const at = target();
  const within = (n: number) => Math.min(total, Math.max(0, n));
  const step = (e: AccessibilityActionEvent) =>
    seek?.(
      within(target() + (e.nativeEvent.actionName === "increment" ? 15 : -15)),
    );
  return (
    <View>
      <Pressable
        accessibilityRole={seek ? "adjustable" : "progressbar"}
        accessibilityLabel="Position in the song"
        accessibilityValue={{
          min: 0,
          max: Math.round(total),
          now: Math.round(at),
          text: `${length(at)} of ${length(total)}`,
        }}
        accessibilityActions={
          seek ? [{ name: "increment" }, { name: "decrement" }] : undefined
        }
        onAccessibilityAction={step}
        disabled={!seek || !total}
        onLayout={(e) => (width.current = e.nativeEvent.layout.width)}
        onPress={(e) => {
          if (width.current)
            seek?.(within((e.nativeEvent.locationX / width.current) * total));
        }}
        style={{ height: 44, justifyContent: "center" }}
      >
        <View
          // Touches are measured from the bar, not from the filled part.
          pointerEvents="none"
          style={{
            height: 6,
            borderRadius: 3,
            overflow: "hidden",
            backgroundColor: c.soft,
          }}
        >
          <View
            style={{
              height: 6,
              width: `${total ? Math.min(100, (at / total) * 100) : 0}%`,
              backgroundColor: warm[0],
            }}
          />
        </View>
        {!!total &&
          marks.map((m, i) => (
            <View
              key={i}
              pointerEvents="none"
              style={{
                position: "absolute",
                left: `${Math.min(100, (m / total) * 100)}%`,
                marginLeft: -5,
                width: 10,
                height: 10,
                borderRadius: 5,
                borderWidth: 2,
                borderColor: c.bg,
                backgroundColor: warm[1],
              }}
            />
          ))}
      </Pressable>
      <View
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          marginTop: -10,
        }}
      >
        <T size={12} tone="muted">
          {length(at)}
        </T>
        <T size={12} tone="muted">
          {total ? length(total) : ""}
        </T>
      </View>
    </View>
  );
}

export function Queued({
  entry,
  index,
  last,
  next,
  current,
  by,
  hosting,
  open,
  toggle,
  order,
}: {
  entry: Entry;
  index: number;
  last: boolean;
  // Where to move it so that it plays next, unless it already does.
  next?: number;
  current: boolean;
  // Who added it.
  by: string;
  hosting: boolean;
  open: boolean;
  toggle: () => void;
  order: (o: Order) => void;
}) {
  const c = useColors();
  const { Track: m, ID: id } = entry;
  const about = [credits(m), m.Duration ? length(m.Duration) : "", by]
    .filter(Boolean)
    .join(" · ");
  return (
    <View
      style={{
        borderRadius: 16,
        paddingHorizontal: 10,
        backgroundColor: current ? c.panel : "transparent",
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <Press
          accessibilityRole={hosting ? "button" : undefined}
          accessibilityLabel={
            (current ? "Now: " : hosting ? "Play " : "") +
            m.Title +
            ", " +
            about
          }
          disabled={!hosting || current}
          onPress={() => order({ Command: "select", Entry: id })}
          style={{
            flex: 1,
            minHeight: 60,
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
          }}
        >
          <Art uri={m.Artwork} size={44} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text
              numberOfLines={1}
              style={{
                fontSize: 15,
                fontWeight: "600",
                color: current ? c.accent : c.ink,
              }}
            >
              {m.Title}
            </Text>
            <Text numberOfLines={1} style={{ fontSize: 13, color: c.muted }}>
              {about}
            </Text>
          </View>
        </Press>
        {hosting && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={"Options for " + m.Title}
            accessibilityState={{ expanded: open }}
            onPress={toggle}
            style={{
              width: 48,
              height: 48,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <MoreHorizontal size={20} color={c.muted} />
          </Pressable>
        )}
      </View>
      {open && hosting && (
        // In place, because a dialog would cover the player.
        <View style={{ paddingBottom: 10 }}>
          <Row>
            {next !== undefined && (
              <Btn
                small
                Icon={ListStart}
                on={() => order({ Command: "move", Entry: id, To: next })}
              >
                Play next
              </Btn>
            )}
            <Btn
              small
              Icon={ArrowUp}
              disabled={!index}
              on={() => order({ Command: "move", Entry: id, To: index - 1 })}
            >
              Move up
            </Btn>
            <Btn
              small
              Icon={ArrowDown}
              disabled={last}
              on={() => order({ Command: "move", Entry: id, To: index + 1 })}
            >
              Move down
            </Btn>
            <Btn
              small
              Icon={Trash2}
              danger
              on={() => order({ Command: "remove", Entry: id })}
            >
              Remove
            </Btn>
          </Row>
        </View>
      )}
    </View>
  );
}
