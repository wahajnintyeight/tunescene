import React, { useState } from "react";
import { Linking, Platform, Pressable, View } from "react-native";
import { ask } from "./ask";
import * as Crypto from "expo-crypto";
import * as Browser from "expo-web-browser";
import { ArrowUpRight, Music2, Unlink } from "lucide-react-native";
import { spotifyReturn, type Profile, type SpotifyTaste } from "./model";
import type { Request } from "./auth";
import { Group, Item, T, confirm, failure, useColors } from "./ui";

// Some Android browsers, such as Opera GX, ignore the link back to the app. Use
// the default browser only if it supports in-app tabs, otherwise one that does.
async function browser() {
  if (Platform.OS !== "android") return {};
  const found = await Browser.getCustomTabsSupportingBrowsersAsync().catch(
    () => null,
  );
  const browserPackage =
    found?.preferredBrowserPackage ?? found?.servicePackages[0];
  return browserPackage ? { browserPackage } : {};
}
// Spotify's terms ask for its name and a link back beside anything from Spotify.
export function SpotifyPicks({ taste }: { taste?: SpotifyTaste | null }) {
  const c = useColors();
  const lists = [
    ["Top artists on Spotify", taste?.Artists],
    ["Top songs on Spotify", taste?.Songs],
  ] as const;
  return lists.map(
    ([title, picks]) =>
      !!picks?.length && (
        <View key={title} style={{ gap: 2 }}>
          <T tone="muted" size={13}>
            {title}
          </T>
          {picks.map((x, i) => (
            <Pressable
              key={i}
              disabled={!x.URL}
              accessibilityRole="link"
              accessibilityLabel={
                "Open " +
                [x.Name, x.By].filter(Boolean).join(" by ") +
                " in Spotify"
              }
              onPress={() => Linking.openURL(x.URL).catch(failure)}
              style={({ pressed }) => ({
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                minHeight: 44,
                opacity: pressed ? 0.65 : 1,
              })}
            >
              <View style={{ flex: 1 }}>
                <T>{x.Name}</T>
                {!!x.By && (
                  <T tone="muted" size={14}>
                    {x.By}
                  </T>
                )}
              </View>
              {!!x.URL && <ArrowUpRight color={c.muted} size={18} />}
            </Pressable>
          ))}
        </View>
      ),
  );
}

export function SpotifyConnect({
  me,
  request,
  update,
}: {
  me: Profile;
  request: Request;
  update: (me: Profile) => void;
}) {
  const [busy, wait] = useState(false);
  const taste = me.Spotify;
  async function run(work: () => Promise<Profile | null>) {
    if (busy) return;
    wait(true);
    try {
      const saved = await work();
      if (saved) update(saved);
    } catch (e) {
      failure(e);
    } finally {
      wait(false);
    }
  }
  const connect = () =>
    run(async () => {
      const state = Crypto.randomUUID();
      const start = await request<{ URL: string; Redirect: string }>(
        "/spotify?state=" + state,
      );
      const result = await Browser.openAuthSessionAsync(
        start.URL,
        start.Redirect,
        await browser(),
      );
      if (result.type !== "success") return null;
      const back = spotifyReturn(result.url, state);
      if (back.cancelled) return null;
      if (!back.code)
        throw Error("Spotify sign-in didn’t finish. Please try again.");
      const saved = await request<Profile>("/spotify", "POST", {
        Code: back.code,
      });
      if (!saved.Spotify?.Artists.length && !saved.Spotify?.Songs.length)
        ask(
          "Spotify connected",
          "Spotify has no top artists or songs for you yet. Listen for a while, then update.",
        );
      return saved;
    });
  // Off unless the build turns it on, because Spotify limits who can connect.
  // A connected member can always disconnect.
  const offered = process.env.EXPO_PUBLIC_SPOTIFY === "true";
  if (!offered && !taste) return null;
  return (
    <Group title="Music">
      {offered && (
        <Item
          Icon={Music2}
          title={
            busy
              ? "Connecting…"
              : taste
                ? "Update from Spotify"
                : "Connect Spotify"
          }
          detail={
            taste
              ? "Updated " + new Date(taste.Updated).toLocaleDateString()
              : "Show your top artists and songs on your profile"
          }
          disabled={busy}
          on={connect}
        />
      )}
      {!!taste && (
        <Item
          Icon={Unlink}
          danger
          title="Disconnect Spotify"
          disabled={busy}
          on={() =>
            confirm("Disconnect Spotify and remove its music from here?", () =>
              run(() => request<Profile>("/spotify", "DELETE")),
            )
          }
        />
      )}
    </Group>
  );
}
