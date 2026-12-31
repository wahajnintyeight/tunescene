import { fixedColors } from "./theme";
import React, { useState } from "react";
import { View } from "react-native";
import { Text } from "./text";
import { Press } from "./motion";
import { LinearGradient } from "expo-linear-gradient";
import {
  Disc3,
  ListMusic,
  MessagesSquare,
  Quote,
  Ticket,
  Tv,
  ArrowDown,
  ArrowUp,
  Lightbulb,
  Trash2,
} from "lucide-react-native";
import {
  cleanWidgets,
  shift,
  widgetKinds,
  widgetLimit,
  type Profile,
  type Widget,
} from "./model";
import {
  Btn,
  Field,
  PageView,
  Row,
  T,
  confirm,
  failure,
  useBack,
  Bar,
  useColors,
} from "./ui";

const styles = {
  song: {
    name: "Song",
    tag: "On repeat",
    Icon: Disc3,
    colors: [fixedColors.hex5B3FA0, fixedColors.hex2A1F55],
    title: "Song and artist",
    body: "Why it’s on repeat",
  },
  film: {
    name: "Film",
    tag: "Now showing",
    Icon: Ticket,
    colors: [fixedColors.hex8A2F4B, fixedColors.hex3B1B3F],
    title: "Film title",
    body: "Your one-line review",
  },
  show: {
    name: "Show",
    tag: "One more episode",
    Icon: Tv,
    colors: [fixedColors.hex1D5A73, fixedColors.hex1B264B],
    title: "Show title",
    body: "The episode or character you love",
  },
  playlist: {
    name: "Playlist",
    tag: "The mix",
    Icon: ListMusic,
    colors: [fixedColors.hex14665E, fixedColors.hex17304A],
    title: "Playlist name",
    body: "Tracks, one per line",
  },
  quote: {
    name: "Quote",
    tag: "Words to keep",
    Icon: Quote,
    colors: [fixedColors.hex6B4A1F, fixedColors.hex3A2438],
    title: "Who said it",
    body: "The quote",
  },
  prompt: {
    name: "Question",
    tag: "Let’s talk",
    Icon: MessagesSquare,
    colors: [fixedColors.hex424990, fixedColors.hex233456],
    title: "Your question",
    body: "Your own answer",
  },
} as const;
const ideas = [
  "What song takes you straight back to a place?",
  "Which film do you wish more people had seen?",
  "What’s your perfect concert night?",
  "Which soundtrack beats its movie?",
  "Whose playlist would you steal?",
];
// A newer server may add kinds this version cannot draw.
const known = (list?: Widget[] | null) =>
  (list ?? []).filter((w) => w.Kind in styles);

function WidgetCard({ w }: { w: Widget }) {
  const s = styles[w.Kind];
  const light = { color: fixedColors.hexFFFFFF },
    soft = { color: fixedColors.hexE9E6F8 };
  const heading = !!w.Title && (
    <Text style={[light, { fontSize: 21, lineHeight: 27, fontWeight: "700" }]}>
      {w.Title}
    </Text>
  );
  const body = !!w.Body && (
    <Text style={[soft, { fontSize: 16, lineHeight: 23 }]}>{w.Body}</Text>
  );
  return (
    <LinearGradient
      colors={s.colors}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{ borderRadius: 24, padding: 18, gap: 10, overflow: "hidden" }}
    >
      {w.Kind === "song" &&
        [150, 112, 74, 24].map((size) => (
          <View
            key={size}
            pointerEvents="none"
            style={{
              position: "absolute",
              right: 20 - size / 2,
              top: 70 - size / 2,
              width: size,
              height: size,
              borderRadius: size / 2,
              borderWidth: 1.5,
              borderColor: fixedColors.hexFFFFFF2E,
            }}
          />
        ))}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <s.Icon size={18} color={fixedColors.hexFFFFFF} />
        <Text style={[light, { fontSize: 13, fontWeight: "600" }]}>
          {s.tag}
        </Text>
      </View>
      {w.Kind === "quote" ? (
        <>
          {!!w.Body && (
            <Text
              style={[
                light,
                { fontFamily: "Caveat", fontSize: 27, lineHeight: 34 },
              ]}
            >
              “{w.Body}”
            </Text>
          )}
          {!!w.Title && <Text style={[soft, { fontSize: 15 }]}>{w.Title}</Text>}
        </>
      ) : w.Kind === "playlist" ? (
        <>
          {heading}
          {w.Body.split("\n")
            .map((line) => line.trim())
            .filter(Boolean)
            .map((line, i) => (
              <View key={i} style={{ flexDirection: "row", gap: 12 }}>
                <Text style={[soft, { fontSize: 15, lineHeight: 22 }]}>
                  {i + 1}
                </Text>
                <Text
                  style={[light, { flex: 1, fontSize: 16, lineHeight: 22 }]}
                >
                  {line}
                </Text>
              </View>
            ))}
        </>
      ) : w.Kind === "film" ? (
        <>
          {heading}
          {!!w.Body && (
            <View
              style={{
                borderTopWidth: 1.5,
                borderStyle: "dashed",
                borderColor: fixedColors.hexFFFFFF59,
                paddingTop: 10,
              }}
            >
              {body}
            </View>
          )}
        </>
      ) : (
        <>
          {heading}
          {body}
        </>
      )}
    </LinearGradient>
  );
}
export function Widgets({ list }: { list?: Widget[] | null }) {
  const items = known(list);
  if (!items.length) return null;
  return (
    <View style={{ gap: 12 }}>
      {items.map((w, i) => (
        <WidgetCard key={i} w={w} />
      ))}
    </View>
  );
}

