import type { Request } from "./auth";
import { statusOf } from "./listening/api";
import type { Profile } from "./model";

const bytes = (s: string) =>
  encodeURIComponent(s).replace(/%[0-9A-F]{2}/g, "x").length;

// Commas separate picks in the profile fields, and the gateway rejects the
// whole profile if a tag is over 120 bytes.
export function tagName(item: { name: string }) {
  const chars = [...item.name.replace(/\s*,\s*/g, " ").trim()];
  while (bytes(chars.join("")) > 120) chars.pop();
  return chars.join("").trim();
}

export function musicMarket(
  locale = Intl.DateTimeFormat().resolvedOptions().locale,
) {
  const region = locale
    .replaceAll("_", "-")
    .split("-")
    .slice(1)
    .find((part) => /^[A-Za-z]{2}$/.test(part));
  return region?.toUpperCase() ?? "US";
}

// A gateway that does not know about covers refuses the whole profile, so the
// picks are saved without them there.
export async function putProfile(request: Request, p: Profile) {
  try {
    return await request<Profile>("/me", "PUT", p);
  } catch (e) {
    if (statusOf(e) !== 400 || !p.Music) throw e;
    const { Music, ...rest } = p;
    return request<Profile>("/me", "PUT", rest);
  }
}
