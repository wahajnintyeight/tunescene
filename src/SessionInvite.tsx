import React from "react";
import { View } from "react-native";
import { type swapState } from "./model";
import { actions, Btn, Dialog, Note, T, useColors } from "./ui";
import { Headphones } from "lucide-react-native";

export function SessionInvite({
  name,
  close,
  listen,
}: {
  name: string;
  close: () => void;
  listen: () => void;
}) {
  const c = useColors();
  return (
    <Dialog onClose={close}>
      <View
        style={{
          width: 56,
          height: 56,
          borderRadius: 20,
          backgroundColor: c.soft,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Headphones size={26} color={c.accent} />
      </View>
      <T size={20}>Listen together</T>
      <T tone="muted" size={15}>
        {"Share a listening room with " +
          name +
          ". Choose a song to start, then listen together and add music to the queue."}
      </T>
      <View style={actions}>
        <Btn small on={close}>
          Cancel
        </Btn>
        <Btn small primary on={listen}>
          Choose a song
        </Btn>
      </View>
    </Dialog>
  );
}

// Your pick and theirs, kept apart until both are in.
export function BlindSwap({
  swap,
  name,
  busy,
  secret,
  toggle,
}: {
  swap: ReturnType<typeof swapState>;
  name: string;
  busy: boolean;
  secret: boolean;
  toggle: () => void;
}) {
  const c = useColors();
  return (
    <View
      accessibilityLabel="Blind swap"
      style={{
        backgroundColor: c.panel,
        borderRadius: 22,
        padding: 16,
        gap: 8,
      }}
    >
      <T tone="accent" size={13}>
        Blind Swap
      </T>
      {swap.revealed ? (
        <>
          <Note>ta-da!</Note>
          <T>You picked: {swap.mine?.Body}</T>
          <T>
            {name} picked: {swap.theirs?.Body}
          </T>
        </>
      ) : swap.mine ? (
        <T>
          Locked in: {swap.mine.Body}. {name}'s pick appears the moment they
          lock in theirs.
        </T>
      ) : (
        <>
          <T tone="muted">
            Pick one in secret. Nobody sees either pick until you have both
            locked in.
          </T>
          <Btn disabled={busy} on={toggle}>
            {secret ? "Cancel blind pick" : "Make a blind pick"}
          </Btn>
        </>
      )}
    </View>
  );
}