export function WidgetFields({
  widgets,
  set,
}: {
  widgets: Widget[];
  set: (list: Widget[]) => void;
}) {
  const c = useColors();
  const edit = (i: number, change: Partial<Widget>) =>
    set(widgets.map((w, at) => (at === i ? { ...w, ...change } : w)));
  return (
    <View style={{ gap: 16 }}>
      {widgets.map((w, i) => {
        const s = styles[w.Kind];
        if (!s) return null;
        const suffix = " · widget " + (i + 1);
        return (
          <View
            key={i}
            style={{
              gap: 12,
              paddingBottom: 16,
              borderBottomWidth: 1,
              borderColor: c.line,
            }}
          >
            <T bold>{s.name}</T>
            <Field
              label={s.title + suffix}
              value={w.Title}
              maxLength={80}
              onChangeText={(Title) => edit(i, { Title })}
            />
            {w.Kind === "prompt" && (
              <Btn
                Icon={Lightbulb}
                on={() =>
                  edit(i, {
                    Title: ideas[(ideas.indexOf(w.Title) + 1) % ideas.length],
                  })
                }
              >
                Suggest a question
              </Btn>
            )}
            <Field
              label={s.body + suffix}
              value={w.Body}
              maxLength={240}
              multiline
              onChangeText={(Body) => edit(i, { Body })}
            />
            {!!(w.Title || w.Body) && <WidgetCard w={w} />}
            <Row>
              {i > 0 && (
                <Btn Icon={ArrowUp} on={() => set(shift(widgets, i, i - 1))}>
                  Move up
                </Btn>
              )}
              {i < widgets.length - 1 && (
                <Btn Icon={ArrowDown} on={() => set(shift(widgets, i, i + 1))}>
                  Move down
                </Btn>
              )}
              <Btn
                danger
                Icon={Trash2}
                on={() => set(widgets.filter((_, at) => at !== i))}
              >
                Remove widget
              </Btn>
            </Row>
          </View>
        );
      })}
      {widgets.length < widgetLimit ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {widgetKinds.map((Kind) => {
            const { Icon, name, colors } = styles[Kind];
            return (
              <Press
                key={Kind}
                accessibilityRole="button"
                accessibilityLabel={"Add " + name.toLowerCase() + " widget"}
                onPress={() => set([...widgets, { Kind, Title: "", Body: "" }])}
                style={{ width: "31%" }}
              >
                <LinearGradient
                  colors={colors}
                  style={{
                    borderRadius: 16,
                    paddingVertical: 16,
                    alignItems: "center",
                    gap: 8,
                  }}
                >
                  <Icon size={24} color={fixedColors.hexFFFFFF} />
                  <Text style={{ color: fixedColors.hexFFFFFF, fontSize: 14 }}>
                    {name}
                  </Text>
                </LinearGradient>
              </Press>
            );
          })}
        </View>
      ) : (
        <T tone="muted" size={14}>
          That’s all {widgetLimit}. Remove one to add another.
        </T>
      )}
    </View>
  );
}
export function WidgetScreen({
  me,
  save,
  back,
}: {
  me: Profile;
  save: (p: Profile) => Promise<void>;
  back: () => void;
}) {
  const [widgets, change] = useState(() => known(me.Widgets)),
    [busy, wait] = useState(false),
    [dirty, touch] = useState(false);
  function leave() {
    if (busy) return;
    if (dirty) confirm("Discard your widget changes?", back);
    else back();
  }
  useBack(() => {
    leave();
    return true;
  });
  async function submit() {
    wait(true);
    try {
      await save({ ...me, Widgets: cleanWidgets(widgets) });
    } catch (e) {
      failure(e);
    } finally {
      wait(false);
    }
  }
  return (
    <PageView
      bar={
        <Bar
          title="Your widgets"
          back={leave}
          action={{
            text: "Save",
            label: "Save widgets",
            disabled: busy,
            on: submit,
          }}
        />
      }
    >
      <T tone="muted">
        Add up to {widgetLimit} cards for people to start a conversation about.
        Anyone who can see your profile can see them.
      </T>
      <WidgetFields
        widgets={widgets}
        set={(list) => {
          change(list);
          touch(true);
        }}
      />
    </PageView>
  );
}
