import type { Moment } from "./api";

// The remarks to show now: those the song has just reached, and those a friend
// has only just made. Ones further back are skipped, so joining late does not
// bring them all at once. Going back in the song brings them round again.
export function due(
  moments: Moment[],
  entry: string,
  now: number,
  shown: Set<string>,
): Moment[] {
  const out: Moment[] = [];
  for (const m of moments) {
    if (m.Entry !== entry) continue;
    // Phones are up to a second apart, so a friend's can seem to lie ahead.
    if (m.At > now + 1) shown.delete(m.ID);
    else if (!shown.has(m.ID)) {
      shown.add(m.ID);
      if (now - m.At < 8) out.push(m);
    }
  }
  return out;
}
// In the order the song reaches them.
export const along = (moments: Moment[], entry: string) =>
  moments.filter((m) => m.Entry === entry).sort((a, b) => a.At - b.At);
