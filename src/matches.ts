import type { Profile } from "./model";

// People this member has just asked to connect. One of them turning up among
// the chats means both said yes, and that this member was the second to.
const recent = 60000;
const liked = new Map<string, { at: number; told: boolean }>();
export function liking(id: string) {
  liked.set(id, { at: Date.now(), told: false });
}
// Whether the match screen speaks for this person, so that no banner repeats it.
export function expected(id?: string) {
  const it = id === undefined ? undefined : liked.get(id);
  return !!it && Date.now() - it.at < recent;
}

// Matches waiting to be celebrated, one at a time.
let queue: Profile[] = [];
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((f) => f());
export function findMatches(friends: Profile[]) {
  const fresh = friends.filter((p) => expected(p.ID) && !liked.get(p.ID)?.told);
  if (!fresh.length) return;
  for (const p of fresh) liked.get(p.ID)!.told = true;
  queue = [...queue, ...fresh];
  changed();
}
export function celebrated(p: Profile) {
  if (queue[0] !== p) return;
  queue = queue.slice(1);
  changed();
}
// For another account on the same phone.
export function forgetMatches() {
  liked.clear();
  queue = [];
  changed();
}
export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
export const current = () => queue[0];

// Worded like the gateway's own notification.
export function matchText(p: Pick<Profile, "Shared">) {
  const both = (p.Shared ?? []).slice(0, 2).join(" and ");
  return "It’s a match!" + (both ? ` You both like ${both}.` : "");
}
