import React, { useState } from "react";
import { View, Switch, Alert } from "react-native";
import * as Secure from "expo-secure-store";
import { Card } from "./People";
import { useBack } from "./ui";
import { adult, blank, cleanWidgets, tags, type Profile } from "./model";
import type { Draft } from "./media";
import { DraftPhotos } from "./PhotoEditor";
import { WidgetFields } from "./Widgets";
import { Btn, Field, PageView, Row, T, failure } from "./ui";
import { SpotifySearch, type SpotifyItem } from "./SpotifySearch";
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
export function Editor({
  current,
  draftKey,
  save,
  exit,
}: {
  current: Profile | null;
  draftKey: string;
  save: (p: Profile, photos: Draft[]) => Promise<void>;
  exit: () => void;
}) {
  const [p, set] = useState(current ?? blank),
    [step, go] = useState(0),
    [busy, wait] = useState(false);
  const [values, change] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      Object.entries(current?.Tags ?? {}).map(([k, v]) => [k, v.join(", ")]),
    ),
  );
  const [photos, arrange] = useState<Draft[]>([]);
  const [ready, start] = useState(!!current);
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
        .finally(() => start(true));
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
  async function next() {
    if (!p.Name.trim() || !/^\w{3,24}$/.test(p.Handle) || !adult(p.DOB))
      return Alert.alert(
        "Check your profile",
        "Enter a name, a username of 3–24 letters, numbers or underscores and a valid birth date. You must be 18 or older.",
      );
    wait(true);
    try {
      if (step === 4) {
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
  useBack(() => {
    if (busy) return true;
    if (step > 0) go(step - 1);
    else exit();
    return true;
  });
  if (!ready) return <T>Restoring draft…</T>;
  return (
    <PageView key={step}>
      <T tone="accent">PROFILE / {step + 1} OF 5</T>
      <T size={32}>{steps[step]}</T>
      {step === 0 && !current && (
        <DraftPhotos drafts={photos} set={arrange} before={() => keep(0)} />
      )}
      {step === 0 &&
        (
          ["Name", "Handle", "DOB", "Bio", "Country", "City", "Prompt"] as const
        ).map((k, i) => (
          <Field
            key={k}
            label={
              [
                "Display name",
                "Username",
                "Private birth date · YYYY-MM-DD",
                "About you",
                "Country",
                "City",
                "A recommendation I’d love to get…",
              ][i]
            }
            value={p[k]}
            editable={k !== "DOB" || !current}
            autoCapitalize={k === "Handle" ? "none" : "sentences"}
            maxLength={[60, 24, 10, 350, 60, 60, 180][i]}
            onChangeText={(s) => set({ ...p, [k]: s })}
          />
        ))}
      {step < 4 && (
        <T tone="muted">
          {
            [
              "Your birth date stays private. Add a name and username to get started.",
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
      {sections[step].map((k) => (
        <Field
          key={k}
          label={k.toUpperCase()}
          value={values[k] ?? ""}
          onChangeText={(s) => change({ ...values, [k]: s })}
        />
      ))}
      {step === 1 && (
        <SpotifySearch
          onChoose={(item: SpotifyItem) => {
            const key =
              item.type === "artist"
                ? "artists"
                : item.type === "album"
                  ? "albums"
                  : "songs";
            const existing = tags(values[key] ?? "");
            if (
              !existing.some(
                (value) => value.toLowerCase() === item.name.toLowerCase(),
              )
            )
              change({ ...values, [key]: [...existing, item.name].join(", ") });
          }}
        />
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
          <Card p={profile} drafts={photos} full />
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
      <Btn primary disabled={busy} on={next}>
        {step === 4 ? "Save profile" : "Continue"}
      </Btn>
      {step > 0 && <Btn on={() => go(step - 1)}>Back</Btn>}
      <Btn on={exit}>{current ? "Cancel" : "Sign out"}</Btn>
    </PageView>
  );
}
