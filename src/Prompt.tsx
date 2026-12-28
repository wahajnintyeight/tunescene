import React, { useEffect, useState, useSyncExternalStore } from "react";
import { View } from "react-native";
import { answer, join, questionFor, subscribe } from "./ask";
import { Btn, Dialog, T } from "./ui";

// Draws whatever ask() is waiting on. Mount one inside each full screen modal.
export function Prompts() {
  const [host] = useState(() => ({}));
  useEffect(() => join(host), [host]);
  const q = useSyncExternalStore(subscribe, () => questionFor(host));
  if (!q) return null;
  const main = q.choices.filter((x) => x.style !== "cancel").pop();
  // Back and the backdrop only ever cancel.
  const dismiss = () =>
    answer(
      q,
      q.choices.find((x) => x.style === "cancel"),
    );
  return (
    <Dialog onClose={dismiss}>
      <T size={20}>{q.title}</T>
      {!!q.message && <T tone="muted">{q.message}</T>}
      <View style={{ gap: 10, marginTop: 4 }}>
        {[...q.choices].reverse().map((x) => (
          <Btn
            key={x.text}
            primary={x === main && x.style !== "destructive"}
            danger={x.style === "destructive"}
            on={() => answer(q, x)}
          >
            {x.text}
          </Btn>
        ))}
      </View>
    </Dialog>
  );
}
