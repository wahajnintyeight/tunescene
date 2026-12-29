import React from "react";
import { TextInput, View } from "react-native";
import { X } from "lucide-react-native";
import { Text } from "./text";
import { Press } from "./motion";
import { Btn, Labelled, Row, useColors } from "./ui";
import { addTags, tags } from "./model";

// Picks as chips. A comma or Enter turns what is typed into one, and the text
// belongs to the form, so saving also keeps a pick nobody finished.
export function TagField({
  label,
  placeholder,
  hint,
  ideas = [],
  items,
  text,
  set,
  type,
}: {
  label: string;
  placeholder: string;
  hint?: string;
  // Common picks to add with one tap.
  ideas?: string[];
  items: string[];
  text: string;
  set: (items: string[]) => void;
  type: (text: string) => void;
}) {
  const c = useColors();
  const add = (typed: string) => {
    if (tags(typed).length) set(addTags(items, tags(typed)));
    type("");
  };
  const more = ideas.filter(
    (x) => !items.some((y) => y.toLowerCase() === x.toLowerCase()),
  );
  return (
    <Labelled label={label} hint={hint}>
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          alignItems: "center",
          gap: 8,
          padding: 8,
          minHeight: 50,
          borderRadius: 18,
          backgroundColor: c.panel,
        }}
      >
        {items.map((x) => (
          <Press
            key={x}
            accessibilityRole="button"
            accessibilityLabel={"Remove " + x}
            hitSlop={6}
            onPress={() => set(items.filter((v) => v !== x))}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              minHeight: 36,
              maxWidth: "100%",
              paddingLeft: 14,
              paddingRight: 10,
              borderRadius: 18,
              backgroundColor: c.soft,
            }}
          >
            <Text
              numberOfLines={1}
              style={{
                flexShrink: 1,
                fontSize: 15,
                fontWeight: "600",
                color: c.ink,
              }}
            >
              {x}
            </Text>
            <X size={14} color={c.muted} />
          </Press>
        ))}
        <TextInput
          accessibilityLabel={label}
          placeholder={placeholder}
          placeholderTextColor={c.muted}
          value={text}
          onChangeText={(s) => (s.endsWith(",") ? add(s) : type(s))}
          onSubmitEditing={() => add(text)}
          submitBehavior="submit"
          returnKeyType="done"
          maxLength={120}
          style={{
            flexGrow: 1,
            minWidth: 130,
            minHeight: 36,
            paddingVertical: 4,
            paddingHorizontal: 8,
            fontFamily: "Figtree",
            fontSize: 16,
            color: c.ink,
          }}
        />
      </View>
      {!!more.length && (
        <Row>
          {more.map((x) => (
            <Btn
              small
              key={x}
              label={"Add " + x}
              on={() => set(addTags(items, [x]))}
            >
              {"+ " + x}
            </Btn>
          ))}
        </Row>
      )}
    </Labelled>
  );
}
