import React from "react";
import { Linking, Platform } from "react-native";
import * as Secure from "expo-secure-store";
import Constants from "expo-constants";
import { Bell } from "lucide-react-native";
import type { DevicePushToken } from "expo-notifications";
import { ask } from "./ask";
import type { Request } from "./auth";
import { Group, Item, failure } from "./ui";

// The Expo token this device has registered with the gateway.
const storage = "social.device";
const projectId = () =>
  Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
// Push needs an Expo project and Firebase in the build, so builds turn it on.
export const pushBuilt = () =>
  !!projectId() && process.env.EXPO_PUBLIC_PUSH === "true";

// Loaded only when used, because Expo Go on Android cannot import it.
async function load() {
  const Notifications: typeof import("expo-notifications") = require("expo-notifications");
  // Importing it turns alerts on inside the open app, where screens update by
  // themselves.
  Notifications.setNotificationHandler(null);
  // Android 13 only asks for permission once a channel exists.
  if (Platform.OS === "android")
    await Notifications.setNotificationChannelAsync("activity", {
      name: "Activity",
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  return Notifications;
}
async function register(request: Request, devicePushToken?: DevicePushToken) {
  const Notifications = await load();
  const { data: Token } = await Notifications.getExpoPushTokenAsync({
    projectId: projectId(),
    devicePushToken,
  });
  const old = await Secure.getItemAsync(storage);
  await request("/device", "PUT", { Token });
  await Secure.setItemAsync(storage, Token);
  if (old && old !== Token) await request("/device", "DELETE", { Token: old });
}
export async function unregister(request: Request) {
  const Token = await Secure.getItemAsync(storage);
  if (Token) {
    await request("/device", "DELETE", { Token });
    await Secure.deleteItemAsync(storage);
  }
}
// True once this device receives alerts.
async function turnOn(request: Request) {
  const Notifications = await load();
  if (!(await Notifications.requestPermissionsAsync()).granted) {
    ask("Notifications are off", "Allow notifications in device settings.", [
      { text: "Not now", style: "cancel" },
      { text: "Open settings", onPress: () => void Linking.openSettings() },
    ]);
    return false;
  }
  await register(request);
  return true;
}
// What the gateway says a notification is about. Title and body are only
// ever set on one freshly delivered while the app is open (see `received`).
export type Tap = {
  kind?: string;
  peer?: string;
  title?: string;
  body?: string;
};
// Keeps a signed-in member's device registered, offers alerts once for each
// account, and reports taps on them. `tapped` and `received` must not change
// between renders.
export function usePush(
  request: Request,
  uid: string,
  ready: boolean,
  tapped: (about: Tap) => void,
  // A notification delivered while the app is open, to show as a banner
  // (see Banner.tsx) in place of the system alert this suppresses.
  received?: (about: Tap) => void,
) {
  React.useEffect(() => {
    if (!ready || !pushBuilt()) return;
    let gone = false,
      stop = () => {};
    async function offer() {
      const asked = "social.push.asked." + uid;
      if (await Secure.getItemAsync(asked)) return;
      await Secure.setItemAsync(asked, "yes");
      ask(
        "Turn on notifications?",
        "Hear about new messages and connection requests. You can change this in Settings.",
        [
          { text: "Not now", style: "cancel" },
          {
            text: "Turn on",
            onPress: () => void turnOn(request).catch(failure),
          },
        ],
      );
    }
    async function start() {
      const Notifications = await load();
      if (gone) return;
      const opened = (
        response: import("expo-notifications").NotificationResponse | null,
      ) => {
        if (!response) return;
        // Otherwise the same tap is handled again on the next start.
        Notifications.clearLastNotificationResponse();
        tapped((response.notification?.request.content.data ?? {}) as Tap);
      };
      const taps =
        Notifications.addNotificationResponseReceivedListener(opened);
      const arrived = (n: import("expo-notifications").Notification | null) => {
        if (!n) return;
        const { title, body, data } = n.request.content;
        received?.({
          ...(data as Tap),
          title: title ?? undefined,
          body: body ?? undefined,
        });
      };
      const shown = Notifications.addNotificationReceivedListener(arrived);
      // The push service can replace a token while the app is running.
      const tokens = Notifications.addPushTokenListener((token) => {
        Secure.getItemAsync(storage)
          .then(async (on) => {
            if (on) await register(request, token);
          })
          .catch(() => {});
      });
      stop = () => {
        taps.remove();
        shown.remove();
        tokens.remove();
      };
      // The tap that started the app.
      opened(Notifications.getLastNotificationResponse());
      if (!(await Secure.getItemAsync(storage))) return offer();
      // Permission may have been withdrawn in device settings since.
      if ((await Notifications.getPermissionsAsync()).granted)
        await register(request);
      else await unregister(request);
    }
    // A failure here, such as being offline, is retried on the next start.
    start().catch(() => {});
    return () => {
      gone = true;
      stop();
    };
  }, [ready]);
}
export function Push({ request }: { request: Request }) {
  const [enabled, set] = React.useState(false);
  React.useEffect(() => {
    Secure.getItemAsync(storage)
      .then((t) => set(!!t))
      .catch(failure);
  }, []);
  if (!pushBuilt()) return null;
  async function toggle() {
    if (!enabled) return set(await turnOn(request));
    await unregister(request);
    set(false);
  }
  return (
    <Group title="Notifications">
      <Item
        Icon={Bell}
        title="Activity alerts"
        detail="Messages and connection requests"
        value={enabled}
        on={() => toggle().catch(failure)}
      />
    </Group>
  );
}
