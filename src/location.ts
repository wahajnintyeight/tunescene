import { useEffect } from "react";
import { requireOptionalNativeModule } from "expo";
import { useQueryClient } from "@tanstack/react-query";
import type { Request } from "./auth";
import { countries, countryNamed } from "./countries";
import type { Profile } from "./model";

const patience = 15000;
// The country this phone is in. "denied" is an answer; "unknown" may work
// later, for example once location is on. The phone's own map service turns the
// position into a country, and nothing but the country leaves this function.
export async function findCountry(): Promise<
  { name: string } | "denied" | "unknown"
> {
  // Builds from before this module still open.
  if (!requireOptionalNativeModule("ExpoLocation")) return "unknown";
  const Location = require("expo-location") as typeof import("expo-location");
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const { granted } = await Location.requestForegroundPermissionsAsync();
    if (!granted) return "denied";
    const locate = async () => {
      const at =
        (await Location.getLastKnownPositionAsync()) ??
        (await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Lowest,
        }));
      const [place] = await Location.reverseGeocodeAsync(at.coords);
      const code = place?.isoCountryCode?.toUpperCase();
      const name = countries.find((c) => c.ID === code)?.Name;
      return name ? { name } : ("unknown" as const);
    };
    return await Promise.race([
      locate(),
      new Promise<"unknown">((done) => {
        timer = setTimeout(() => done("unknown"), patience);
      }),
    ]);
  } catch {
    return "unknown";
  } finally {
    clearTimeout(timer);
  }
}
// Members this launch has already looked for.
const looked = new Set<string>();
// Fills in the preferred country once, for a member who never chose one. If
// they refuse, the country on their profile stands in and they are not asked
// again.
export function useHomeCountry(request: Request, me: Profile) {
  const cache = useQueryClient();
  const missing = !me.Preferences;
  useEffect(() => {
    if (!missing || looked.has(me.ID)) return;
    looked.add(me.ID);
    void (async () => {
      const found = await findCountry();
      if (found === "unknown") return;
      // They may have edited the profile meanwhile.
      const now = cache.getQueryData<Profile | null>(["me"]) ?? me;
      if (now.ID !== me.ID || now.Preferences) return;
      const Country =
        found === "denied"
          ? (countryNamed(now.Country)?.Name ?? "")
          : found.name;
      const saved = await request<Profile>("/me", "PUT", {
        ...now,
        Preferences: { Country },
      });
      cache.setQueryData(["me"], saved);
    })().catch(() => {});
  }, [missing, me.ID]);
}
