// A foreground notice to float over whatever is on screen (see Banner.tsx).
// Queued one at a time, the way ask.ts queues questions, so a burst of
// activity never stacks banners on top of each other.
export type Notice = {
  title: string;
  body?: string;
  // Matches the push kinds in Push.tsx's Tap, for the banner's icon.
  kind?: string;
  // Runs, then dismisses the banner, when it is pressed.
  tap?: () => void;
};
let queue: Notice[] = [];
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((f) => f());
export function notice(n: Notice) {
  queue = [...queue, n];
  changed();
}
// Closes the banner only if it is still the one showing.
export function dismiss(n: Notice) {
  if (queue[0] !== n) return;
  queue = queue.slice(1);
  changed();
}
export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
export const current = () => queue[0];
