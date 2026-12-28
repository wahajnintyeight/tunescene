import React from "react";
import { Platform } from "react-native";
import { ask } from "./ask";

import * as Secure from "expo-secure-store";
import Constants from "expo-constants";
import type { Request } from "./auth";
import { Bell } from "lucide-react-native";
import { Group, Item, failure } from "./ui";
const storage = "social.device";
export async function unregister(request: Request) {
  const Token = await Secure.getItemAsync(storage);
  if (Token) {
    await request("/device", "DELETE", { Token });
    await Secure.deleteItemAsync(storage);
  }
}
export function Push({ request }: { request: Request }) {
  const projectId = Constants.expoConfig?.extra?.eas?.projectId;
  const [enabled, set] = React.useState(false);
  React.useEffect(() => {
    Secure.getItemAsync(storage)
      .then((t) => set(!!t))
      .catch(failure);
  }, []);
  if (!projectId || process.env.EXPO_PUBLIC_PUSH !== "true") return null;
  async function toggle() {
    const Notifications = await import("expo-notifications");
    if (enabled) {
      await unregister(request);
      set(false);
      return;
    }
    if (Platform.OS === "android")
      await Notifications.setNotificationChannelAsync("activity", {
        name: "Activity",
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    if (!(await Notifications.requestPermissionsAsync()).granted)
      return ask(
        "Notifications are off",
        "Allow notifications in device settings.",
      );
    const Token = (await Notifications.getExpoPushTokenAsync({ projectId }))
      .data;
    await request("/device", "PUT", { Token });
    await Secure.setItemAsync(storage, Token);
    set(true);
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
