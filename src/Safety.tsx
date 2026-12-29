import React, { useState } from "react";
import { View } from "react-native";
import { Ban, Flag } from "lucide-react-native";
import { Btn, Dialog, Field, Group, Item, Row, T, actions } from "./ui";
import type { Profile } from "./model";

const reasons = [
  "Harassment or hate",
  "Spam or scam",
  "Fake profile",
  "Under 18",
  "Something else",
];
// Report and block, each saying what it does before it does it.
export function Safety({
  p,
  busy,
  close,
  report,
  block,
}: {
  p: Profile;
  busy: boolean;
  close: () => void;
  report: (reason: string) => void;
  block: () => void;
}) {
  const [step, go] = useState<"menu" | "report" | "block">("menu"),
    [reason, choose] = useState(""),
    [details, set] = useState("");
  if (step === "menu")
    return (
      <Dialog onClose={close}>
        <Group title={p.Name}>
          <Item
            Icon={Flag}
            title="Report"
            detail="Tell us what is wrong"
            on={() => go("report")}
          />
          <Item
            Icon={Ban}
            danger
            title="Block"
            detail="Stop all contact"
            on={() => go("block")}
          />
        </Group>
        <View style={actions}>
          <Btn small on={close}>
            Cancel
          </Btn>
        </View>
      </Dialog>
    );
  if (step === "block")
    return (
      <Dialog onClose={close}>
        <T size={20}>{`Block ${p.Name}?`}</T>
        <T tone="muted">
          You won’t see each other or be able to message, and your chat
          disappears for both of you. We don’t tell them. You can’t undo this in
          the app yet.
        </T>
        <View style={actions}>
          <Btn small on={close}>
            Cancel
          </Btn>
          <Btn small danger disabled={busy} label="Confirm block" on={block}>
            Block
          </Btn>
        </View>
      </Dialog>
    );
  return (
    <Dialog onClose={close}>
      <T size={20}>{`Report ${p.Name}`}</T>
      <T tone="muted">They won’t know you reported them.</T>
      <Row>
        {reasons.map((x) => (
          <Btn small key={x} primary={x === reason} on={() => choose(x)}>
            {x}
          </Btn>
        ))}
      </Row>
      <Field
        label="Details (optional)"
        value={details}
        onChangeText={set}
        maxLength={400}
        multiline
      />
      <View style={actions}>
        <Btn small on={close}>
          Cancel
        </Btn>
        <Btn
          small
          primary
          disabled={!reason || busy}
          on={() => report([reason, details.trim()].filter(Boolean).join(": "))}
        >
          Submit report
        </Btn>
      </View>
    </Dialog>
  );
}
