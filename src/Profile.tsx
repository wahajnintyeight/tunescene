import React, { useState } from "react";
import { ScrollView, Switch, type TextInput } from "react-native";
import * as Secure from "expo-secure-store";
import { Card } from "./People";
import { useBack } from "./ui";
import { ask } from "./ask";
import { DateField, DatePicker } from "./DatePicker";
import {
  blank,
  cleanWidgets,
  profileProblems,
  spelledDate,
  suggestHandle,
  tags,
  type Profile,
} from "./model";
import type { Draft } from "./media";
import type { Identity } from "./auth";
import { DraftPhotos } from "./PhotoEditor";
import { WidgetFields } from "./Widgets";
import {
  Bar,
  Btn,
  Field,
  PageView,
  Row,
  Steps,
  T,
  confirm,
  failure,
} from "./ui";
import { MusicSearch } from "./MusicSearch";
import { MovieSearch } from "./MovieSearch";
import { tagName } from "./music";
const tagKey = { artist: "artists", track: "songs", album: "albums" } as const;
const steps = [
  "The basics",
  "On repeat",
  "On screen",
  "Here for",
  "Your preview",
];
const sections = [
  ["languages"],
  ["artists", "songs", "albums", "genres", "curious about"],
  [
    "movies",
    "shows",
    "directors",
    "actors",
    "film genres",
    "watched",
    "watchlist",
  ],
  ["intentions"],
  [],
];
// Shown under the required fields while creating a profile.
const hints: Record<string, string> = {
  Name: "Required",
  Handle: "Required · 3–24 letters, numbers or underscores",
  DOB: "Required · 18 or older. Private, and it can’t be changed after you save.",
};
// Members with a profile jump straight to a part and save from anywhere.
const parts = ["Basics", "Music", "Screen", "Here for", "Sharing"];
export function Editor({
  current,
  start: first = 0,
  draftKey,
  identify,
  save,
  exit,
}: {
  current: Profile | null;
  start?: number;
  draftKey: string;
  // The name and photo of the account used to sign in, for a new profile.
  identify?: () => Promise<Identity>;
  save: (p: Profile, photos: Draft[]) => Promise<void>;
  exit: () => void;
}) {
  const [p, set] = useState(current ?? blank),
    [step, go] = useState(first),
    [busy, wait] = useState(false);
  const [values, change] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      Object.entries(current?.Tags ?? {}).map(([k, v]) => [k, v.join(", ")]),
    ),
  );
  const [initial] = useState(values);
  const [photos, arrange] = useState<Draft[]>([]);
  const [ready, start] = useState(!!current);
  // Errors appear after the first attempt and clear as fields are corrected.
  const [tried, attempt] = useState(false),
    [focus, point] = useState(""),
    [picking, pick] = useState(false);
  const inputs = React.useRef<
    Record<string, React.ComponentRef<typeof TextInput> | null>
  >({});
  // Takes the person to a field: the date opens its picker, and focusing a text
  // field also scrolls it into view. A field cannot take focus until it is laid
  // out, so wait out a step change or a closing dialog.
  React.useEffect(() => {
    const date = focus === "DOB";
    if (!focus || (!date && step !== 0)) return;
    const later = setTimeout(() => {
      if (date) pick(!current);
      else inputs.current[focus]?.focus();
      point("");
    }, 300);
    return () => clearTimeout(later);
  }, [focus, step]);
  const [googlePhoto, offer] = useState("");
  // Fills blanks only, so a restored draft or typed text is never replaced.
  async function prefill() {
    const { name = "", photo = "" } = (await identify?.()) ?? {};
    offer(photo);
    set((p) => ({
      ...p,
      Name: p.Name || name.slice(0, 60),
      Handle: p.Handle || suggestHandle(name),
    }));
  }
  React.useEffect(() => {
    if (!current)
      Secure.getItemAsync(draftKey)
        .then((s) => {
          if (s) {
            const d = JSON.parse(s);
            set(d.p);
            change(d.values);
            go(d.step);
            arrange((d.photos ?? []).map((uri: string) => ({ uri })));
          }
        })
        .catch(failure)
        .finally(() => {
          start(true);
          prefill().catch(() => {});
        });
  }, []);
  const keep = (step: number) =>
    Secure.setItemAsync(
      draftKey,
      JSON.stringify({ p, values, step, photos: photos.map((d) => d.uri) }),
    );
  const profile = {
    ...p,
    ...(p.Widgets && { Widgets: cleanWidgets(p.Widgets) }),
    Tags: Object.fromEntries(
      Object.entries(values).map(([k, v]) => [k, tags(v)]),
    ),
  };
  const problems: Record<string, string | undefined> = profileProblems(p);
  function fix(field: string) {
    go(0);
    point(field);
  }
  function next() {
    const [wrong] = Object.keys(problems);
    if (wrong) {
      attempt(true);
      return fix(wrong);
    }
    // The first save fixes the birth date for good, so ask before it.
    if (!current && step === 4)
      return ask(
        "Is your birth date right?",
        `${spelledDate(p.DOB)}. You can’t change it after saving your profile.`,
        [
          { text: "Change it", onPress: () => point("DOB") },
          { text: "Save profile", onPress: () => void advance() },
        ],
      );
    void advance();
  }
  async function advance() {
    wait(true);
    try {
      if (current || step === 4) {
        await save(profile, photos);
        await Secure.deleteItemAsync(draftKey);
      } else {
        if (!current) await keep(step + 1);
        go(step + 1);
      }
    } catch (e) {
      failure(e);
    } finally {
      wait(false);
    }
  }
  function leave() {
    if (current && (p !== current || values !== initial))
      confirm("Discard your profile changes?", exit);
    else exit();
  }
  useBack(() => {
    if (busy) return true;
    if (step > 0 && !current) go(step - 1);
    else leave();
    return true;
  });
  if (!ready) return <T>Restoring draft…</T>;
  return (
    <PageView
      key={step}
      bar={
        <Bar
          title={current ? "Edit profile" : steps[step]}
          note={current ? "@" + current.Handle : `Step ${step + 1} of 5`}
          back={
            current ? leave : step > 0 ? () => !busy && go(step - 1) : undefined
          }
          action={{
            text: current || step === 4 ? "Save" : "Continue",
            label: current || step === 4 ? "Save profile" : undefined,
            disabled: busy,
            on: next,
          }}
        />
      }
    >
      {current ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ gap: 8 }}
        >
          {parts.map((title, i) => (
            <Btn small key={title} primary={i === step} on={() => go(i)}>
              {title}
            </Btn>
          ))}
        </ScrollView>
      ) : (
        <Steps at={step} of={5} />
      )}
      {step === 0 && !current && (
        <T tone="muted">
          Only your display name, username and birth date are required.
        </T>
      )}
      {step === 0 && !current && (
        <DraftPhotos
          drafts={photos}
          set={arrange}
          before={() => keep(0)}
          google={googlePhoto}
        />
      )}
      {step === 0 &&
        (
          ["Name", "Handle", "DOB", "Bio", "Country", "City", "Prompt"] as const
        ).map((k, i) =>
          k === "DOB" ? (
            <DateField
              key={k}
              label="Private birth date"
              value={p.DOB}
              hint={current ? undefined : hints.DOB}
              error={tried ? problems.DOB : undefined}
              disabled={!!current}
              on={() => pick(true)}
            />
          ) : (
            <Field
              key={k}
              label={
                [
                  "Display name",
                  "Username",
                  "",
                  "About you",
                  "Country",
                  "City",
                  "A recommendation I’d love to get…",
                ][i]
              }
              value={p[k]}
              ref={(input) => {
                inputs.current[k] = input;
              }}
              hint={current ? undefined : hints[k]}
              error={tried ? problems[k] : undefined}
              autoCapitalize={k === "Handle" ? "none" : "sentences"}
              maxLength={[60, 24, 0, 350, 60, 60, 180][i]}
              onChangeText={(s) => set({ ...p, [k]: s })}
            />
          ),
        )}
      {step < 4 && (
        <T tone="muted">
          {
            [
              current
                ? "Your birth date stays private and can’t be changed."
                : "You can change everything except your birth date later.",
              "Add your favorites, separated by commas. You can choose what to share later.",
              "Separate picks with commas. Watched and watchlist are always private.",
              "Choose as many as you like, or add your own.",
            ][step]
          }
        </T>
      )}
      {step === 3 && (
        <Row>
          {[
            "New friends",
            "Music buddies",
            "Movie buddies",
            "Other cultures",
            "Concerts",
            "Conversation",
          ].map((k) => {
            const v = tags(values.intentions || "");
            return (
              <Btn
                small
                key={k}
                primary={v.includes(k)}
                on={() =>
                  change({
                    ...values,
                    intentions: (v.includes(k)
                      ? v.filter((x) => x !== k)
                      : [...v, k]
                    ).join(", "),
                  })
                }
              >
                {k}
              </Btn>
            );
          })}
        </Row>
      )}
      {step === 1 && (
        <MusicSearch
          isAdded={(item) =>
            tags(values[tagKey[item.type]] ?? "").some(
              (value) => value.toLowerCase() === tagName(item).toLowerCase(),
            )
          }
          onChoose={(item) => {
            const key = tagKey[item.type];
            change({
              ...values,
              [key]: [...tags(values[key] ?? ""), tagName(item)].join(", "),
            });
          }}
        />
      )}
      {step === 2 && (
        <MovieSearch
          isAdded={(name) =>
            tags(values.movies ?? "").some(
              (value) => value.toLowerCase() === name.toLowerCase(),
            )
          }
          onChoose={(name) =>
            change({
              ...values,
              movies: [...tags(values.movies ?? ""), name].join(", "),
            })
          }
        />
      )}
      {sections[step].map((k) => (
        <Field
          key={k}
          label={k.toUpperCase()}
          value={values[k] ?? ""}
          onChangeText={(s) => change({ ...values, [k]: s })}
        />
      ))}
      {step === 3 && (
        <>
          <T bold>Profile widgets</T>
          <T tone="muted" size={14}>
            Add cards that show your taste and give people something to ask
            about.
          </T>
          <WidgetFields
            widgets={p.Widgets ?? []}
            set={(Widgets) => set({ ...p, Widgets })}
          />
        </>
      )}
      {step === 4 && (
        <>
          <T tone="muted">
            Choose what you share. Hidden sections are excluded from matching.
          </T>
          {sections
            .flat()
            .filter(
              (k) =>
                profile.Tags[k]?.length &&
                !["watched", "watchlist"].includes(k),
            )
            .map((k) => (
              <Row key={k}>
                <Switch
                  accessibilityLabel={"Share " + k}
                  value={!p.Hidden?.includes(k)}
                  onValueChange={(show) =>
                    set({
                      ...p,
                      Hidden: show
                        ? (p.Hidden ?? []).filter((v) => v !== k)
                        : [...(p.Hidden ?? []), k],
                    })
                  }
                />
                <T>Share {k}</T>
              </Row>
            ))}
          <Card p={profile} drafts={photos} />
          <Row>
            <Switch
              accessibilityLabel="Show in discovery"
              value={p.Visible}
              onValueChange={(Visible) => set({ ...p, Visible })}
            />
            <T>Show in discovery</T>
          </Row>
          <T tone="muted">Friends can still view a hidden profile.</T>
        </>
      )}
      {!current && step === 0 && (
        <Row>
          <Btn small disabled={busy} on={exit}>
            Sign out
          </Btn>
        </Row>
      )}
      {picking && (
        <DatePicker
          title="Your birth date"
          value={p.DOB}
          error={tried ? problems.DOB : undefined}
          pick={(DOB) => {
            set({ ...p, DOB });
            pick(false);
          }}
          close={() => pick(false)}
        />
      )}
    </PageView>
  );
}
