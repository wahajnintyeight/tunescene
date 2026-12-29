import React, { useState } from "react";
import { Linking, Share } from "react-native";
import { ask } from "./ask";
import Constants from "expo-constants";
import * as Secure from "expo-secure-store";
import * as Updates from "expo-updates";
import {
  Ban,
  Download,
  Eye,
  FileText,
  LogOut,
  RefreshCw,
  Shield,
  Trash2,
} from "lucide-react-native";
import type { Request } from "./auth";
import type { Event, Profile } from "./model";
import { Push, unregister } from "./Push";
import { SpotifyConnect } from "./Spotify";
import { Blocked } from "./Safety";
import { Bar, Group, Item, PageView, T, confirm, failure, useBack } from "./ui";

export const legal = [
  ["Terms of service", process.env.EXPO_PUBLIC_TERMS_URL],
  ["Privacy policy", process.env.EXPO_PUBLIC_PRIVACY_URL],
].filter(([, url]) => url?.startsWith("https://")) as [string, string][];

export function SettingsScreen({
  me,
  request,
  update,
  back,
  exit,
}: {
  me: Profile;
  request: Request;
  update: (me: Profile) => void;
  back: () => void;
  exit: () => void;
}) {
  const [ready, set] = useState(Updates.useUpdates().isUpdatePending),
    [busy, wait] = useState(false),
    [blocked, list] = useState(false);
  useBack(() => {
    back();
    return true;
  });
  async function run(work: () => Promise<unknown>) {
    if (busy) return;
    wait(true);
    try {
      await work();
    } catch (e) {
      failure(e);
    } finally {
      wait(false);
    }
  }
  async function check() {
    if (ready) return Updates.reloadAsync();
    const result = await Updates.checkForUpdateAsync();
    if (!result.isAvailable) return ask("You’re up to date");
    await Updates.fetchUpdateAsync();
    set(true);
  }
  async function share() {
    const events: Event[] = [];
    let before = "";
    do {
      const page = await request<Event[]>("/export?before=" + before);
      events.push(...page);
      before = page.length === 100 ? String(page[99].Seq) : "";
    } while (before);
    await Share.share({ message: JSON.stringify({ me, events }) });
  }
  if (blocked) return <Blocked request={request} back={() => list(false)} />;
  return (
    <PageView bar={<Bar title="Settings" note={"@" + me.Handle} back={back} />}>
      <Group title="Privacy">
        <Item
          Icon={Eye}
          title="Show in discovery"
          detail="When off, only friends can view your profile."
          value={me.Visible}
          disabled={busy}
          on={() =>
            run(async () =>
              update(
                await request<Profile>("/me", "PUT", {
                  ...me,
                  Visible: !me.Visible,
                }),
              ),
            )
          }
        />
        <Item Icon={Ban} title="Blocked people" on={() => list(true)} />
      </Group>
      <SpotifyConnect me={me} request={request} update={update} />
      <Push request={request} />
      <Group title="Your data">
        <Item
          Icon={Download}
          title="Export my data"
          detail="Your profile, birth date and sent messages"
          disabled={busy}
          on={() =>
            confirm("Share your profile, birth date and sent messages?", () =>
              run(share),
            )
          }
        />
      </Group>
      {(legal.length > 0 || (!__DEV__ && Updates.isEnabled)) && (
        <Group title="About">
          {legal.map(([title, url], i) => (
            <Item
              key={title}
              Icon={i ? Shield : FileText}
              title={title}
              on={() => Linking.openURL(url).catch(failure)}
            />
          ))}
          {!__DEV__ && Updates.isEnabled && (
            <Item
              Icon={RefreshCw}
              title={ready ? "Restart to update" : "Check for updates"}
              disabled={busy}
              on={() => run(check)}
            />
          )}
        </Group>
      )}
      <Group title="Account">
        <Item
          Icon={LogOut}
          title="Sign out"
          disabled={busy}
          on={() =>
            unregister(request)
              .catch(() =>
                ask(
                  "Could not turn off notifications",
                  "This device may still show alerts for this account, including names and message text.",
                ),
              )
              .finally(exit)
          }
        />
        <Item
          Icon={Trash2}
          danger
          title="Delete social account"
          detail="Removes your profile, connections and chats"
          disabled={busy}
          on={() =>
            confirm(
              "Delete your social profile, connections and chat history? Your Phoenix login stays active.",
              () =>
                run(async () => {
                  await request("/me", "DELETE");
                  await Secure.deleteItemAsync("social.device").finally(exit);
                }),
            )
          }
        />
      </Group>
      <T tone="muted" size={14}>
        {Constants.expoConfig?.name} · {Constants.expoConfig?.version}
      </T>
    </PageView>
  );
}
