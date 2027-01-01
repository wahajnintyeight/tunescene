import React, { useState } from "react";
import { Globe } from "lucide-react-native";
import { CountryPicker } from "./CountryPicker";
import { countryNamed, flag } from "./countries";
import type { Profile } from "./model";
import { Bar, Group, Item, PageView, T, confirm, failure, useBack } from "./ui";

export const withFlag = (name: string) => {
  const known = countryNamed(name);
  return known ? flag(known.ID) + " " + name : name;
};
// Who this member wants to see in Discover. Only they can see it.
export function PreferencesScreen({
  me,
  save,
  back,
}: {
  me: Profile;
  save: (p: Profile) => Promise<void>;
  back: () => void;
}) {
  const saved = me.Preferences?.Country ?? "";
  const [country, set] = useState(saved),
    [choosing, choose] = useState(false),
    [busy, wait] = useState(false);
  function leave() {
    if (busy) return;
    if (country !== saved) confirm("Discard your preference changes?", back);
    else back();
  }
  useBack(() => {
    leave();
    return true;
  });
  async function submit() {
    wait(true);
    try {
      await save({ ...me, Preferences: { Country: country } });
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
          title="Preferences"
          back={leave}
          action={{
            text: "Save",
            label: "Save preferences",
            disabled: busy,
            on: submit,
          }}
        />
      }
    >
      <T tone="muted">
        Choose who Discover shows you. Only you can see this, and you can still
        look worldwide at any time.
      </T>
      <Group title="Show me people from">
        <Item
          Icon={Globe}
          title={country ? withFlag(country) : "Anywhere"}
          detail="Tap to choose a country or use your location"
          on={() => choose(true)}
        />
      </Group>
      {choosing && (
        <CountryPicker
          title="Preferred country"
          chosen={country}
          pick={(name) => {
            set(name);
            choose(false);
          }}
          close={() => choose(false)}
        />
      )}
    </PageView>
  );
}
