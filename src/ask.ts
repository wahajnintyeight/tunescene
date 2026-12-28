// Questions and notices for the person, shown by the app's own prompt (see
// Prompt.tsx) rather than the system dialog. Takes the same arguments as
// Alert.alert.
export type Choice = {
  text: string;
  style?: "cancel" | "destructive";
  onPress?: () => void;
};
export type Question = {
  title: string;
  message?: string;
  choices: Choice[];
};
let queue: Question[] = [];
const hosts: object[] = [];
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((f) => f());
export function ask(
  title: string,
  message?: string,
  choices: Choice[] = [{ text: "OK" }],
) {
  queue = [...queue, { title, message, choices }];
  changed();
}
// Closes the question before acting, so an action may ask the next one.
export function answer(q: Question, choice?: Choice) {
  if (queue[0] !== q) return;
  queue = queue.slice(1);
  changed();
  choice?.onPress?.();
}
export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
// A full screen modal mounts its own host. Only the newest host shows the
// question, because iOS can only present a modal from the one on top.
export function join(host: object) {
  hosts.push(host);
  changed();
  return () => {
    hosts.splice(hosts.indexOf(host), 1);
    changed();
  };
}
export const questionFor = (host: object) =>
  hosts[hosts.length - 1] === host ? queue[0] : undefined;
