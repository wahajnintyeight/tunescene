import React from "react";
import { View } from "react-native";
import { questions, type swapState } from "./model";
import { actions, Btn, Dialog, Note, Segment, T, useColors } from "./ui";

// Two things to do together: listen to a song, or swap secret picks.
export function SessionInvite({
  name,
  kinds,
  at,
  on,
  busy,
  close,
  listen,
  swap,
}: {
  name: string;
  kinds: string[];
  at: number;
  on: (i: number) => void;
  busy: boolean;
  close: () => void;
  listen: () => void;
  swap: () => void;
}) {
  return (
    <Dialog onClose={close}>
      <T size={20}>Listen together</T>
      <T tone="muted" size={15}>
        {"Play the same song at the same moment. You pick the music and " +
          name +
          " gets an invitation."}
      </T>
      <View style={actions}>
        <Btn small primary on={listen}>
          Choose a song
        </Btn>
      </View>
      <T size={20}>Or swap secret picks</T>
      <Segment options={kinds.map((text) => ({ text }))} at={at} on={on} />
      <T tone="muted" size={14}>
        You’ll both answer
      </T>
      <T bold>{questions[kinds[at]]}</T>
      <T tone="muted" size={15}>
        {"1. " +
          name +
          " gets an invitation and joins.\n2. You each lock in a secret pick.\n3. Both picks are revealed together."}
      </T>
      <View style={actions}>
        <Btn small on={close}>
          Cancel
        </Btn>
        <Btn small primary disabled={busy} on={swap}>
          Send invitation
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
