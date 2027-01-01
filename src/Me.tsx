import { fixedColors, profileGradient } from "./theme";
import React from "react";
import { ScrollView, View } from "react-native";
import { Text } from "./text";
import { Press } from "./motion";
import { LinearGradient } from "expo-linear-gradient";
import { Eye, EyeOff, Lock, Plus, Pencil } from "lucide-react-native";
import { photoLimit, widgetLimit, type Profile } from "./model";
import { Avatar, TagSection, place, tagSections } from "./People";
import { Photo } from "./images";
import { withFlag } from "./Preferences";
import { SpotifyPicks } from "./Spotify";
import { Widgets } from "./Widgets";
import { Btn, Row, Section, T, useColors } from "./ui";

export type Screen =
  "settings" | "preview" | "photos" | "widgets" | "preferences" | Edit;
// Each opens the profile editor at the matching part.
export type Edit = "profile" | "taste";

function Tile({
  label,
  on,
  children,
}: {
  label: string;
  on: () => void;
  children: React.ReactNode;
}) {
  const c = useColors();
  return (
    <Press
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={on}
      style={{
        width: 96,
        height: 120,
        borderRadius: 20,
        overflow: "hidden",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: c.panel,
      }}
    >
      {children}
    </Press>
  );
}
export function Me({ me, open }: { me: Profile; open: (s: Screen) => void }) {
  const c = useColors();
  const photos = me.Photos ?? [];
  const taste = tagSections(me, true);
  const Seen = me.Visible ? Eye : EyeOff;
  return (
    <View style={{ gap: 28 }}>
      <LinearGradient
        colors={profileGradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ borderRadius: 28, padding: 20, gap: 18 }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
          <Avatar p={me} size={84} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text
              style={{
                color: fixedColors.hexFFFFFF,
                fontSize: 26,
                fontWeight: "700",
                letterSpacing: -0.8,
              }}
            >
              {me.Name}
            </Text>
            <Text style={{ color: fixedColors.hexE5E2FB, fontSize: 15 }}>
              @{me.Handle}
            </Text>
            {!!place(me) && (
              <Text style={{ color: fixedColors.hexE5E2FB, fontSize: 15 }}>
                {place(me)}
              </Text>
            )}
          </View>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Seen color={fixedColors.hexFFFFFF} size={16} />
          <Text style={{ color: fixedColors.hexFFFFFF, fontSize: 14, flex: 1 }}>
            {me.Visible ? "Visible in Discover" : "Hidden from Discover"}
          </Text>
        </View>
      </LinearGradient>
      <Row>
        <Btn primary grow Icon={Pencil} on={() => open("profile")}>
          Edit profile
        </Btn>
        <Btn grow Icon={Eye} on={() => open("preview")}>
          Preview
        </Btn>
      </Row>
      <Section
        title="Photos"
        note={photos.length + " of " + photoLimit}
        action="Manage photos"
        on={() => open("photos")}
      >
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 10 }}
        >
          {photos.map((id, i) => (
            <Tile
              key={id}
              label={"Manage photo " + (i + 1)}
              on={() => open("photos")}
            >
              <Photo id={id} />
            </Tile>
          ))}
          {photos.length < photoLimit && (
            <Tile label="Add a photo" on={() => open("photos")}>
              <Plus color={c.accent} size={26} />
            </Tile>
          )}
        </ScrollView>
        {!photos.length && (
          <T tone="muted" size={14}>
            Your main photo is the first thing people see.
          </T>
        )}
      </Section>
      <Section
        title="Preferences"
        note="Only you"
        action="Edit preferences"
        on={() => open("preferences")}
      >
        {me.Preferences?.Country ? (
          <T>{"People from " + withFlag(me.Preferences.Country)}</T>
        ) : (
          <T tone="muted">
            Seeing people from anywhere. Choose the country you prefer.
          </T>
        )}
      </Section>
      <Section title="About" action="Edit about" on={() => open("profile")}>
        {me.Bio ? <T>{me.Bio}</T> : <T tone="muted">Say hello in a line.</T>}
        {!!me.Prompt && <T tone="accent">“{me.Prompt}”</T>}
      </Section>
      <Section title="Taste" action="Edit taste" on={() => open("taste")}>
        {taste.length ? (
          taste.map(([k, v]) => (
            <TagSection
              key={k}
              name={k}
              items={v}
              note={
                ["watched", "watchlist"].includes(k) || me.Hidden?.includes(k)
                  ? "Only you"
                  : undefined
              }
            />
          ))
        ) : (
          <T tone="muted">Add music, films and shows to find your people.</T>
        )}
      </Section>
      {!!me.Spotify && <SpotifyPicks taste={me.Spotify} />}
      <Section
        title="Widgets"
        note={(me.Widgets?.length ?? 0) + " of " + widgetLimit}
        action="Edit widgets"
        on={() => open("widgets")}
      >
        {me.Widgets?.length ? (
          <Widgets list={me.Widgets} />
        ) : (
          <T tone="muted">Give people something to ask you about.</T>
        )}
      </Section>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Lock color={c.muted} size={14} />
        <T tone="muted" size={14}>
          Your birth date is never shown.
        </T>
      </View>
    </View>
  );
}
