import React, { useState } from "react";
import { Pressable, ScrollView, type TextInput } from "react-native";
import { Eye, Globe, Share2 } from "lucide-react-native";
import * as Secure from "expo-secure-store";
import { Card } from "./People";
import { useBack } from "./ui";
import { ask } from "./ask";
import { TagField } from "./TagField";
import { DateField, DatePicker } from "./DatePicker";
import { CountryPicker } from "./CountryPicker";
import { PickField } from "./PickField";
import {
  addTags,
  blank,
  cleanWidgets,
  profileProblems,
  setPick,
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
  Group,
  Item,
  PageView,
  Row,
  Steps,
  T,
  confirm,
  failure,
  useColors,
} from "./ui";
import { MusicTaste } from "./MusicTaste";
import { rest } from "./Rest";
import { MovieSearch } from "./MovieSearch";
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
// What to type in each list. The ones that matter most to matching show first,
// the rest wait behind a button until they are wanted.
const examples: Record<string, string> = {
  languages: "Add a language",
  genres: "Add a genre",
  "curious about": "Add something new to try",
  movies: "Add a movie",
  shows: "Add a show",
  directors: "Add a director",
  actors: "Add an actor",
  "film genres": "Add a genre",
  watched: "Add something you watched",
  watchlist: "Add something to watch",
  intentions: "Add your own",
};
const ideas: Record<string, string[]> = {
  genres: [
    "Pop",
    "Hip hop",
    "Indie",
    "Rock",
    "R&B",
    "Electronic",
    "Jazz",
    "K-Pop",
    "Latin",
    "Bollywood",
    "Afrobeats",
    "Metal",
    "Soul",
    "Folk",
    "Country",
    "Classical",
    "Punk",
  ],
  "film genres": ["Drama", "Comedy", "Horror", "Sci-fi", "Romance", "Thriller"],
};
// Picked by their covers instead.
const covered = ["artists", "songs", "albums"];
const extra = ["directors", "actors", "watched", "watchlist"];
const sentence = (s: string) => s[0].toUpperCase() + s.slice(1);
// Shown under the required fields while creating a profile.
const hints: Record<string, string> = {
  Name: "Required",
  Handle: "Required · 3–24 letters, numbers or underscores",
  DOB: "Required · 18 or older. Private, and it can’t be changed after you save.",
};
// Members with a profile jump straight to a part and save from anywhere.
const parts = ["Basics", "Music", "Screen", "Here for", "Sharing"];
function EditorTabs({
  step,
  go,
}: {
  step: number;
  go: (step: number) => void;
}) {
  const c = useColors();
  return (
    <ScrollView
      horizontal
      accessibilityRole="tablist"
      style={{ flexGrow: 0 }}
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ gap: 24, alignItems: "center" }}
    >
      {parts.map((title, i) => (
        <Pressable
          key={title}
          accessibilityRole="tab"
          accessibilityState={{ selected: i === step }}
          onPress={() => go(i)}
          style={{
            minHeight: 48,
            justifyContent: "center",
            borderBottomWidth: 2,
            borderBottomColor: i === step ? c.accent : "transparent",
          }}
        >
          <T size={15} bold={i === step} tone={i === step ? "ink" : "muted"}>
            {title}
          </T>
        </Pressable>
      ))}
    </ScrollView>
  );
}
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
  const [values, change] = useState<Record<string, string[]>>(
    () => current?.Tags ?? {},
  );
  // Text in each list that has not become a pick yet.
  const [typing, type] = useState<Record<string, string>>({});
  const [all, showAll] = useState(false);
  const [initial] = useState(values);
  const [photos, arrange] = useState<Draft[]>([]);
  const [ready, start] = useState(!!current);
  // Errors appear after the first attempt and clear as fields are corrected.
  const [tried, attempt] = useState(false),
    [focus, point] = useState(""),
    [picking, pick] = useState(false),
    [locating, locate] = useState(false);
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
            // Drafts from older versions hold comma separated text.
            change(
              Object.fromEntries(
                Object.entries<string | string[]>(d.values).map(([k, v]) => [
                  k,
                  typeof v === "string" ? tags(v) : v,
                ]),
              ),
            );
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
  const finished = { ...values };
  for (const [k, text] of Object.entries(typing))
    finished[k] = addTags(values[k] ?? [], tags(text));
  const keep = (step: number) =>
    Secure.setItemAsync(
      draftKey,
      JSON.stringify({
        // Covers are long links, and this store only holds little.
        p: { ...p, Music: p.Music?.map((m) => ({ ...m, Artwork: "" })) },
        values: finished,
        step,
        photos: photos.map((d) => d.uri),
      }),
    );
  const profile = {
    ...p,
    ...(p.Widgets && { Widgets: cleanWidgets(p.Widgets) }),
    Tags: finished,
  };
  const problems: Record<string, string | undefined> = profileProblems(p);
  // The field being typed in goes with its step, so its keyboard goes too.
  function turn(to: number) {
    rest();
    go(to);
  }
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
        turn(step + 1);
      }
    } catch (e) {
      failure(e);
    } finally {
      wait(false);
    }
  }
  function leave() {
    if (
      current &&
      (p !== current ||
        values !== initial ||
        Object.values(typing).some(Boolean))
    )
      confirm("Discard your profile changes?", exit);
    else exit();
  }
  useBack(() => {
    if (busy) return true;
    if (step > 0 && !current) turn(step - 1);
    else leave();
    return true;
  });
  if (!ready) return <T>Restoring draft…</T>;
  const lists = sections[step]
    .filter((k) => !covered.includes(k))
    .filter((k) => all || !extra.includes(k) || finished[k]?.length)
    .map((k) => (
      <TagField
        key={k}
        label={k === "intentions" ? "Something else" : sentence(k)}
        placeholder={examples[k]}
        ideas={ideas[k]}
        items={values[k] ?? []}
        text={typing[k] ?? ""}
        set={(list) => change((v) => ({ ...v, [k]: list }))}
        type={(s) => type((t) => ({ ...t, [k]: s }))}
      />
    ));
  return (
    <PageView
      key={step}
      bar={
        <Bar
          title={current ? "Edit profile" : steps[step]}
          note={current ? "@" + current.Handle : `Step ${step + 1} of 5`}
          back={
            current
              ? leave
              : step > 0
                ? () => !busy && turn(step - 1)
                : undefined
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
        <EditorTabs step={step} go={turn} />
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
          ) : k === "Country" ? (
            <PickField
              key={k}
              Icon={Globe}
              label="Country"
              text={p.Country}
              empty="Choose a country"
              on={() => locate(true)}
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
              tall={k === "Bio"}
              hint={
                k === "Bio"
                  ? `${p.Bio.length}/350`
                  : current
                    ? undefined
                    : hints[k]
              }
              error={tried ? problems[k] : undefined}
              autoCapitalize={k === "Handle" ? "none" : "sentences"}
              maxLength={[60, 24, 0, 350, 60, 60, 180][i]}
              onChangeText={(s) => set({ ...p, [k]: s })}
            />
          ),
        )}
      {step < 4 && step !== 1 && (
        <T tone="muted">
          {
            [
              current
                ? "Your birth date stays private and can’t be changed."
                : "You can change everything except your birth date later.",
              "",
              "Search, or type your own. Watched and watchlist are always private.",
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
            const v = values.intentions ?? [];
            return (
              <Btn
                small
                key={k}
                primary={v.includes(k)}
                on={() =>
                  change({
                    ...values,
                    intentions: v.includes(k)
                      ? v.filter((x) => x !== k)
                      : [...v, k],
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
        <MusicTaste
          tags={values}
          picks={p.Music}
          country={p.Country}
          set={(kind, name, pick) => {
            change((v) => ({
              ...v,
              [kind]: pick
                ? addTags(v[kind] ?? [], [name])
                : (v[kind] ?? []).filter(
                    (x) => x.toLowerCase() !== name.toLowerCase(),
                  ),
            }));
            set((p) => ({
              ...p,
              // Typed by hand, so there is no cover to keep.
              Music: setPick(p.Music, kind, name, pick?.ID ? pick : undefined),
            }));
          }}
        >
          {lists}
        </MusicTaste>
      )}
      {step === 2 && (
        <MovieSearch
          isAdded={(name) =>
            (values.movies ?? []).some(
              (value) => value.toLowerCase() === name.toLowerCase(),
            )
          }
          onChoose={(name) =>
            change({
              ...values,
              movies: addTags(values.movies ?? [], [name]),
            })
          }
        />
      )}
      {step !== 1 && lists}
      {!all && sections[step].some((k) => extra.includes(k)) && (
        <Row>
          <Btn small on={() => showAll(true)}>
            Add directors, actors and more
          </Btn>
        </Row>
      )}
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
          <Group title="Share">
            <Item
              Icon={Eye}
              title="Show in discovery"
              detail="Friends can still view a hidden profile."
              value={p.Visible}
              on={() => set({ ...p, Visible: !p.Visible })}
            />
            {sections
              .flat()
              .filter(
                (k) =>
                  profile.Tags[k]?.length &&
                  !["watched", "watchlist"].includes(k),
              )
              .map((k) => {
                const shown = !p.Hidden?.includes(k);
                return (
                  <Item
                    key={k}
                    Icon={Share2}
                    title={"Share " + k}
                    value={shown}
                    on={() =>
                      set({
                        ...p,
                        Hidden: shown
                          ? [...(p.Hidden ?? []), k]
                          : (p.Hidden ?? []).filter((v) => v !== k),
                      })
                    }
                  />
                );
              })}
          </Group>
          <Card p={profile} drafts={photos} />
        </>
      )}
      {!current && step === 0 && (
        <Row>
          <Btn small disabled={busy} on={exit}>
            Sign out
          </Btn>
        </Row>
      )}
      {locating && (
        <CountryPicker
          title="Your country"
          chosen={p.Country}
          pick={(Country) => {
            set({ ...p, Country });
            locate(false);
          }}
          close={() => locate(false)}
        />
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
